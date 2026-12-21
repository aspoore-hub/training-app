import { useEffect, useMemo, useRef, useState } from "react";
import { Alert, Platform, Pressable, Text, TextInput, View } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { supabase } from "../../lib/supabase";

function firstString(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value;
}

function readResetCodeFromUrl(paramCode: string | string[] | undefined) {
  const codeFromParams = firstString(paramCode);
  if (codeFromParams) return codeFromParams;

  if (Platform.OS !== "web" || typeof window === "undefined") return null;

  const searchCode = new URLSearchParams(window.location.search).get("code");
  if (searchCode) return searchCode;

  const hash = window.location.hash.startsWith("#")
    ? window.location.hash.slice(1)
    : window.location.hash;
  return new URLSearchParams(hash).get("code");
}

function readResetErrorFromUrl() {
  if (Platform.OS !== "web" || typeof window === "undefined") return null;

  const search = new URLSearchParams(window.location.search);
  const hash = new URLSearchParams(
    window.location.hash.startsWith("#") ? window.location.hash.slice(1) : window.location.hash
  );
  return (
    search.get("error_description") ??
    search.get("error") ??
    hash.get("error_description") ??
    hash.get("error")
  );
}

function readRecoveryTokensFromUrl() {
  if (Platform.OS !== "web" || typeof window === "undefined") return null;
  const hash = new URLSearchParams(window.location.hash.replace(/^#/, ""));
  if (hash.get("type") !== "recovery") return null;
  const accessToken = hash.get("access_token");
  const refreshToken = hash.get("refresh_token");
  return accessToken && refreshToken ? { access_token: accessToken, refresh_token: refreshToken } : null;
}

const recoveryAttempts = new Map<string, Promise<void>>();

function establishRecoverySession(key: string, exchange: () => Promise<{ data?: any; error: any }>) {
  const existing = recoveryAttempts.get(key);
  if (existing) return existing;
  const attempt = (async () => {
    const { data, error } = await exchange();
    if (error) throw error;
    const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
    if (sessionError || !data?.user || !sessionData.session || data.user.id !== sessionData.session.user.id) {
      throw new Error("recovery_session_missing");
    }
  })();
  recoveryAttempts.set(key, attempt);
  return attempt;
}

function recoveryErrorMessage(stage: string, error: any) {
  const code = String(error?.code ?? "");
  console.warn("Password recovery failed", { stage, code: code || "unknown" });
  if (code === "otp_expired" || code === "otp_disabled") return "This reset link has expired or was already used. Request a new link.";
  if (stage === "code") return "Could not verify this reset link. If it was opened in another browser, request a new link.";
  if (stage === "token_hash" || stage === "hash") return "This reset link is invalid or expired. Request a new link.";
  return "Could not establish a recovery session. Request a new link.";
}

export default function UpdatePassword() {
  const router = useRouter();
  const params = useLocalSearchParams<{ code?: string | string[] }>();
  const recoveryCredentialsRef = useRef<{
    code: string | null;
    tokenHash: string | null;
    tokenType: string | null;
    recoveryTokens: ReturnType<typeof readRecoveryTokensFromUrl>;
  } | null>(null);
  const [ready, setReady] = useState(false);
  const [checking, setChecking] = useState(true);
  const [busy, setBusy] = useState(false);
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const canSubmit = useMemo(
    () => ready && !busy && newPassword.length >= 6 && newPassword === confirmPassword,
    [ready, busy, newPassword, confirmPassword]
  );

  useEffect(() => {
    let cancelled = false;

    async function prepareRecoverySession() {
      setReady(false);
      setChecking(true);
      setErrorMessage(null);

      const urlError = readResetErrorFromUrl();
      if (urlError) {
        if (!cancelled) {
          setErrorMessage("The reset link was rejected or expired. Request a new link.");
          setReady(false);
          setChecking(false);
        }
        return;
      }

      let stage = "missing";
      try {
        if (!recoveryCredentialsRef.current) {
          const search = Platform.OS === "web" && typeof window !== "undefined" ? new URLSearchParams(window.location.search) : null;
          recoveryCredentialsRef.current = {
            code: readResetCodeFromUrl(params.code),
            tokenHash: search?.get("token_hash") ?? null,
            tokenType: search?.get("type") ?? null,
            recoveryTokens: readRecoveryTokensFromUrl(),
          };
        }
        const { code, tokenHash, tokenType, recoveryTokens } = recoveryCredentialsRef.current;
        if (code) {
          stage = "code";
          await establishRecoverySession(`code:${code}`, () => supabase.auth.exchangeCodeForSession(code));
        } else if (tokenHash && tokenType === "recovery") {
          stage = "token_hash";
          await establishRecoverySession(`token_hash:${tokenHash}`, () => supabase.auth.verifyOtp({ token_hash: tokenHash, type: "recovery" }));
        } else if (recoveryTokens) {
          stage = "hash";
          await establishRecoverySession(`hash:${recoveryTokens.access_token}`, () => supabase.auth.setSession(recoveryTokens));
        } else {
          throw new Error("missing_recovery_credentials");
        }

        if (!cancelled) {
          if (Platform.OS === "web" && typeof window !== "undefined") window.history.replaceState(null, "", window.location.pathname);
          setReady(true);
        }
      } catch (error: any) {
        if (!cancelled) {
          setErrorMessage(stage === "missing" ? "This reset link is missing recovery credentials. Request a new link." : recoveryErrorMessage(stage, error));
          setReady(false);
        }
      } finally {
        if (!cancelled) setChecking(false);
      }
    }

    void prepareRecoverySession();
    return () => {
      cancelled = true;
    };
  }, [params.code]);

  async function updatePassword() {
    setErrorMessage(null);
    setMessage(null);

    if (newPassword.length < 6) {
      setErrorMessage("Password must be at least 6 characters.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setErrorMessage("Passwords do not match.");
      return;
    }

    setBusy(true);
    try {
      const { error } = await supabase.auth.updateUser({ password: newPassword });
      if (error) throw error;

      setMessage("Password updated. You can now sign in with your new password.");
      await supabase.auth.signOut();
      setTimeout(() => {
        router.replace("/(auth)/login");
      }, 1200);
    } catch (error: any) {
      const nextMessage = String(error?.message ?? "Could not update password.");
      setErrorMessage(nextMessage);
      Alert.alert("Password update failed", nextMessage);
    } finally {
      setBusy(false);
    }
  }

  return (
    <View style={{ flex: 1, justifyContent: "center", padding: 24, gap: 12 }}>
      <Text style={{ fontSize: 26, fontWeight: "600" }}>Create New Password</Text>
      <Text style={{ fontSize: 16, opacity: 0.7 }}>
        Enter a new password for your Trackside Coach account.
      </Text>
      {checking ? <Text>Verifying reset link...</Text> : null}

      <Text style={{ fontSize: 14, opacity: 0.7 }}>New password</Text>
      <TextInput
        value={newPassword}
        onChangeText={setNewPassword}
        placeholder="At least 6 characters"
        secureTextEntry
        style={{ borderWidth: 1, borderColor: "#ddd", borderRadius: 12, padding: 12, fontSize: 16 }}
      />

      <Text style={{ fontSize: 14, opacity: 0.7 }}>Confirm password</Text>
      <TextInput
        value={confirmPassword}
        onChangeText={setConfirmPassword}
        placeholder="Re-enter password"
        secureTextEntry
        style={{ borderWidth: 1, borderColor: "#ddd", borderRadius: 12, padding: 12, fontSize: 16 }}
      />

      <Pressable
        onPress={updatePassword}
        disabled={!canSubmit}
        style={{
          backgroundColor: canSubmit ? "black" : "#999",
          padding: 14,
          borderRadius: 12,
          alignItems: "center",
          marginTop: 8,
        }}
      >
        <Text style={{ color: "white", fontSize: 16, fontWeight: "600" }}>
          {busy ? "Updating..." : "Update Password"}
        </Text>
      </Pressable>

      {message ? (
        <View
          style={{
            borderWidth: 1,
            borderColor: "#bbf7d0",
            backgroundColor: "#f0fdf4",
            borderRadius: 12,
            padding: 12,
          }}
        >
          <Text style={{ color: "#166534", fontWeight: "700", lineHeight: 20 }}>{message}</Text>
        </View>
      ) : null}

      {errorMessage ? (
        <View
          style={{
            borderWidth: 1,
            borderColor: "#fecaca",
            backgroundColor: "#fef2f2",
            borderRadius: 12,
            padding: 12,
          }}
        >
          <Text selectable style={{ color: "#991b1b", fontWeight: "700", lineHeight: 20 }}>
            {errorMessage}
          </Text>
        </View>
      ) : null}

      {!ready && !checking ? (
        <Pressable onPress={() => router.replace("/(auth)/forgot-password")} style={{ padding: 12 }}>
          <Text style={{ color: "#2563eb", fontWeight: "700" }}>Request a New Reset Link</Text>
        </Pressable>
      ) : null}

      <Pressable
        onPress={() => router.replace(message ? "/(auth)/login" : "/")}
        style={{
          borderWidth: 1,
          borderColor: "#ddd",
          padding: 14,
          borderRadius: 12,
          alignItems: "center",
        }}
      >
        <Text style={{ color: "#111827", fontSize: 16, fontWeight: "600" }}>
          {message ? "Back to Sign In" : "Return to App"}
        </Text>
      </Pressable>
    </View>
  );
}
