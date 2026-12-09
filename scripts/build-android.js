// Builds the web app for the Android (Capacitor) shell and syncs it into /android.
// Does not touch the Vercel build: it only sets env vars for this one build.
//   npm run build:android                 -> API calls go to https://www.oferwaron.com
//   API_BASE_URL=https://x.vercel.app npm run build:android   -> custom backend
// Push notifications turn on only when android/app/google-services.json exists
// (Firebase Console -> Project settings -> Android app) - without it the
// app would crash when registering for notifications.
const { execSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const hasGoogleServices = fs.existsSync(path.join(__dirname, '..', 'android', 'app', 'google-services.json'));

const env = {
  ...process.env,
  REACT_APP_API_BASE_URL: process.env.API_BASE_URL || 'https://www.oferwaron.com',
  REACT_APP_PUSH_ENABLED: hasGoogleServices ? 'true' : 'false',
  GENERATE_SOURCEMAP: 'false',
};

const run = (cmd) => execSync(cmd, { stdio: 'inherit', env });

console.log(`[android] API base: ${env.REACT_APP_API_BASE_URL}`);
console.log(`[android] Push notifications: ${hasGoogleServices ? 'ON' : 'OFF (no android/app/google-services.json)'}`);
run('npm run build');
run('npx cap sync android');
