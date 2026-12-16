/**
 * Firebase Functions (v2) - Storage trigger
 * Keeps Firestore in sync with Storage chart images:
 * siteData/tradingStats.tradeViewChartImages = [ofernewChart, ofernewChart1, ofernewChart2, ...]
 */

const { onObjectFinalized, onObjectDeleted } = require("firebase-functions/v2/storage");
const { onRequest } = require("firebase-functions/v2/https");
const { onDocumentCreated, onDocumentUpdated } = require("firebase-functions/v2/firestore");
const { onSchedule } = require("firebase-functions/v2/scheduler");
const { setGlobalOptions } = require("firebase-functions/v2");
const { logger } = require("firebase-functions");
const { defineSecret } = require("firebase-functions/params");
const admin = require("firebase-admin");
const vision = require("@google-cloud/vision");
const { parseCvPdf } = require("./cvParser");
const { PLAN_NAME, PLAN_BUSINESS_DAYS, planExpiry } = require("./membershipPlan");

admin.initializeApp();

// Region close to Israel
setGlobalOptions({ region: "europe-west1" });

// Set once with:
//   firebase functions:secrets:set TV_WEBHOOK_SECRET
// Never put the actual value in this file or in git.
const TV_WEBHOOK_SECRET = defineSecret("TV_WEBHOOK_SECRET");

// ---- helpers ----
function parseChartIndex(filename) {
  // Accept: ofernewChart.jpg, ofernewChart1.png, ofernewChart12.webp
  // ofernewChart (no number) => index 0
  const m = filename.match(/^ofernewChart(\d+)?\.(jpg|jpeg|png|webp)$/i);
  if (!m) return null;
  return m[1] ? Number(m[1]) : 0;
}

exports.syncTradeViewChartImagesV2 = onObjectFinalized(async (event) => {
  const object = event.data;
  const filePath = object?.name || null;
  const bucketName = object?.bucket || null;

  // ✅ ALWAYS write a debug doc so you can see if trigger fired (no logs needed)
  await admin.firestore().collection("_debug").doc("lastStorageEvent").set(
    {
      at: admin.firestore.FieldValue.serverTimestamp(),
      bucketName,
      filePath,
      contentType: object?.contentType || null,
      size: object?.size || null,
    },
    { merge: true }
  );

  try {
    // Only handle files under charts/
    if (!filePath || !filePath.startsWith("charts/")) {
      await admin.firestore().collection("_debug").doc("lastStorageEvent").set(
        { stage: "SKIP_NOT_CHARTS" },
        { merge: true }
      );
      return;
    }

    const filename = filePath.split("/").pop();
    const idx = parseChartIndex(filename);

    if (idx === null) {
      await admin.firestore().collection("_debug").doc("lastStorageEvent").set(
        { stage: "SKIP_NAME_NOT_MATCHED", filename },
        { merge: true }
      );
      return;
    }

    const bucket = admin.storage().bucket(bucketName);

    const [files] = await bucket.getFiles({ prefix: "charts/ofernewChart" });

    const matching = files
      .map((f) => {
        const base = f.name.split("/").pop();
        const i = parseChartIndex(base);
        return i === null ? null : { file: f, index: i, name: f.name };
      })
      .filter(Boolean)
      .sort((a, b) => a.index - b.index);

    const expires = "2035-01-01";
    const urls = await Promise.all(
      matching.map(async ({ file }) => {
        const [url] = await file.getSignedUrl({ action: "read", expires });
        return url;
      })
    );

    await admin.firestore().collection("siteData").doc("tradingStats").set(
      {
        tradeViewChartImages: urls,
        updatedAt: admin.firestore.FieldValue.serverTimestamp(),
      },
      { merge: true }
    );

    await admin.firestore().collection("_debug").doc("lastStorageEvent").set(
      { stage: "SUCCESS", urlsCount: urls.length },
      { merge: true }
    );
  } catch (err) {
    // ✅ save the real error into Firestore so you don't need logs
    await admin.firestore().collection("_debug").doc("lastStorageEvent").set(
      { stage: "ERROR", error: String(err) },
      { merge: true }
    );
    throw err;
  }
});

/**
 * TradingView alert webhook -> signals/{autoId}
 *
 * TradingView never sends your Pine Script here - only whatever plain-text
 * "Message" you type into the alert box. This endpoint expects that message
 * to be JSON shaped like:
 *   { "secret": "...", "symbol": "XAUUSD", "side": "buy", "price": 2650.5 }
 *
 * The secret is checked against TV_WEBHOOK_SECRET (Cloud Secret Manager) so
 * a stranger who finds this URL can't inject fake signals. TradingView can't
 * set custom headers on webhooks, so the secret has to travel inside the
 * body like this - keep it long and random, and don't reuse it anywhere.
 *
 * Never returns TradingView-identifying detail on failure - just 400/401 -
 * so this endpoint can't be used to probe for the right secret.
 */
const ALLOWED_SIDES = ["buy", "sell", "exit"];

exports.tvWebhook = onRequest(
  { secrets: [TV_WEBHOOK_SECRET], cors: false },
  async (req, res) => {
    if (req.method !== "POST") {
      res.status(405).send("Method not allowed");
      return;
    }

    let payload;
    try {
      payload =
        req.body && Object.keys(req.body).length
          ? req.body
          : JSON.parse(req.rawBody.toString("utf8"));
    } catch {
      res.status(400).send("Invalid payload");
      return;
    }

    if (payload.secret !== TV_WEBHOOK_SECRET.value()) {
      res.status(401).send("Unauthorized");
      return;
    }

    const symbol = String(payload.symbol || "").slice(0, 20);
    const side = String(payload.side || "").toLowerCase();
    const price = Number(payload.price);

    if (!symbol || !ALLOWED_SIDES.includes(side) || !Number.isFinite(price)) {
      res.status(400).send("Missing/invalid symbol, side, or price");
      return;
    }

    // Alert time from TradingView if provided (ISO string or epoch ms/sec),
    // otherwise the time the webhook was received.
    let time = admin.firestore.Timestamp.now();
    if (payload.time) {
      const parsed = new Date(payload.time);
      if (!Number.isNaN(parsed.getTime())) time = admin.firestore.Timestamp.fromDate(parsed);
    }

    await admin.firestore().collection("signals").add({
      symbol,
      side,
      price,
      time,
      note: payload.note ? String(payload.note).slice(0, 200) : "",
      receivedAt: admin.firestore.FieldValue.serverTimestamp(),
    });

    res.status(200).send("ok");
  }
);

/**
 * TradingView alert -> Firestore (+ WhatsApp via Wassenger)
 *
 * One TradingView alert hits this function. It always saves the alert to
 *   tradingview/alerts                     latest alert (date, messagecontent, symbol);
 *                                          other fields, e.g. groupName, are left as they are
 *   tradingview/alerts/tvMessages/{autoId} one doc per alert, expireAt = next 00:00 Israel time
 * and, when the payload names a WhatsApp target, also forwards it to
 * Wassenger. Firestore and Wassenger run in parallel - one failing never
 * blocks the other.
 *
 * Accepts both payload styles in the TradingView "Message" box:
 *   1) Firebase JSON:   {"secret":"...","symbol":"{{ticker}}","message":"Gold alert @ {{close}}"}
 *      -> saved to Firestore only (no group/channel = nothing to forward)
 *   2) Wassenger JSON:  {"group":"...@g.us","message":"..."}  (or "channel":"...@newsletter")
 *      -> secret in the webhook URL instead:  ...run.app/?secret=YOUR_SECRET
 *      -> saved to Firestore AND sent to that group / channel
 * A message that isn't JSON at all is saved as plain text (secret must then
 * be in the URL).
 *
 * Secrets (Cloud Secret Manager): TV_WEBHOOK_SECRET (shared with tvWebhook)
 * and WASSENGER_TOKEN. Alerts last until the end of their day: at 00:00
 * Israel time deleteDailyAlerts (below) deletes them all. The Firestore TTL
 * policy on tvMessages.expireAt (firestore.indexes.json) is a backup, and
 * the Live Alerts chat also hides yesterday's alerts by itself.
 */
const WASSENGER_TOKEN = defineSecret("WASSENGER_TOKEN");
const ALERT_TIME_ZONE = "Asia/Jerusalem";
const DEFAULT_ALERT_SYMBOL = "XAUUSD";
const tvAlertsDoc = () => admin.firestore().collection("tradingview").doc("alerts");

// "{{strategy.order.alert_message}}", "{{ticker}}", ... left as text
const UNFILLED_PLACEHOLDER = /\{\{[^{}]*\}\}/;
const hasUnfilledPlaceholder = (text) => UNFILLED_PLACEHOLDER.test(String(text || ""));

// Live Alerts format: includes 3 icons (any emoji) and "(text)", with any other
// text around them, e.g. "LONG 🟨🟨🟨 (V5-1M) | text", "🟨🟨🟨 (V5-1M)",
// "💥🚀💫 (V4-2H)", "⛔⛔⛔ (V5-5M)". Anything else is not saved to Firestore.
// Keep in sync with src/services/alertMessages.js and admin/clean-alerts.js.
const ALERT_ICON = String.raw`(?:\p{RI}\p{RI}|[\p{Extended_Pictographic}\p{Emoji_Presentation}][️\p{EMod}]?(?:‍\p{Extended_Pictographic}[️\p{EMod}]?)*)`;
const ALERT_ICONS = new RegExp(ALERT_ICON, "gu");
const ALERT_PARENS = /\([^()\n]*[^()\s][^()\n]*\)/;
// Raw JSON (starts with "{" or has "key": in it) is a broken webhook payload,
// not an alert - rejected even when it contains 3 icons and "(text)"
const RAW_JSON = /^[\s"'“”]*\{|["“”][\w.-]+\\*["“”]\s*:/;
// Trade result: "+$47,539.08 (V5-5M)", "-$116.80 (V5-1M)" - valid without icons
const ALERT_PNL = /[+\-−]?\s*\$\s*\d[\d,]*(?:\.\d+)?\s*\([^()\n]*[^()\s][^()\n]*\)/;
const isAlertFormat = (value) => {
  const text = String(value || "");
  return !RAW_JSON.test(text) &&
    (ALERT_PNL.test(text) || ((text.match(ALERT_ICONS) || []).length >= 3 && ALERT_PARENS.test(text)));
};

// Millis of 00:00 Israel time on the day of `ms`, plus `addDays` days
// (addDays = 1 -> the coming midnight). DST in Israel switches at 02:00,
// so the current UTC offset is the one at midnight too.
const israelMidnight = (ms, addDays = 0) => {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat("en-US", {
      timeZone: ALERT_TIME_ZONE, hourCycle: "h23",
      year: "numeric", month: "2-digit", day: "2-digit",
      hour: "2-digit", minute: "2-digit", second: "2-digit",
    }).formatToParts(ms).map(({ type, value }) => [type, Number(value)])
  );
  const offset = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) - Math.floor(ms / 1000) * 1000;
  return Date.UTC(p.year, p.month - 1, p.day + addDays) - offset;
};

exports.tvAlertMessage = onRequest(
  { secrets: [TV_WEBHOOK_SECRET, WASSENGER_TOKEN], cors: false },
  async (req, res) => {
    if (req.method !== "POST") {
      res.status(405).send("Method not allowed");
      return;
    }

    // TradingView sends application/json only when the message box is valid
    // JSON; otherwise text/plain, which Firebase hands over as a string.
    let body = req.body;
    if (typeof body === "string" || Buffer.isBuffer(body) || !body || !Object.keys(body).length) {
      const raw = (req.rawBody || "").toString("utf8").trim();
      try {
        body = JSON.parse(raw);
      } catch {
        body = { message: raw };
      }
    }
    if (!body || typeof body !== "object") body = {};

    // Secret: JSON body or webhook URL (?secret=...). Copy/paste often adds
    // spaces or a newline around it - ignore them.
    const received = String(body.secret || req.query.secret || "").trim();
    const expected = TV_WEBHOOK_SECRET.value().trim();
    if (!received || received !== expected) {
      // Never log the secret itself - only enough to tell what went wrong.
      logger.warn("tvAlertMessage: secret mismatch", {
        contentType: req.get("content-type") || "",
        fields: Object.keys(body),
        secretIn: body.secret ? "body" : req.query.secret ? "url" : "none",
        receivedLength: received.length,
        expectedLength: expected.length,
        placeholderLeft: /YOUR_SECRET|PASTE/i.test(received),
      });
      res.status(401).send("Unauthorized");
      return;
    }

    const message = String(body.message || "").trim().slice(0, 4000);
    if (!message) {
      res.status(400).send("Missing message");
      return;
    }
    // A TradingView placeholder that wasn't filled in (e.g. the alert used
    // "{{strategy.order.alert_message}}" on a strategy with no alert_message)
    // is not a real alert - don't save or forward it
    if (hasUnfilledPlaceholder(message)) {
      logger.warn("tvAlertMessage: ignored - unfilled placeholder", { message: message.slice(0, 200) });
      res.status(200).json({ ignored: "unfilled placeholder" });
      return;
    }

    const symbol = String(body.symbol || req.query.symbol || DEFAULT_ALERT_SYMBOL).slice(0, 20);
    const date = admin.firestore.Timestamp.now();
    const tasks = {};

    // Only alerts with 3 icons and "(text)" go to Firestore / the Live Alerts chat
    if (isAlertFormat(message)) {
      // Latest + 12h history written together, so they never disagree
      const batch = admin.firestore().batch();
      batch.create(tvAlertsDoc().collection("tvMessages").doc(), {
        messagecontent: message,
        symbol,
        date,
        expireAt: admin.firestore.Timestamp.fromMillis(israelMidnight(date.toMillis(), 1) + 60 * 60 * 1000),
      });
      // merge: keep fields set by hand on this doc (e.g. groupName)
      batch.set(tvAlertsDoc(), { messagecontent: message, symbol, date }, { merge: true });
      tasks.firestore = batch.commit();
    } else {
      logger.warn("tvAlertMessage: not saved - not in the 3 icons + (text) format", { message: message.slice(0, 200) });
    }

    // Forward to Wassenger only when the payload names a WhatsApp target
    const channel = typeof body.channel === "string" && body.channel.endsWith("@newsletter") ? body.channel : "";
    const group = typeof body.group === "string" && body.group.endsWith("@g.us") ? body.group : "";
    const target = channel ? { channel } : group ? { group } : null;
    if (target) {
      tasks.wassenger = fetch("https://api.wassenger.com/v1/messages", {
        method: "POST",
        headers: { "Content-Type": "application/json", "Token": WASSENGER_TOKEN.value() },
        body: JSON.stringify({ ...target, message }),
      }).then(async (r) => {
        if (!r.ok) throw new Error(`Wassenger HTTP ${r.status}: ${(await r.text()).slice(0, 300)}`);
      });
    } else if (body.group || body.channel) {
      logger.warn("tvAlertMessage: group/channel ignored - expected ...@g.us or ...@newsletter");
    }

    const names = Object.keys(tasks);
    if (!names.length) {
      res.status(200).json({ ignored: "not in the 3 icons + (text) format" });
      return;
    }
    const results = await Promise.allSettled(Object.values(tasks));
    const report = {};
    results.forEach((r, i) => {
      report[names[i]] = r.status === "fulfilled" ? "ok" : "failed";
      if (r.status === "rejected") logger.error(`tvAlertMessage: ${names[i]} failed`, String(r.reason));
    });

    const allOk = results.every((r) => r.status === "fulfilled");
    res.status(allOk ? 200 : 502).json(report);
  }
);

/**
 * New Live Alert -> push notification to the Android app.
 *
 * Sends every alert saved in tradingview/alerts/tvMessages to the phones in
 * users/{uid}/pushTokens (saved by src/components/PushNotifications.jsx), for
 * approved members only. Tokens Firebase reports as dead are deleted.
 * Title = siteData/adminData.groupName (the Live Alerts chat title).
 */
const PUSH_BATCH = 500;
const DEAD_TOKEN_CODES = new Set([
  "messaging/registration-token-not-registered",
  "messaging/invalid-registration-token",
  "messaging/invalid-argument",
]);

exports.pushLiveAlert = onDocumentCreated("tradingview/alerts/tvMessages/{alertId}", async (event) => {
  const message = String(event.data?.get("messagecontent") || "").trim();
  if (!message) return;

  const db = admin.firestore();
  const tokenDocs = (await db.collectionGroup("pushTokens").get()).docs;
  if (!tokenDocs.length) return;

  // Approved members whose plan hasn't ended (profiles without an approval
  // field count as approved; no planExpiresAt = member from before the plan)
  const uids = [...new Set(tokenDocs.map((d) => d.ref.parent.parent.id))];
  const users = await db.getAll(...uids.map((uid) => db.collection("users").doc(uid)));
  const approved = new Set(users
    .filter((u) => u.exists && (u.get("approval") || "approved") === "approved" && !planEnded(u.data()))
    .map((u) => u.id));
  const targets = tokenDocs.filter((d) => approved.has(d.ref.parent.parent.id));
  if (!targets.length) return;

  const title = (await db.collection("siteData").doc("adminData").get()).get("groupName") || "97% Gold Live Alerts";
  const writer = db.bulkWriter();
  let sent = 0;
  let removed = 0;

  for (let i = 0; i < targets.length; i += PUSH_BATCH) {
    const batch = targets.slice(i, i + PUSH_BATCH);
    // Data-only: the app's AlertMessagingService builds the notification itself,
    // with "Open" and "Exit app" buttons (Firebase's automatic ones can't have buttons)
    const result = await admin.messaging().sendEachForMulticast({
      tokens: batch.map((d) => d.id),
      data: { title, body: message.slice(0, 500), path: "/trading", alertId: event.params.alertId },
      android: { priority: "high", ttl: 60 * 60 * 1000 },
    });
    sent += result.successCount;
    result.responses.forEach((r, j) => {
      if (!r.success && DEAD_TOKEN_CODES.has(r.error?.code)) {
        writer.delete(batch[j].ref);
        removed++;
      }
    });
  }

  await writer.close();
  logger.info(`pushLiveAlert: sent ${sent}/${targets.length}, removed ${removed} dead token(s)`);
});



exports.deleteDailyAlerts = onSchedule(
  { schedule: "0 1 * * *", timeZone: ALERT_TIME_ZONE },
  async () => {
    const startOfToday = admin.firestore.Timestamp.fromMillis(israelMidnight(Date.now()));
    const db = admin.firestore();
    const writer = db.bulkWriter();
    let deleted = 0;


    const all = await tvAlertsDoc().collection("tvMessages").get();
    all.forEach((doc) => {
      const sent = doc.get("date")?.toMillis?.() ?? doc.createTime.toMillis();
      if (sent < startOfToday.toMillis() || !isAlertFormat(doc.get("messagecontent"))) {
        writer.delete(doc.ref);
        deleted++;
      }
    });

    const latest = await tvAlertsDoc().get();
    if (latest.exists && latest.get("date") && latest.get("date").toMillis() < startOfToday.toMillis()) {
      const del = admin.firestore.FieldValue.delete();
      writer.update(tvAlertsDoc(), { messagecontent: del, symbol: del, date: del });
    }

    await writer.close();
    logger.info(`deleteDailyAlerts: deleted ${deleted} alert(s) from before ${startOfToday.toDate().toISOString()}`);
  }
);

/**
 * Weekly market close - siteData/tradingTiming
 *
 *   tradingEnd   = when the market closes (Sunday 00:00 Israel)
 *   tradingStart = when it opens again   (Monday 01:00 Israel)
 *
 * The site shows "No market today" between the two. Once tradingStart has
 * passed, this moves both a week ahead (e.g. 15/16 Nov -> 22/23 Nov), keeping
 * the same Israel clock time across a summer / winter time change. Runs daily;
 * a missed week (or several) is caught up in one go. Edit the two dates in the
 * Firebase console at any time - the next run carries on from them.
 */
const WEEK_DAYS = 7;

// Same Israel wall-clock time, `days` later (DST-safe)
const israelAddDays = (ms, days) => {
  const offsetAt = (t) => {
    const p = Object.fromEntries(
      new Intl.DateTimeFormat("en-US", {
        timeZone: ALERT_TIME_ZONE, hourCycle: "h23",
        year: "numeric", month: "2-digit", day: "2-digit",
        hour: "2-digit", minute: "2-digit", second: "2-digit",
      }).formatToParts(t).map(({ type, value }) => [type, Number(value)])
    );
    return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) - Math.floor(t / 1000) * 1000;
  };
  const naive = ms + days * 24 * 60 * 60 * 1000;
  return naive + (offsetAt(ms) - offsetAt(naive));
};

exports.rollTradingTiming = onSchedule(
  { schedule: "5 1 * * *", timeZone: ALERT_TIME_ZONE },
  async () => {
    const ref = admin.firestore().collection("siteData").doc("tradingTiming");
    const snap = await ref.get();
    const start = snap.get("tradingStart")?.toMillis?.();
    const end = snap.get("tradingEnd")?.toMillis?.();
    if (!start || !end) {
      logger.warn("rollTradingTiming: siteData/tradingTiming needs tradingStart and tradingEnd timestamps");
      return;
    }

    const now = Date.now();
    let nextStart = start;
    let nextEnd = end;
    while (nextStart <= now) {
      nextStart = israelAddDays(nextStart, WEEK_DAYS);
      nextEnd = israelAddDays(nextEnd, WEEK_DAYS);
    }
    if (nextStart === start) {
      logger.info(`rollTradingTiming: market opens ${new Date(start).toISOString()} - nothing to do`);
      return;
    }

    await ref.update({
      tradingStart: admin.firestore.Timestamp.fromMillis(nextStart),
      tradingEnd: admin.firestore.Timestamp.fromMillis(nextEnd),
    });
    logger.info(`rollTradingTiming: next close ${new Date(nextEnd).toISOString()}, open ${new Date(nextStart).toISOString()}`);
  }
);

/**
 * Registration -> Bit payment -> approval, all by WhatsApp to the owner
 *
 *   1. users/{uid} created as approval 'pending' (register form, or the first
 *      sign-in of an account made in the Console) -> "new registration"
 *      message with a Reject link only.
 *   2. The member pays with Bit and presses "Payment confirmed" in My Account
 *      (paymentStatus 'reported') -> "payment reported" message with
 *      Payment received - approve / Payment not found links.
 * Links go to reviewRegistration (below). You can still approve / reject in
 * Firestore -> users/{uid} -> approval, or with
 * node admin/add-member.js --approve / --reject <email>.
 *
 * The owner's number lives in adminData/ownerDetails.whatsapp (e.g.
 * "+972..."). Unlike siteData that doc is closed to every client by the
 * Firestore rules - only this Admin SDK code reads it. Sent with Wassenger
 * (WASSENGER_TOKEN secret); adminData/ownerDetails.callmebotApiKey is used
 * instead when there's no Wassenger token.
 *
 * A failed send is logged and recorded on _debug/lastRegistrationAlert
 * (or _debug/lastPaymentAlert) but
 * never retried, so a provider outage can't spam you later.
 */
const crypto = require("crypto");

const REVIEW_LINK_DAYS = 7;
const REVIEW_ACTIONS = {
  approve: {
    approval: "approved", verb: "✅ Payment received - approve", button: "approve",
    question: "Bit payment received? Approve this member", done: "✅ Approved",
    after: `Payment confirmed. Full plan active for ${PLAN_BUSINESS_DAYS} business days.`,
  },
  reject: {
    approval: "rejected", verb: "❌ Reject", button: "reject",
    question: "Reject this registration?", done: "❌ Rejected",
    after: "They will not get member access.",
  },
  nopay: {
    approval: null, verb: "⚠️ Payment not found", button: "reject",
    question: "Couldn't find their Bit payment?", done: "⚠️ Marked as not found",
    after: "They see it in My Account and can pay / report again.",
  },
};

// ---- full plan (membershipPlan.js) ----
// users/{uid}.planExpiresAt is what locks access (firestore.rules,
// storage.rules, the Vercel API and the site all check it). Members from
// before the plan have no planExpiresAt and are never locked by it.
// subscriptions/{uid} gets the same dates for signals, streams and My Account.
const planEnded = (user) => {
  const expiresAt = user.planExpiresAt?.toDate?.();
  return Boolean(expiresAt && expiresAt <= new Date());
};

const startPlan = (tx, uid, now, price) => {
  const db = admin.firestore();
  const expiresAt = admin.firestore.Timestamp.fromDate(planExpiry(now.toDate()));
  tx.set(db.collection("users").doc(uid), {
    planStartedAt: now, planExpiresAt: expiresAt, paymentStatus: "confirmed", paymentConfirmedAt: now,
  }, { merge: true });
  tx.set(db.collection("subscriptions").doc(uid), {
    status: "active", plan: PLAN_NAME, startedAt: now, expiresAt,
    price: price || null, source: "bit", cancelledAt: null,
  }, { merge: true });
  return expiresAt;
};

const planPrice = async () =>
  (await admin.firestore().collection("siteData").doc("ownerDetails").get()).get("bitPrice");

const formatPlanDate = (timestamp) =>
  // The plan ends at midnight - show the last day they still have access
  new Date(timestamp.toMillis() - 1).toLocaleDateString("en-GB", { timeZone: ALERT_TIME_ZONE });

// Review links are signed with their own secret, so a leaked TradingView
// webhook URL (which carries TV_WEBHOOK_SECRET) can't be used to forge an
// approval. Set once with:  firebase functions:secrets:set REVIEW_LINK_SECRET
// Changing it invalidates links already sent.
const REVIEW_LINK_SECRET = defineSecret("REVIEW_LINK_SECRET");
const reviewSignature = (uid, action, exp) =>
  crypto
    .createHmac("sha256", REVIEW_LINK_SECRET.value())
    .update(`${uid}:${action}:${exp}`)
    .digest("hex");

const reviewSignatureValid = (uid, action, exp, sig) => {
  const expected = Buffer.from(reviewSignature(uid, action, exp), "hex");
  const given = Buffer.from(String(sig || ""), "hex");
  return given.length === expected.length && crypto.timingSafeEqual(given, expected);
};

const reviewLink = (uid, action) => {
  const exp = Date.now() + REVIEW_LINK_DAYS * 24 * 60 * 60 * 1000;
  const project = process.env.GCLOUD_PROJECT || admin.app().options.projectId;
  const qs = new URLSearchParams({ uid, action, exp: String(exp), sig: reviewSignature(uid, action, exp) });
  return `https://europe-west1-${project}.cloudfunctions.net/reviewRegistration?${qs}`;
};

// Sends `text` to the owner's WhatsApp (adminData/ownerDetails.whatsapp) via
// Wassenger, or CallMeBot when there's no Wassenger token. Never retried, so a
// provider outage can't spam you later. Result goes to _debug/<debugDoc>.
async function sendOwnerWhatsApp(text, debugDoc, extra = {}) {
  const owner = (await admin.firestore()
    .collection("adminData").doc("ownerDetails").get()).data() || {};
  const wassengerToken = WASSENGER_TOKEN.value() || owner.wassengerToken;
  let stage = "SENT";
  let error = null;
  let provider = null;
  let request = null;
  if (owner.whatsapp && wassengerToken) {
    provider = "wassenger";
    request = fetch("https://api.wassenger.com/v1/messages", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Token": wassengerToken,
      },
      body: JSON.stringify({ phone: owner.whatsapp, message: text }),
    });
  } else if (owner.whatsapp && owner.callmebotApiKey) {
    provider = "callmebot";
    request = fetch(
      "https://api.callmebot.com/whatsapp.php" +
      `?phone=${encodeURIComponent(owner.whatsapp)}` +
      `&text=${encodeURIComponent(text)}` +
      `&apikey=${encodeURIComponent(owner.callmebotApiKey)}`);
  }

  if (!request) {
    stage = "ERROR";
    error = "adminData/ownerDetails needs whatsapp (and a WASSENGER_TOKEN " +
      "secret or callmebotApiKey)";
  } else {
    try {
      const res = await request;
      if (!res.ok) {
        stage = "ERROR";
        error = `HTTP ${res.status}: ${(await res.text()).slice(0, 300)}`;
      }
    } catch (err) {
      stage = "ERROR";
      error = String(err);
    }
  }

  if (error) console.error(`Owner WhatsApp (${debugDoc}) failed`, error);

  await admin.firestore().collection("_debug").doc(debugDoc).set({
    at: admin.firestore.FieldValue.serverTimestamp(),
    provider,
    stage,
    error,
    ...extra,
  });
}

// Access price shown on Pricing (siteData/ownerDetails.bitPrice), e.g. "₪300"
const bitPriceText = async () => {
  const price = await planPrice();
  return price ? `₪${price}` : "-";
};

// New registration: details + a Reject link only. Approval waits for the Bit
// payment - the approve link comes with the "payment reported" message below.
exports.notifyNewRegistration = onDocumentCreated(
  { document: "users/{uid}", secrets: [WASSENGER_TOKEN, REVIEW_LINK_SECRET] },
  async (event) => {
    const user = event.data?.data();
    if (!user || user.approval !== "pending") return;
    const uid = event.params.uid;

    const text = [
      "🔔 New 97% Gold registration - waiting for Bit payment",
      `Name: ${user.displayName || "-"}`,
      `Phone: ${user.phone || "-"}`,
      `Email: ${user.email || "-"}`,
      `Date of birth: ${user.dateOfBirth || "-"}`,
      "",
      "You'll get the approve link once they report their Bit payment.",
      "",
      `❌ Reject (spam / not welcome): ${reviewLink(uid, "reject")}`,
    ].join("\n");

    await sendOwnerWhatsApp(text, "lastRegistrationAlert", { uid });
  }
);

// A pending member, or one whose plan ended (renewal), pressed "Payment confirmed" in
// My Account (paymentStatus -> 'reported'): ask the owner to check Bit and confirm.
exports.notifyPaymentReported = onDocumentUpdated(
  { document: "users/{uid}", secrets: [WASSENGER_TOKEN, REVIEW_LINK_SECRET] },
  async (event) => {
    const before = event.data.before.data() || {};
    const user = event.data.after.data() || {};
    if (before.paymentStatus === "reported" || user.paymentStatus !== "reported") return;
    const approval = user.approval || "approved";
    const renewal = approval === "approved" && Boolean(user.planExpiresAt);
    if (approval !== "pending" && !renewal) return;
    const uid = event.params.uid;

    const text = [
      renewal ?
        "🔄 Payment confirmed by member (RENEWAL) - check your Bit app before approving" :
        "💳 Payment confirmed by member - check your Bit app before approving",
      `Member: ${user.displayName || "-"} (${user.email || "-"})`,
      `Phone: ${user.phone || "-"}`,
      `Name on Bit: ${user.paymentName || "-"}`,
      user.paymentNote ? `Note: ${user.paymentNote}` : null,
      `Full plan: ${await bitPriceText()} for ${PLAN_BUSINESS_DAYS} business days`,
      "",
      `✅ Payment received - approve: ${reviewLink(uid, "approve")}`,
      "",
      `⚠️ Payment not found: ${reviewLink(uid, "nopay")}`,
      "",
      `Links expire in ${REVIEW_LINK_DAYS} days.`,
    ].filter((line) => line !== null).join("\n");

    await sendOwnerWhatsApp(text, "lastPaymentAlert", { uid });
  }
);

/**
 * Links from the WhatsApp messages above:
 *   approve - payment received: approval = approved, paymentStatus = confirmed,
 *             and the full plan starts (or restarts, for a renewal)
 *   reject  - approval = rejected
 *   nopay   - payment not found: paymentStatus back to unpaid (member is told
 *             and can report again); approval stays as it was
 *
 * GET  shows who it is and a confirm button - nothing changes yet, so
 *      WhatsApp's link preview (which opens links by itself) can't decide.
 * POST (the button) checks the signature + expiry and saves the change.
 * The Console / admin/add-member.js --approve still work as an override
 * (e.g. paid in cash).
 */
const escapeHtml = (s) =>
  String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;" }[c]));

const reviewPage = (title, body) => `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>${escapeHtml(title)} - 97% Gold</title>
<style>
  body { margin: 0; min-height: 100vh; display: flex; align-items: center; justify-content: center;
         font-family: "Segoe UI", Helvetica, Arial, sans-serif; background: #0b141a; color: #e9edef; }
  .card { width: min(92vw, 420px); padding: 28px 24px; border-radius: 16px; background: #202c33;
          border: 1px solid rgba(255, 215, 0, 0.45); box-shadow: 0 12px 40px rgba(0, 0, 0, 0.5); text-align: center; }
  h1 { margin: 0 0 16px; font-size: 1.35rem; color: #ffd700; }
  dl { margin: 0 0 20px; text-align: left; display: grid; grid-template-columns: auto 1fr; gap: 6px 12px; }
  dt { color: #8696a0; } dd { margin: 0; overflow-wrap: anywhere; }
  p { color: #8696a0; line-height: 1.5; }
  button { width: 100%; padding: 14px; border: 0; border-radius: 10px; font-size: 1.05rem; font-weight: 700; cursor: pointer; }
  .approve { background: #25d366; color: #0b141a; } .reject { background: #f15c6d; color: #fff; }
</style></head>
<body><main class="card">${body}</main></body></html>`;

exports.reviewRegistration = onRequest(
  { secrets: [REVIEW_LINK_SECRET], cors: false },
  async (req, res) => {
    const src = req.method === "POST" ? { ...req.query, ...req.body } : req.query;
    const uid = String(src.uid || "");
    const action = String(src.action || "");
    const exp = Number(src.exp);
    const sig = String(src.sig || "");

    res.set("Cache-Control", "no-store");

    if (!uid || !REVIEW_ACTIONS[action] || !Number.isFinite(exp) || !reviewSignatureValid(uid, action, exp, sig)) {
      res.status(403).send(reviewPage("Invalid link", "<h1>Invalid link</h1><p>This link is not valid. Use the link from the WhatsApp message.</p>"));
      return;
    }
    if (Date.now() > exp) {
      res.status(410).send(reviewPage("Link expired", "<h1>Link expired</h1><p>Approve or reject in Firebase Console, or with admin/add-member.js.</p>"));
      return;
    }

    const userRef = admin.firestore().collection("users").doc(uid);
    const snap = await userRef.get();
    if (!snap.exists) {
      res.status(404).send(reviewPage("Not found", "<h1>Registration not found</h1><p>This account no longer exists.</p>"));
      return;
    }
    const user = snap.data();
    const current = user.approval || "approved";
    const payment = user.paymentStatus || "unpaid";
    const act = REVIEW_ACTIONS[action];
    // Whether they confirmed their email address (Firebase Auth)
    const emailVerified = await admin.auth().getUser(uid)
      .then((u) => (u.emailVerified ? "✅ Yes" : "⚠️ Not yet"), () => "-");
    const reported = user.paymentReportedAt?.toDate?.();
    const details = (status, paymentStatus) => `<dl>
      <dt>Name</dt><dd>${escapeHtml(user.displayName || "-")}</dd>
      <dt>Phone</dt><dd>${escapeHtml(user.phone || "-")}</dd>
      <dt>Email</dt><dd>${escapeHtml(user.email || "-")}</dd>
      <dt>Email verified</dt><dd>${escapeHtml(emailVerified)}</dd>
      <dt>Name on Bit</dt><dd>${escapeHtml(user.paymentName || "-")}</dd>
      ${user.paymentNote ? `<dt>Note</dt><dd>${escapeHtml(user.paymentNote)}</dd>` : ""}
      <dt>Reported</dt><dd>${reported ? escapeHtml(reported.toLocaleString("en-GB", { timeZone: ALERT_TIME_ZONE })) : "-"}</dd>
      <dt>Payment</dt><dd>${escapeHtml(paymentStatus)}</dd>
      <dt>Status</dt><dd>${escapeHtml(status)}</dd>
    </dl>`;

    // Nothing left to do for this link
    const isDone = (approval, paymentStatus) => {
      if (action === "nopay") return paymentStatus !== "reported" || approval === "rejected";
      // Already approved, but a renewal payment is waiting
      if (action === "approve" && approval === "approved") return paymentStatus !== "reported";
      return approval === act.approval;
    };
    if (isDone(current, payment)) {
      res.send(reviewPage("Already done", `<h1>Already handled</h1>${details(current, payment)}`));
      return;
    }

    if (req.method === "GET") {
      const hidden = ["uid", "action", "exp", "sig"]
        .map((k) => `<input type="hidden" name="${k}" value="${escapeHtml(src[k])}">`).join("");
      const warn = action === "approve" && payment !== "reported" ?
        "<p>⚠️ They haven't reported a Bit payment yet.</p>" : "";
      res.send(reviewPage(act.verb, `<h1>${escapeHtml(act.question)}</h1>${details(current, payment)}${warn}
        <form method="POST">${hidden}<button class="${act.button}" type="submit">${escapeHtml(act.verb)}</button></form>`));
      return;
    }

    if (req.method !== "POST") {
      res.status(405).send("Method not allowed");
      return;
    }

    const now = admin.firestore.Timestamp.now();
    const update =
      action === "approve" ? { approval: "approved", approvedAt: now, paymentStatus: "confirmed", paymentConfirmedAt: now } :
      action === "reject" ? { approval: "rejected", rejectedAt: now } :
      { paymentStatus: "unpaid", paymentNotFoundAt: now };
    const price = action === "approve" ? await planPrice() : null;
    // Checked again inside the transaction, so a double tap can't start two plans
    const result = await admin.firestore().runTransaction(async (tx) => {
      const fresh = (await tx.get(userRef)).data();
      if (!fresh || isDone(fresh.approval || "approved", fresh.paymentStatus || "unpaid")) return { handled: true };
      tx.set(userRef, update, { merge: true });
      return { expiresAt: action === "approve" ? startPlan(tx, uid, now, price) : null };
    });
    if (result.handled) {
      res.send(reviewPage("Already done", "<h1>Already handled</h1>"));
      return;
    }
    logger.info(`reviewRegistration: ${uid} ${action} (approval ${current}, payment ${payment})`);
    res.send(reviewPage("Done", `<h1>${escapeHtml(act.done)}</h1>${details(update.approval || current, update.paymentStatus || payment)}
      <p>${escapeHtml(act.after)}${result.expiresAt ? ` Last day: ${formatPlanDate(result.expiresAt)}.` : ""}</p>`));
  }
);

/**
 * users/{uid}.approval changed (review link, admin/add-member.js or by hand
 * in the Firebase Console):
 *   - every change is recorded in approvalLog/{autoId}
 *     { uid, email, from, to, at } - owner-only (Firestore rules deny all)
 *   - approved -> anything else signs the member out on every device:
 *     their refresh tokens are revoked, so the site and the Vercel stream API
 *     refuse their current session (Firestore rules already block the data
 *     the moment approval changes)
 *   - approved by hand (Console or add-member.js --approve, e.g. paid in cash):
 *     starts the full plan too, unless the member already has one or the owner
 *     gave them their own subscription dates
 */
exports.onApprovalChange = onDocumentUpdated("users/{uid}", async (event) => {
  const before = event.data.before.get("approval") || "approved";
  const after = event.data.after.get("approval") || "approved";
  if (before === after) return;

  const uid = event.params.uid;
  const tasks = [
    admin.firestore().collection("approvalLog").add({
      uid,
      email: event.data.after.get("email") || "",
      from: before,
      to: after,
      at: admin.firestore.FieldValue.serverTimestamp(),
    }),
  ];
  if (before === "approved") {
    tasks.push(admin.auth().revokeRefreshTokens(uid).catch((err) => {
      if (err.code !== "auth/user-not-found") throw err;
    }));
  }
  if (after === "approved") {
    tasks.push((async () => {
      const price = await planPrice();
      const db = admin.firestore();
      await db.runTransaction(async (tx) => {
        const user = await tx.get(db.collection("users").doc(uid));
        const sub = await tx.get(db.collection("subscriptions").doc(uid));
        if (!user.exists || user.get("approval") !== "approved" || user.get("planExpiresAt")) return;
        if (sub.get("expiresAt")?.toMillis?.() > Date.now()) return;
        startPlan(tx, uid, admin.firestore.Timestamp.now(), price);
      });
    })());
  }
  await Promise.all(tasks);
  logger.info(`onApprovalChange: ${uid} ${before} -> ${after}`);
});

/**
 * documents/<name>.pdf -> strategyDocuments/<name> (Strategy page overview)
 *
 * Every PDF in documents/ except the CVs (osn.pdf, plus500.pdf, ...) becomes
 * one switchable overview on the Strategy page. The PDFs are slides saved
 * as pictures - no text layer - so the text is read with Cloud Vision OCR
 * (Hebrew + English). Upload / replace a PDF and this runs by itself;
 * deleting the PDF removes its overview.
 *
 * Stored per page: paragraphs in reading order with their relative size and
 * position (0-1 of the page), so the site can tell the slide title, the small
 * label above it and each card's heading / text apart:
 *   pages: [{ paragraphs: [{ text, h, top, x }] }]
 *
 * Progress / errors are written to _debug/lastStrategyDocument.
 */
// documents/<name>.pdf, except the CVs (cv.pdf, cvgold.pdf, ...)
// CVs (About page) and the disclaimer (its own Strategy section) are not overviews
const STRATEGY_PDF = /^documents\/(?!cv|disclaimer)([^/]+)\.pdf$/i;
const strategyDocName = (filePath) => filePath?.match(STRATEGY_PDF)?.[1] || null;
const VISION_PAGES_PER_CALL = 5; // Cloud Vision limit for inline PDFs

const round = (n) => Math.round(n * 10000) / 10000;

// Bounding box of normalized vertices (Vision omits coordinates that are 0)
function box(boundingBox) {
  const v = (boundingBox?.normalizedVertices || []).map((p) => ({
    x: p.x || 0,
    y: p.y || 0,
  }));
  const xs = v.map((p) => p.x);
  const ys = v.map((p) => p.y);
  return {
    minX: Math.min(...xs), maxX: Math.max(...xs),
    minY: Math.min(...ys), maxY: Math.max(...ys),
  };
}

// Paragraph text with the spaces / line breaks Vision detected
function paragraphText(paragraph) {
  let text = "";
  for (const word of paragraph.words || []) {
    for (const symbol of word.symbols || []) {
      text += symbol.text;
      const br = symbol.property?.detectedBreak?.type;
      if (br === "SPACE" || br === "SURE_SPACE") text += " ";
      else if (br === "EOL_SURE_SPACE" || br === "LINE_BREAK") text += " ";
      else if (br === "HYPHEN") text += "-";
    }
  }
  return text.replace(/\s+/g, " ").trim();
}

function pageParagraphs(page) {
  const out = [];
  for (const block of page.blocks || []) {
    for (const paragraph of block.paragraphs || []) {
      const text = paragraphText(paragraph);
      if (!text) continue;
      // Average word height = font size; the paragraph box would also
      // count extra lines
      const heights = (paragraph.words || []).map((w) => {
        const b = box(w.boundingBox);
        return b.maxY - b.minY;
      });
      const b = box(paragraph.boundingBox);
      out.push({
        text,
        h: round(heights.reduce((a, c) => a + c, 0) / (heights.length || 1)),
        top: round(b.minY),
        x: round((b.minX + b.maxX) / 2),
      });
    }
  }
  return out;
}

exports.extractStrategyDocument = onObjectFinalized(
  { timeoutSeconds: 300, memory: "512MiB" },
  async (event) => {
    const filePath = event.data?.name;
    const name = strategyDocName(filePath);
    if (!name) return;

    const db = admin.firestore();
    const debug = db.collection("_debug").doc("lastStrategyDocument");
    await debug.set({
      at: admin.firestore.FieldValue.serverTimestamp(),
      filePath,
      stage: "STARTED",
      error: null,
    });

    try {
      const [content] = await admin.storage()
        .bucket(event.data.bucket).file(filePath).download();

      const client = new vision.ImageAnnotatorClient();

      // OCR the given page numbers; returns the file's total page count
      const pages = [];
      const ocrPages = async (pageNumbers) => {
        const [result] = await client.batchAnnotateFiles({
          requests: [{
            inputConfig: { content, mimeType: "application/pdf" },
            features: [{ type: "DOCUMENT_TEXT_DETECTION" }],
            imageContext: { languageHints: ["he", "en"] },
            pages: pageNumbers,
          }],
        });
        const fileResponse = result.responses[0];
        for (const res of fileResponse.responses || []) {
          if (res.error?.message) throw new Error(res.error.message);
          const page = res.fullTextAnnotation?.pages?.[0];
          pages.push({ paragraphs: page ? pageParagraphs(page) : [] });
        }
        return fileResponse.totalPages || 1;
      };

      // Page 1 first to learn the page count (asking past the last page
      // is an error), then the rest in batches
      const totalPages = await ocrPages([1]);
      for (let first = 2; first <= totalPages; first += VISION_PAGES_PER_CALL) {
        const batch = [];
        for (let p = first; p < first + VISION_PAGES_PER_CALL && p <= totalPages; p++) {
          batch.push(p);
        }
        await ocrPages(batch);
      }

      await db.collection("strategyDocuments").doc(name).set({
        name,
        source: filePath,
        pageCount: pages.length,
        pages,
        updatedAt: admin.firestore.FieldValue.serverTimestamp(),
      });

      await debug.set({ stage: "SUCCESS", pageCount: pages.length }, { merge: true });
    } catch (err) {
      await debug.set({ stage: "ERROR", error: String(err) }, { merge: true });
      throw err;
    }
  }
);

// PDF deleted from documents/ -> its overview disappears from the site
exports.removeStrategyDocument = onObjectDeleted(async (event) => {
  const name = strategyDocName(event.data?.name);
  if (!name) return;
  await admin.firestore().collection("strategyDocuments").doc(name).delete();
});

/**
 * documents/cvgold.pdf -> siteData/cvContent (About page, coin side panel)
 *
 * The PDF has a real text layer, so no OCR: cvParser.js turns it into the
 * same blocks the About panel shows - paragraphs, section headings and
 * lists, keeping which words are bold / italic. (cv.pdf stays the file
 * behind the About page's View / Download CV buttons.)
 *
 * Progress / errors are written to _debug/lastCvContent.
 */
const CV_PDF = "documents/cvgold.pdf";

exports.extractCvContent = onObjectFinalized(
  { memory: "512MiB" },
  async (event) => {
    const filePath = event.data?.name;
    if (filePath !== CV_PDF) return;

    const db = admin.firestore();
    const debug = db.collection("_debug").doc("lastCvContent");
    await debug.set({
      at: admin.firestore.FieldValue.serverTimestamp(),
      filePath,
      stage: "STARTED",
      error: null,
    });

    try {
      const [buffer] = await admin.storage()
        .bucket(event.data.bucket).file(filePath).download();
      const { blocks, footer } = await parseCvPdf(new Uint8Array(buffer));

      await db.collection("siteData").doc("cvContent").set({
        source: filePath,
        blocks,
        footer,
        updatedAt: admin.firestore.FieldValue.serverTimestamp(),
      });
      await debug.set({ stage: "SUCCESS", blockCount: blocks.length }, { merge: true });
    } catch (err) {
      await debug.set({ stage: "ERROR", error: String(err) }, { merge: true });
      throw err;
    }
  }
);
