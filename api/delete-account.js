// POST /api/delete-account - a member deletes their own account (Google Play
// requires this in the app and on the web; page: /delete-account).
//
// Deletes, for the signed-in user only:
//   users/{uid} and its subcollections (whatsappGroups, pushTokens)
//   subscriptions/{uid}
//   approvalLog entries for this uid
//   the Firebase Auth account (sign-in email + password)
// The caller must have signed in within the last 10 minutes (the page asks
// for the password again first), so a phone left signed in can't be used to
// delete someone's account.
const { getAuth } = require('firebase-admin/auth');
const { getFirestore } = require('firebase-admin/firestore');
const { adminApp, requireSignedInUser, sendError, HttpError, handleCors } = require('./_lib/auth');

const RECENT_SIGN_IN_SECONDS = 10 * 60;

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'private, no-store');
  if (handleCors(req, res)) return;

  try {
    if (req.method !== 'POST') throw new HttpError(405, 'Method not allowed.');

    const decoded = await requireSignedInUser(req);
    if (Date.now() / 1000 - (decoded.auth_time || 0) > RECENT_SIGN_IN_SECONDS) {
      throw new HttpError(401, 'Please enter your password again to confirm.');
    }

    const { uid } = decoded;
    const app = adminApp();
    const db = getFirestore(app);

    await db.recursiveDelete(db.collection('users').doc(uid));
    await db.collection('subscriptions').doc(uid).delete();

    const log = await db.collection('approvalLog').where('uid', '==', uid).get();
    if (!log.empty) {
      const batch = db.batch();
      log.docs.forEach((d) => batch.delete(d.ref));
      await batch.commit();
    }

    try {
      await getAuth(app).deleteUser(uid);
    } catch (err) {
      if (err.code !== 'auth/user-not-found') throw err;
    }

    return res.status(200).json({ deleted: true });
  } catch (error) {
    return sendError(res, error);
  }
};
