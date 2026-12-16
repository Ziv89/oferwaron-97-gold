// ============================================
// membershipPlan.js - the full plan shown at registration, in My Account and
// on Pricing. The price comes from Firebase (siteData/ownerDetails.bitPrice);
// the dates are set by the Cloud Functions (functions/membershipPlan.js -
// keep PLAN_BUSINESS_DAYS the same in both).
// ============================================
export const PLAN_BUSINESS_DAYS = 24;

const TIME_ZONE = 'Asia/Jerusalem';
const DAY_MS = 86400000;

// Calendar day in Israel, as a UTC midnight
const israelDay = (date) =>
  Date.parse(new Intl.DateTimeFormat('en-CA', {
    timeZone: TIME_ZONE, year: 'numeric', month: '2-digit', day: '2-digit',
  }).format(date));

// The plan ends at midnight, so the last day of access is the day before it
const lastMoment = (expiresAt) => new Date(expiresAt.getTime() - 1);

export const planLastDay = (expiresAt) =>
  lastMoment(expiresAt).toLocaleDateString('en-GB', {
    timeZone: TIME_ZONE, weekday: 'long', day: 'numeric', month: 'long', year: 'numeric',
  });

// Business days (Sunday - Thursday) still to come after today
export const businessDaysLeft = (expiresAt, now = new Date()) => {
  const last = israelDay(lastMoment(expiresAt));
  let count = 0;
  for (let day = israelDay(now) + DAY_MS; day <= last; day += DAY_MS) {
    if (new Date(day).getUTCDay() <= 4) count += 1;
  }
  return count;
};
