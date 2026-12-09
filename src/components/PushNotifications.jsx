// ============================================
// PushNotifications.jsx - Live Alert push notifications (Android app only)
//
// For signed-in, approved members inside the Android app: asks for the
// notification permission once, registers with Firebase Cloud Messaging and
// saves this phone's token in users/{uid}/pushTokens/{token}. The
// pushLiveAlert Cloud Function (functions/index.js) sends every new Live Alert
// to those tokens, so members get alerts even when the app is closed.
// Tapping a notification opens Live Trading (/trading).
//
// Needs android/app/google-services.json (Firebase Console -> Project settings
// -> Android app com.oferwaron.gold). scripts/build-android.js sets
// REACT_APP_PUSH_ENABLED only when that file exists - without it, registering
// would crash the app.
// ============================================
import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { doc, setDoc, serverTimestamp } from 'firebase/firestore';
import { db } from '../services/firebase';
import { useAuth } from '../contexts/AuthContext';
import { isNativeApp } from '../utils/apiUrl';

const PUSH_ENABLED = process.env.REACT_APP_PUSH_ENABLED === 'true';
const ALERTS_PATH = '/trading';

export default function PushNotifications() {
  const { user, isApproved } = useAuth();
  const navigate = useNavigate();
  const uid = user && isApproved ? user.uid : null;

  useEffect(() => {
    if (!PUSH_ENABLED || !uid || !isNativeApp()) return undefined;

    let cancelled = false;
    const handles = [];

    (async () => {
      try {
        const { PushNotifications: Push } = await import('@capacitor/push-notifications');

        handles.push(
          await Push.addListener('registration', ({ value: token }) => {
            if (!token || token.includes('/')) return;
            setDoc(doc(db, 'users', uid, 'pushTokens', token), {
              token,
              platform: 'android',
              updatedAt: serverTimestamp(),
            }).catch(() => {});
          }),
          await Push.addListener('registrationError', (err) => {
            console.warn('Push registration failed', err);
          }),
          // Notification tapped (app in the background or closed)
          await Push.addListener('pushNotificationActionPerformed', () => {
            navigate(ALERTS_PATH);
          })
        );

        // Alerts channel - high importance so they pop up on screen with sound
        await Push.createChannel({
          id: 'live_alerts',
          name: 'Live Alerts',
          description: 'New trading alerts',
          importance: 5,
          visibility: 1,
          sound: 'default',
          vibration: true,
        }).catch(() => {});

        let { receive } = await Push.checkPermissions();
        if (receive === 'prompt' || receive === 'prompt-with-rationale') {
          ({ receive } = await Push.requestPermissions());
        }
        if (!cancelled && receive === 'granted') await Push.register();
      } catch (err) {
        console.warn('Push notifications unavailable', err);
      }
    })();

    return () => {
      cancelled = true;
      handles.forEach((h) => h?.remove?.());
    };
  }, [uid, navigate]);

  return null;
}
