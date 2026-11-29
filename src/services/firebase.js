import { initializeApp } from 'firebase/app';
import { getFirestore } from 'firebase/firestore';
import { getAuth } from 'firebase/auth';
import { getStorage } from 'firebase/storage';
import { initializeAppCheck, ReCaptchaV3Provider } from 'firebase/app-check';

const firebaseConfig = {
  apiKey: process.env.REACT_APP_FIREBASE_API_KEY,
  authDomain: process.env.REACT_APP_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.REACT_APP_FIREBASE_PROJECT_ID,
  storageBucket: process.env.REACT_APP_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: process.env.REACT_APP_FIREBASE_MESSAGING_SENDER_ID,
  appId: process.env.REACT_APP_FIREBASE_APP_ID,
};

const app = initializeApp(firebaseConfig);

// App Check - proves requests to Firestore / Storage / Auth come from this
// site or the Android app, not a bot or script. Turned on by setting
// REACT_APP_RECAPTCHA_SITE_KEY (reCAPTCHA v3 site key, registered under
// Firebase Console -> App Check); without it the site works as before.
// Requests are only REQUIRED to carry it once you press "Enforce" per
// product in the console - check the metrics there first.
// Local development: the console prints a debug token - add it under
// App Check -> Apps -> Manage debug tokens.
const appCheckKey = process.env.REACT_APP_RECAPTCHA_SITE_KEY;
if (appCheckKey && typeof window !== 'undefined') {
  if (process.env.NODE_ENV === 'development') self.FIREBASE_APPCHECK_DEBUG_TOKEN = true; // eslint-disable-line no-restricted-globals
  try {
    initializeAppCheck(app, {
      provider: new ReCaptchaV3Provider(appCheckKey),
      isTokenAutoRefreshEnabled: true,
    });
  } catch (err) {
    console.warn('App Check could not start', err);
  }
}

export const db = getFirestore(app);
export const auth = getAuth(app);
export const storage = getStorage(app);
export const firebaseApp = app;
