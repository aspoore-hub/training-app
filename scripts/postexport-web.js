const fs = require("fs");
const path = require("path");

const root = process.cwd();
const distDir = path.join(root, "dist");
const publicDir = path.join(root, "public");
const indexPath = path.join(distDir, "index.html");

function copyPublicFiles() {
  if (!fs.existsSync(publicDir)) return;
  fs.cpSync(publicDir, distDir, { recursive: true });
}

function ensureHeadTags() {
  if (!fs.existsSync(indexPath)) {
    throw new Error("dist/index.html was not found after web export.");
  }

  let html = fs.readFileSync(indexPath, "utf8");
  html = html.replace(/<title>[^<]*<\/title>/, "<title>Trackside Coach</title>");
  html = html.replace('href="/favicon.ico"', 'href="/favicon.ico?v=2"');
  const tags = [
    '<link rel="icon" href="/favicon.ico?v=2" />',
    '<meta name="description" content="Training plans, workouts, mileage, and athlete logs in one place." />',
    '<meta name="application-name" content="Trackside Coach" />',
    '<meta name="apple-mobile-web-app-capable" content="yes" />',
    '<meta name="apple-mobile-web-app-title" content="Trackside Coach" />',
    '<meta name="apple-mobile-web-app-status-bar-style" content="default" />',
    '<meta name="mobile-web-app-capable" content="yes" />',
    '<meta name="theme-color" content="#790715" />',
    '<link rel="manifest" href="/manifest.json?v=2" />',
    '<meta property="og:type" content="website" />',
    '<meta property="og:title" content="Trackside Coach" />',
    '<meta property="og:description" content="Training plans, workouts, mileage, and athlete logs in one place." />',
    '<meta property="og:url" content="https://www.tracksidecoach.com/" />',
    `<meta name="twitter:card" content="${fs.existsSync(path.join(publicDir, "trackside-social-preview.png")) ? "summary_large_image" : "summary"}" />`,
    '<meta name="twitter:title" content="Trackside Coach" />',
    '<meta name="twitter:description" content="Training plans, workouts, mileage, and athlete logs in one place." />',
  ];
  if (fs.existsSync(path.join(publicDir, "apple-touch-icon.png"))) {
    tags.push('<link rel="apple-touch-icon" href="/apple-touch-icon.png?v=2" />');
  }
  if (fs.existsSync(path.join(publicDir, "trackside-social-preview.png"))) {
    tags.push('<meta property="og:image" content="https://www.tracksidecoach.com/trackside-social-preview.png" />');
    tags.push('<meta name="twitter:image" content="https://www.tracksidecoach.com/trackside-social-preview.png" />');
  }

  const missingTags = tags.filter((tag) => !html.includes(tag));
  if (missingTags.length === 0) return;

  html = html.replace("</head>", `  ${missingTags.join("\n  ")}\n</head>`);
  fs.writeFileSync(indexPath, html);
}

copyPublicFiles();
ensureHeadTags();
