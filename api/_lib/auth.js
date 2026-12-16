const { initializeApp, getApps, cert } = require('firebase-admin/app');
const { getAuth } = require('firebase-admin/auth');
const { getFirestore } = require('firebase-admin/firestore');

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function adminApp() {
  if (getApps().length) return getApps()[0];

  const {FIREBASE_PROJECT_ID, FIREBASE_CLIENT_EMAIL, FIREBASE_PRIVATE_KEY } = process.env;
  if (!FIREBASE_PROJECT_ID || !FIREBASE_CLIENT_EMAIL || !FIREBASE_PRIVATE_KEY) {
    throw new HttpError(500, 'Server is missing Firebase admin credentials.');
  }

  return initializeApp({
    credential: cert({
      projectId: FIREBASE_PROJECT_ID,
      clientEmail: FIREBASE_CLIENT_EMAIL,
      privateKey: FIREBASE_PRIVATE_KEY.replace(/\\n/g, '\n'),
    }),
  });
}
async function requireSignedInUser(req) {
  const authorization = req.headers.authorization || '';
  const match = authorization.match(/^Bearer (.+)$/);
  if (!match) throw new HttpError(401, 'Please sign in to watch.');

  const app = adminApp();
  let decoded;
  try {
    // checkRevoked: a member signed out everywhere (approval removed) is
    // refused at once, not only when their 1-hour token runs out
    decoded = await getAuth(app).verifyIdToken(match[1], true);
  } catch {
    throw new HttpError(401, 'Your session expired. Please sign in again.');
  }

  return decoded;
}

// Owner approved this account - same rule as isApproved in firestore.rules
// (profiles from before self-registration have no approval field = approved)
async function isApprovedUser(uid) {
  const snap = await getFirestore(adminApp()).collection('users').doc(uid).get();
  if (!snap.exists || (snap.get('approval') || 'approved') !== 'approved') return false;
  // End of the full plan (missing = no end date)
  const planExpiresAt = snap.get('planExpiresAt');
  return !planExpiresAt || planExpiresAt.toMillis() > Date.now();
}

// Signed in AND approved - the server-side gate for member-only content
async function requireApprovedMember(req) {
  const decoded = await requireSignedInUser(req);
  if (!(await isApprovedUser(decoded.uid))) {
    throw new HttpError(403, 'Your membership is not active. See My Account.');
  }
  return decoded;
}

function sendError(res, error) {
  const status = error.status || 500;
  if (status >= 500) console.error('[stream api]', error);
  const message = error.message === 'Server is missing Firebase admin credentials.'
    ? 'Streaming setup is incomplete. Configure FIREBASE_PROJECT_ID, FIREBASE_CLIENT_EMAIL, and FIREBASE_PRIVATE_KEY on the server.'
    : status >= 500
      ? 'Streaming is temporarily unavailable.'
      : error.message;

  return res.status(status).json({
    error: message,
  });
}

// The Android app (Capacitor) loads the site from https://localhost inside a
// WebView, so its calls to these functions are cross-origin. Only those app
// origins get CORS headers; the website itself is same-origin and unaffected.
const APP_ORIGINS = new Set(['https://localhost', 'capacitor://localhost', 'http://localhost']);

// Returns true when the request was a CORS preflight that has been answered.
function handleCors(req, res) {
  const origin = req.headers.origin;
  if (origin && APP_ORIGINS.has(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type');
    res.setHeader('Access-Control-Max-Age', '600');
  }
  if (req.method === 'OPTIONS') {
    res.status(204).end();
    return true;
  }
  return false;
}

module.exports = { adminApp, requireSignedInUser, requireApprovedMember, isApprovedUser, sendError, HttpError, handleCors };