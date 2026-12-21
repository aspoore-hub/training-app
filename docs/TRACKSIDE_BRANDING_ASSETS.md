# Trackside Coach artwork

The approved source is `assets/branding/trackside-icon-source.png`. Do not alter it. Run `node scripts/generate-trackside-assets.js` and `swift scripts/generate-trackside-preview.swift` to regenerate the derived assets.

The generated web files are `public/favicon.ico` (16, 32, and 48 pixel entries), `public/favicon-16.png`, `public/favicon-32.png`, `public/apple-touch-icon.png` (180 × 180), `public/icon-192.png`, `public/icon-512.png`, `public/icon-maskable-512.png`, and `public/trackside-social-preview.png` (1200 × 630).

The generated native files are `assets/icon.png`, `assets/splash-icon.png`, `assets/favicon.png`, and the three `assets/android-icon-*.png` files. Opaque native icons use a matching crimson background; web icons retain the approved icon's transparent exterior.

The Vercel web build copies `public/` into `dist/` after Expo export, so the approved `public/favicon.ico` replaces Expo's generated fallback. Static icon links and manifest URLs use `?v=2` to avoid old cached artwork. Existing iPhone home-screen bookmarks may still need to be removed and added again to refresh their icon.
