# 97% Gold – Google Play release guide

Everything to copy into Play Console, plus the steps that must be done by hand.
Images for the listing are in this folder:

- `icon-512.png` – App icon (512 × 512)
- `feature-graphic-1024x500.png` – Feature graphic

Regenerate the app icon, splash screen, notification icon and these two images with
`node scripts/generate-app-assets.js`.

---

## 1. One-time setup (before the first build)

### 1a. Push notifications – `google-services.json`
1. Go to [Firebase Console](https://console.firebase.google.com) → your project → ⚙️ **Project settings** → **Your apps** → **Add app** → Android.
2. Package name: `com.oferwaron.gold`. App nickname: `97% Gold Android`.
3. Download **google-services.json** and put it at `android/app/google-services.json`.
4. Don't commit it to git (it's in `.gitignore`).

`npm run build:android` turns push notifications on automatically when that file exists.
Without the file the app still works, just without notifications.

### 1b. Deploy the server parts
```
firebase deploy --only firestore:rules,functions:pushLiveAlert,functions:tvAlertMessage,functions:deleteDailyAlerts
```
- **firestore:rules** – lets the app save its notification token
- **pushLiveAlert** – sends every new Live Alert to members' phones
- **tvAlertMessage / deleteDailyAlerts** – the earlier filter fix and the 01:00 delete time, if they aren't deployed yet

Then push the website (GitHub Pages + Vercel), so these are live:
- `https://www.oferwaron.com/privacy`
- `https://www.oferwaron.com/delete-account`
- `https://www.oferwaron.com/api/delete-account` (Vercel – uses the Firebase admin keys already set there)

### 1c. App Check (only if it is turned on)
If `REACT_APP_RECAPTCHA_SITE_KEY` is set and App Check is **enforced**, add `localhost`
to the reCAPTCHA key's allowed domains (Google Cloud Console → reCAPTCHA). The app runs
at `https://localhost`, so sign-in fails there otherwise.

---

## 2. Build the signed app bundle

```
npm run build:android
npx cap open android
```
Android Studio → **Build → Generate Signed App Bundle / APK → Android App Bundle**
→ **Choose existing…** (your `.jks`) → **release** → **Create**.

File: `android/app/release/app-release.aab`

**Every later upload:** raise `versionCode` (1 → 2 → 3 …) and `versionName` in
`android/app/build.gradle` first. If you already uploaded a build with versionCode 1,
start at 2.

Test on your phone first (▶ Run): sign in, Live Alerts, notification permission,
tap a notification (should open Live Trading), and Delete Account.

---

## 3. Play Console – Create app

| Field | Value |
|---|---|
| App name | 97% Gold |
| Default language | English (United States) – en-US |
| App or game | App |
| Free or paid | Free |

---

## 4. Store listing (Grow → Store presence → Main store listing)

**App name** (max 30)
```
97% Gold
```

**Short description** (max 80)
```
Live XAU/USD gold trading alerts and strategy education for members.
```

**Full description** (max 4000)
```
97% Gold is the members' app for Ofer Waron's gold (XAU/USD) trading strategy.

WHAT YOU GET
• Live Alerts – trading alerts the moment they are sent, with push notifications even when the app is closed
• Live Trading – watch live trading sessions and replays
• Strategy – the full strategy explained, with charts and performance reports
• Core Chart – live signal markers on the chart
• WhatsApp group access and private TradingView indicator requests

FOR MEMBERS
The app is for registered 97% Gold members. Sign in with your member account to open
the member areas. New registrations are approved by the site owner.

RISK WARNING
Trading foreign exchange, gold and other leveraged products carries a high level of
risk and may not be suitable for all investors. You can lose more than your initial
investment. All content and alerts are for education and information only and are
not financial advice. Past performance does not guarantee future results.

Privacy policy: https://www.oferwaron.com/privacy
```

**Graphics**
- App icon: `play-store/icon-512.png`
- Feature graphic: `play-store/feature-graphic-1024x500.png`
- Phone screenshots: at least 2 (up to 8), taken from the app on your phone –
  e.g. Home, Live Alerts, Strategy, Performance Report. Hold Power + Volume down.

**Category:** Finance  **Contact email:** your email  **Website:** https://www.oferwaron.com

---

## 5. App content (Policy → App content)

### Privacy policy
`https://www.oferwaron.com/privacy`

### App access
"All or some functionality is restricted" → Add instructions:
- Name: `Reviewer account`
- Username: an **approved** test member's email (create one and approve it)
- Password: its password
- Instructions: `Sign in with Member Login (top menu). Member areas: Live Trading, Strategy, Performance Report, WhatsApp Group.`

### Ads
No, the app does not contain ads.

### Content rating
Questionnaire → category **All other app types**. Answer **No** to violence, sexual
content, gambling, etc. User interaction: users don't chat with each other in the app.

### Target audience
**18 and over** only. Not designed for children.

### News app
No.

### Financial features
Select: **Other / trading education & signals** (not a bank, loan, crypto exchange or
payment app). If asked whether the app provides investment advice: it provides trading
education and alerts – include the risk warning.

### Government app / Health
No.

### Data safety

**Does your app collect or share user data?** Yes
**Is all data encrypted in transit?** Yes
**Can users request data deletion?** Yes →
`https://www.oferwaron.com/delete-account`

Data types – all **Collected**, **not shared**, **not processed ephemerally**,
**required**, purpose shown:

| Category | Data type | Purpose |
|---|---|---|
| Personal info | Name | Account management |
| Personal info | Email address | Account management, Communications |
| Personal info | Phone number | Account management, Communications |
| Personal info | Other info (date of birth, TradingView username) | Account management, App functionality |
| Financial info | Purchase history (payment report: name on payment) | Account management |
| App activity | Other actions (last-seen time) | App functionality, Fraud prevention & security |
| Device or other IDs | Device or other IDs (push token, session ID) | App functionality (optional: push token only if notifications allowed) |

Not collected: location, contacts, photos/videos, files, messages, health, web history.

> Google treats data sent to service providers (Firebase, Vercel, Cloudflare) on your
> behalf as **not shared**.

### Account deletion
In-app: Member Area → **Delete my account** (and footer → Delete Account).
Web link: `https://www.oferwaron.com/delete-account`

---

## 6. Release

### New personal developer account → closed test first
1. **Test and release → Testing → Closed testing → Create track**
2. Upload `app-release.aab`. When asked about app signing, choose **Use Play App Signing**.
3. Release name: `1.0`. Release notes: `First release`.
4. **Testers** → create an email list with **at least 12** Gmail addresses → save →
   copy the **opt-in link** and send it to them. Each tester opens the link, accepts,
   then installs from Play.
5. Keep at least 12 testers opted in for **14 days in a row**.

### Production
Dashboard → **Apply for production** (after the 14 days) → answer the questions about
your test → once approved: **Production → Create new release** → upload the newest
`.aab` → **Send for review**. Review usually takes a few days.

---

## 7. Policy notes

- **Payments:** since version 1.3 the app shows the full plan (price, 24 business days) and
  a Bit payment button in My Account. **Google requires Play Billing for selling digital
  access in apps, so this can get the app rejected or removed.** To hide it again, show
  `<BitPaymentStep />` in `src/pages/Members.jsx` only when `!isNativeApp()`.
  The Pricing page and "View Pricing" buttons are still hidden in the app.
  In the content rating, answer **Yes** to "allow users to purchase digital goods".
- **Risk warning:** keep it in the full description and in the app (Strategy → Disclaimer).
- **Reviewer account:** keep it approved and its membership active, or the review fails.
  A new reviewer account gets the 24 business day plan when approved – after that it locks.
  Extend it with `node admin/add-member.js <email> 365`.
