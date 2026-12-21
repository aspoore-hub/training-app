const fs = require("fs");
const path = require("path");
const Jimp = require("jimp-compact");

const root = path.resolve(__dirname, "..");
const sourcePath = path.join(root, "assets/branding/trackside-icon-source.png");
const crimson = 0x790715ff;

async function save(image, relativePath) {
  const target = path.join(root, relativePath);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  await image.writeAsync(target);
}

async function icon(source, size, opaque = false) {
  const resized = source.clone().resize(size, size, Jimp.RESIZE_BICUBIC);
  if (!opaque) return resized;
  const background = new Jimp(size, size, crimson);
  return background.composite(resized, 0, 0);
}

async function main() {
  const source = await Jimp.read(sourcePath);
  if (source.bitmap.width !== source.bitmap.height) throw new Error("Approved icon source must be square.");

  for (const size of [16, 32]) await save(await icon(source, size), `public/favicon-${size}.png`);
  await save(await icon(source, 48), "assets/favicon.png");
  await save(await icon(source, 180, true), "public/apple-touch-icon.png");
  await save(await icon(source, 192), "public/icon-192.png");
  await save(await icon(source, 512), "public/icon-512.png");
  const maskable = new Jimp(512, 512, crimson);
  maskable.composite(await icon(source, 340), 86, 86);
  await save(maskable, "public/icon-maskable-512.png");
  await save(await icon(source, 1024, true), "assets/icon.png");
  await save(await icon(source, 1024), "assets/splash-icon.png");

  const adaptiveForeground = new Jimp(512, 512, 0x00000000);
  adaptiveForeground.composite(await icon(source, 340), 86, 86);
  await save(adaptiveForeground, "assets/android-icon-foreground.png");
  await save(new Jimp(512, 512, crimson), "assets/android-icon-background.png");
  const monochrome = await icon(source, 432);
  monochrome.scan(0, 0, 432, 432, function (_x, _y, index) {
    const luminance = (this.bitmap.data[index] + this.bitmap.data[index + 1] + this.bitmap.data[index + 2]) / 3;
    const sourceAlpha = this.bitmap.data[index + 3];
    this.bitmap.data[index] = 255;
    this.bitmap.data[index + 1] = 255;
    this.bitmap.data[index + 2] = 255;
    this.bitmap.data[index + 3] = Math.round(sourceAlpha * Math.max(0, Math.min(1, (luminance - 140) / 85)));
  });
  await save(monochrome, "assets/android-icon-monochrome.png");

  const faviconImages = await Promise.all([16, 32, 48].map(async (size) => ({
    size,
    png: await (await icon(source, size)).getBufferAsync(Jimp.MIME_PNG),
  })));
  const directory = Buffer.alloc(6 + faviconImages.length * 16);
  directory.writeUInt16LE(0, 0);
  directory.writeUInt16LE(1, 2);
  directory.writeUInt16LE(faviconImages.length, 4);
  let offset = directory.length;
  faviconImages.forEach(({ size, png }, index) => {
    const entry = 6 + index * 16;
    directory.writeUInt8(size, entry);
    directory.writeUInt8(size, entry + 1);
    directory.writeUInt16LE(1, entry + 4);
    directory.writeUInt16LE(32, entry + 6);
    directory.writeUInt32LE(png.length, entry + 8);
    directory.writeUInt32LE(offset, entry + 12);
    offset += png.length;
  });
  fs.writeFileSync(path.join(root, "public/favicon.ico"), Buffer.concat([directory, ...faviconImages.map(({ png }) => png)]));

}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
