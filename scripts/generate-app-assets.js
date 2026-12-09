// Generates the Android app images from the gold Santa logo (public/logo512.png):
//   - launcher icons (normal, round, adaptive foreground) in android/app/src/main/res/mipmap-*
//   - notification icon (white silhouette) ic_stat_notify in drawable-*
//   - splash screens in drawable*/splash.png (same sizes as Capacitor's)
//   - Google Play listing images in play-store/ (512 icon, 1024x500 feature graphic)
// Run from the repo root:  node scripts/generate-app-assets.js
const sharp = require('sharp');
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const LOGO = path.join(ROOT, 'public', 'logo512.png');
const RES = path.join(ROOT, 'android', 'app', 'src', 'main', 'res');
const STORE = path.join(ROOT, 'play-store');
const BG = '#0a0a0a';
const GOLD = '#D4AF37';

const DENSITIES = { mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 };

const logo = (size) => sharp(LOGO).resize(Math.round(size), Math.round(size), { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } }).png().toBuffer();

const canvas = (w, h, background = BG) => sharp({ create: { width: w, height: h, channels: 4, background } });

// Logo centred on a canvas, `scale` = logo size / shorter side
async function centred(w, h, scale, background = BG) {
  const size = Math.min(w, h) * scale;
  return canvas(w, h, background)
    .composite([{ input: await logo(size), gravity: 'center' }])
    .png();
}

const mask = (size, round) => Buffer.from(
  round
    ? `<svg width="${size}" height="${size}"><circle cx="${size / 2}" cy="${size / 2}" r="${size / 2}"/></svg>`
    : `<svg width="${size}" height="${size}"><rect width="${size}" height="${size}" rx="${size * 0.18}"/></svg>`
);

async function launcherIcon(size, round) {
  const img = await (await centred(size, size, 0.78)).toBuffer();
  return sharp(img).composite([{ input: mask(size, round), blend: 'dest-in' }]).png();
}

// White silhouette from the logo's alpha channel (Android tints notification icons)
async function notificationIcon(size) {
  const alpha = await sharp(LOGO).resize(size, size, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })
    .ensureAlpha().extractChannel('alpha').toBuffer();
  return sharp({ create: { width: size, height: size, channels: 3, background: '#ffffff' } })
    .joinChannel(alpha).png();
}

async function main() {
  const out = [];
  const save = async (img, file) => {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    await img.toFile(file);
    out.push(path.relative(ROOT, file));
  };

  for (const [d, k] of Object.entries(DENSITIES)) {
    const dir = path.join(RES, `mipmap-${d}`);
    await save(await launcherIcon(48 * k, false), path.join(dir, 'ic_launcher.png'));
    await save(await launcherIcon(48 * k, true), path.join(dir, 'ic_launcher_round.png'));
    // Adaptive foreground: 108dp canvas, logo inside the 66dp safe zone
    const fg = 108 * k;
    await save(canvas(fg, fg, { r: 0, g: 0, b: 0, alpha: 0 }).composite([{ input: await logo(fg * 0.58), gravity: 'center' }]).png(),
      path.join(dir, 'ic_launcher_foreground.png'));
    await save(await notificationIcon(24 * k), path.join(RES, `drawable-${d}`, 'ic_stat_notify.png'));
  }

  // Splash screens - keep Capacitor's sizes
  for (const dir of fs.readdirSync(RES).filter((d) => d.startsWith('drawable'))) {
    const file = path.join(RES, dir, 'splash.png');
    if (!fs.existsSync(file)) continue;
    const { width, height } = await sharp(file).metadata();
    const buf = await (await centred(width, height, 0.42)).toBuffer();
    await save(sharp(buf), file);
  }

  // Google Play listing
  await save(await centred(512, 512, 0.8), path.join(STORE, 'icon-512.png'));
  const text = Buffer.from(`<svg width="1024" height="500">
    <text x="470" y="235" font-family="Segoe UI, Arial, sans-serif" font-size="96" font-weight="700" fill="${GOLD}">97% Gold</text>
    <text x="474" y="300" font-family="Segoe UI, Arial, sans-serif" font-size="34" fill="#e8e0c8">Live XAU/USD trading alerts</text>
  </svg>`);
  await save(canvas(1024, 500).composite([
    { input: await logo(400), left: 50, top: 50 },
    { input: text, left: 0, top: 0 },
  ]).png(), path.join(STORE, 'feature-graphic-1024x500.png'));

  console.log(out.join('\n'));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
