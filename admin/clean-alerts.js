
const { initializeApp, cert, applicationDefault } = require('firebase-admin/app');
const { getFirestore } = require('firebase-admin/firestore');
const path = require('path');
const fs = require('fs');

const KEY_PATH = path.join(__dirname, 'serviceAccount.json');
if (process.env.GOOGLE_APPLICATION_CREDENTIALS) {
  initializeApp({ credential: applicationDefault() });
} else if (fs.existsSync(KEY_PATH)) {
  initializeApp({ credential: cert(require(KEY_PATH)) });
} else {
  console.error(`No service account key found at ${KEY_PATH}`);
  process.exit(1);
}


const ICON = String.raw`(?:\p{RI}\p{RI}|[\p{Extended_Pictographic}\p{Emoji_Presentation}][️\p{EMod}]?(?:‍\p{Extended_Pictographic}[️\p{EMod}]?)*)`;
const ALERT_ICONS = new RegExp(ICON, 'gu');
const ALERT_PARENS = /\([^()\n]*[^()\s][^()\n]*\)/;
const RAW_JSON = /^[\s"'“”]*\{|["“”][\w.-]+\\*["“”]\s*:/;
// Trade result: "+$47,539.08 (V5-5M)", "-$116.80 (V5-1M)" - valid without icons
const ALERT_PNL = /[+\-−]?\s*\$\s*\d[\d,]*(?:\.\d+)?\s*\([^()\n]*[^()\s][^()\n]*\)/;
const isAlertFormat = (value) => {
  const text = String(value || '');
  return !RAW_JSON.test(text) &&
    (ALERT_PNL.test(text) || ((text.match(ALERT_ICONS) || []).length >= 3 && ALERT_PARENS.test(text)));
};

(async () => {
  const doDelete = process.argv.includes('--delete');
  const db = getFirestore();
  const snap = await db.collection('tradingview').doc('alerts').collection('tvMessages').get();

  const bad = snap.docs.filter((d) => !isAlertFormat(d.get('messagecontent')));
  console.log(`${snap.size} alert(s), ${snap.size - bad.length} valid, ${bad.length} not in the format:`);
  bad.forEach((d) => console.log(`  ${d.id}  ${JSON.stringify(String(d.get('messagecontent') || '').slice(0, 80))}`));

  if (!bad.length) return;
  if (!doDelete) {
    console.log('\nDry run - nothing deleted. Run with --delete to remove them.');
    return;
  }
  const writer = db.bulkWriter();
  bad.forEach((d) => writer.delete(d.ref));
  await writer.close();
  console.log(`\nDeleted ${bad.length} alert(s).`);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
