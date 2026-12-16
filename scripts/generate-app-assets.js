// Generates the Android app images:
//   - launcher icons (normal, round, adaptive) in android/app/src/main/res/mipmap-*
//     from resources/app-icon.jpg - the jeweled Santa + "OferWaron" on white satin
//   - notification icon (white silhouette, Android tints it) ic_stat_notify in
//     drawable-* from the gold Santa public/logo512.png
//   - splash screens in drawable*/splash.png (same sizes as Capacitor's)
//   - Google Play listing images in play-store/ (512 icon, 1024x500 feature graphic)
// Run from the repo root:  node scripts/generate-app-assets.js
const sharp = require('sharp');
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const ICON = path.join(ROOT, 'resources', 'app-icon.jpg');
const SILHOUETTE = path.join(ROOT, 'public', 'logo512.png');
const RES = path.join(ROOT, 'android', 'app', 'src', 'main', 'res');
const STORE = path.join(ROOT, 'play-store');
const BG = '#0a0a0a';
const GOLD = '#D4AF37';

const DENSITIES = { mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 };
const CLEAR = { r: 0, g: 0, b: 0, alpha: 0 };

const icon = (size) => sharp(ICON).resize(Math.round(size), Math.round(size), { fit: 'cover' });
const canvas = (w, h, background = BG) => sharp({ create: { width: w, height: h, channels: 4, background } });

const roundedMask = (size, round, radius = 0.18) => Buffer.from(
  round
    ? `<svg width="${size}" height="${size}"><circle cx="${size / 2}" cy="${size / 2}" r="${size / 2}"/></svg>`
    : `<svg width="${size}" height="${size}"><rect width="${size}" height="${size}" rx="${size * radius}"/></svg>`
);

// Old Android (< 8) launcher icons: the picture, rounded square / circle
async function launcherIcon(size, round) {
  const img = await icon(size).png().toBuffer();
  return sharp(img).composite([{ input: roundedMask(size, round), blend: 'dest-in' }]).png();
}

// Adaptive icon (Android 8+): the phone crops it to its own shape and shows
// only the middle 72 of 108dp. Background = the picture enlarged and blurred
// (satin), foreground = the whole picture in the 66dp safe zone with soft
// edges, so the Santa and "OferWaron" are never cut off.
async function adaptiveLayers(k) {
  const full = Math.round(108 * k);
  const inner = Math.round(66 * k);
  const background = icon(full * 1.35)
    .blur(Math.max(1, 6 * k))
    .resize(full, full, { fit: 'cover' })
    .png();

  const feather = Math.max(2, Math.round(inner * 0.06));
  const edgeMask = await sharp(Buffer.from(
    `<svg width="${inner}" height="${inner}"><rect x="${feather}" y="${feather}" width="${inner - 2 * feather}" height="${inner - 2 * feather}" rx="${inner * 0.12}" fill="#fff"/></svg>`
  )).blur(feather / 2).png().toBuffer();
  const picture = await sharp(await icon(inner).png().toBuffer())
    .composite([{ input: edgeMask, blend: 'dest-in' }])
    .png()
    .toBuffer();
  const foreground = canvas(full, full, CLEAR).composite([{ input: picture, gravity: 'center' }]).png();
  return { background, foreground };
}

// White silhouette from the gold Santa's alpha channel
async function notificationIcon(size) {
  const alpha = await sharp(SILHOUETTE).resize(size, size, { fit: 'contain', background: CLEAR })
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
    const { background, foreground } = await adaptiveLayers(k);
    await save(foreground, path.join(dir, 'ic_launcher_foreground.png'));
    await save(background, path.join(dir, 'ic_launcher_background.png'));
    await save(await notificationIcon(24 * k), path.join(RES, `drawable-${d}`, 'ic_stat_notify.png'));
  }

  // Splash screens (Android < 12) - keep Capacitor's sizes: the picture, rounded, on black
  for (const dir of fs.readdirSync(RES).filter((d) => d.startsWith('drawable'))) {
    const file = path.join(RES, dir, 'splash.png');
    if (!fs.existsSync(file)) continue;
    const { width, height } = await sharp(file).metadata();
    const size = Math.round(Math.min(width, height) * 0.55);
    const pic = await sharp(await icon(size).png().toBuffer())
      .composite([{ input: roundedMask(size, false, 0.12), blend: 'dest-in' }]).png().toBuffer();
    const buf = await canvas(width, height).composite([{ input: pic, gravity: 'center' }]).png().toBuffer();
    await save(sharp(buf), file);
  }

  // Google Play listing
  await save(icon(512).png(), path.join(STORE, 'icon-512.png'));
  const text = Buffer.from(`<svg width="1024" height="500">
    <text x="490" y="235" font-family="Segoe UI, Arial, sans-serif" font-size="96" font-weight="700" fill="${GOLD}">97% Gold</text>
    <text x="494" y="300" font-family="Segoe UI, Arial, sans-serif" font-size="34" fill="#e8e0c8">Live XAU/USD trading alerts</text>
  </svg>`);
  const pic = await sharp(await icon(420).png().toBuffer())
    .composite([{ input: roundedMask(420, false, 0.08), blend: 'dest-in' }]).png().toBuffer();
  await save(canvas(1024, 500).composite([
    { input: pic, left: 40, top: 40 },
    { input: text, left: 0, top: 0 },
  ]).png(), path.join(STORE, 'feature-graphic-1024x500.png'));

  console.log(out.join('\n'));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
