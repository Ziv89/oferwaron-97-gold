// ============================================
// birthDate.js - date of birth helpers for the register form.
// Typed as DD/MM/YYYY, saved as YYYY-MM-DD (the format the Firestore rules accept).
// ============================================
export const MIN_AGE = 18; // same as the Privacy Policy ("adults aged 18 and over")
export const MIN_YEAR = 1900;

const pad = (n) => String(n).padStart(2, '0');

export const toIso = (year, month, day) => `${year}-${pad(month)}-${pad(day)}`;
export const daysInMonth = (year, month) => new Date(year, month, 0).getDate();

// Latest date of birth that is old enough today
export const latestBirthDate = (now = new Date()) =>
  toIso(now.getFullYear() - MIN_AGE, now.getMonth() + 1, now.getDate());

export const isoToText = (iso) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || '');
  return m ? `${m[3]}/${m[2]}/${m[1]}` : '';
};

// Adds the slashes while typing: 15031985 -> 15/03/1985, 5/3/1985 -> 05/03/1985.
// Deleting (shorter than before) is left alone so the cursor doesn't jump.
export const formatTyped = (raw, previous = '') => {
  const fromIso = isoToText(raw.trim()); // browser autofill gives YYYY-MM-DD
  if (fromIso) return fromIso;

  let text = raw.replace(/[.\-\s]/g, '/').replace(/[^\d/]/g, '');
  if (text.length < previous.length) return text;

  text = text
    .replace(/^(\d)\//, '0$1/')
    .replace(/^(\d{2})\/(\d)\//, (_, d, m) => `${d}/0${m}/`);
  if (/^\d{0,2}(\/\d{0,2}(\/\d{0,4})?)?$/.test(text)) return text;

  const digits = text.replace(/\D/g, '').slice(0, 8);
  return [digits.slice(0, 2), digits.slice(2, 4), digits.slice(4)].filter(Boolean).join('/');
};

// -> { iso, error }: both empty while the date is still being typed
export const parseTyped = (text, now = new Date()) => {
  const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(text);
  if (!m) return { iso: '', error: '' };
  const [day, month, year] = m.slice(1).map(Number);
  if (year < MIN_YEAR || month < 1 || month > 12 || day < 1 || day > daysInMonth(year, month)) {
    return { iso: '', error: 'That date does not look right. Use day / month / year, e.g. 15/03/1985.' };
  }
  const iso = toIso(year, month, day);
  if (iso > latestBirthDate(now)) {
    return { iso: '', error: `You need to be ${MIN_AGE} or older to register.` };
  }
  return { iso, error: '' };
};

export const ageFrom = (iso, now = new Date()) => {
  const [year, month, day] = iso.split('-').map(Number);
  const beforeBirthday =
    now.getMonth() + 1 < month || (now.getMonth() + 1 === month && now.getDate() < day);
  return now.getFullYear() - year - (beforeBirthday ? 1 : 0);
};
