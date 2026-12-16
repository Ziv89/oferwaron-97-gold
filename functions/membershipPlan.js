/**
 * Full plan: one Bit payment = 24 business days of member access.
 *
 * Business days are Sunday - Thursday, Israel time (holidays are not skipped).
 * Counting starts the day AFTER the payment is confirmed, and access ends at
 * midnight at the end of the last business day.
 */
const PLAN_NAME = "full";
const PLAN_BUSINESS_DAYS = 24;
const PLAN_TIME_ZONE = "Asia/Jerusalem";
const DAY_MS = 24 * 60 * 60 * 1000;

// Israel's clock at `date`, as if it were UTC
const israelClock = (date) => {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-US", {
    timeZone: PLAN_TIME_ZONE, hourCycle: "h23",
    year: "numeric", month: "numeric", day: "numeric",
    hour: "numeric", minute: "numeric", second: "numeric",
  }).formatToParts(date).map(({ type, value }) => [type, Number(value)]));
  return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
};

// 00:00 in Israel on the calendar day `dayUtc` (a UTC midnight) -> real time
const israelMidnight = (dayUtc) => {
  const guess = new Date(dayUtc - 2 * 60 * 60 * 1000); // winter time, UTC+2
  return new Date(guess.getTime() - (israelClock(guess) - dayUtc));
};

const planExpiry = (from = new Date(), businessDays = PLAN_BUSINESS_DAYS) => {
  let day = Math.floor(israelClock(from) / DAY_MS) * DAY_MS;
  for (let left = businessDays; left > 0;) {
    day += DAY_MS;
    if (new Date(day).getUTCDay() <= 4) left--; // Sunday = 0 ... Thursday = 4
  }
  return israelMidnight(day + DAY_MS);
};

module.exports = { PLAN_NAME, PLAN_BUSINESS_DAYS, planExpiry };
