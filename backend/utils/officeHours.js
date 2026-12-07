// Office-hours access rule for non-admin accounts (end users and procurement).
//
// Settings → Default Schedule / Special Dates set when these accounts may use
// the system: before the day's "from" time they cannot log in, and at the "to"
// time they are logged out. Admin accounts (User collection) are never limited.
//
// Uses the server's clock in Philippine time (Asia/Manila), never the browser's,
// so a wrong PC clock cannot keep someone signed in.
const SystemSettings = require('../models/SystemSettings');
const { DEFAULT_WORK_SCHEDULE, timeToMinutes } = require('./workingTime');

// Roles stored in the admin (User) collection: exempt from office hours.
const EXEMPT_ROLES = ['superadmin', 'admin', 'user'];

const CACHE_MS = 15000;
let cache = null; // { at, settings }

async function loadSettings() {
  if (cache && Date.now() - cache.at < CACHE_MS) return cache.settings;
  const s = await SystemSettings.findOne({ key: 'global' }).lean();
  const settings = {
    schedule: { ...DEFAULT_WORK_SCHEDULE, ...(s?.defaultSchedule || {}) },
    specialDates: Array.isArray(s?.specialDates) ? s.specialDates : [],
  };
  cache = { at: Date.now(), settings };
  return settings;
}

/** Call after the schedule or special dates are saved so the change applies at once. */
function clearOfficeHoursCache() {
  cache = null;
}

function manilaNow() {
  const parts = {};
  for (const p of new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Manila',
    weekday: 'long', year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false,
  }).formatToParts(new Date())) {
    if (p.type !== 'literal') parts[p.type] = p.value;
  }
  const hour = parseInt(parts.hour, 10) % 24;
  return {
    dayKey: String(parts.weekday || '').toLowerCase(),
    secondsInDay: hour * 3600 + parseInt(parts.minute, 10) * 60 + parseInt(parts.second, 10),
    todayFull: `${parts.year}-${parts.month}-${parts.day}`,
    todayMmDd: `${parts.month}-${parts.day}`,
  };
}

/** "18:00" → "6:00 PM" */
function label(hhmm) {
  const mins = timeToMinutes(hhmm);
  if (mins === null) return String(hhmm || '');
  const h = Math.floor(mins / 60) % 24;
  const m = String(mins % 60).padStart(2, '0');
  return `${h % 12 || 12}:${m} ${h < 12 ? 'AM' : 'PM'}`;
}

/**
 * Whether a non-admin account may use the system right now.
 * Returns { allowed, message, msUntilEnd } — msUntilEnd is the time left until
 * today's closing time (null when not allowed or no closing time).
 */
function evaluateOfficeHours(settings) {
  const { dayKey, secondsInDay, todayFull, todayMmDd } = manilaNow();

  const special = settings.specialDates.find((sd) => {
    const date = String(sd?.date || '');
    if (sd?.section === 'non-recurrent') return date === todayFull;
    return (date.length === 10 ? date.slice(5) : date) === todayMmDd;
  });

  let from;
  let to;
  let what;
  if (special) {
    if (!special.from || !special.to) {
      return {
        allowed: false,
        msUntilEnd: null,
        message: `The system is closed today (${special.description || 'holiday'}). It is a non-working day.`,
      };
    }
    from = special.from;
    to = special.to;
    what = `Today is a special day (${special.description || 'special schedule'}). `;
  } else {
    const day = settings.schedule[dayKey];
    if (!day?.enabled) {
      return { allowed: false, msUntilEnd: null, message: 'The system is closed today. It is not a working day.' };
    }
    from = day.from;
    to = day.to;
    what = '';
  }

  const fromMin = timeToMinutes(from);
  const toMin = timeToMinutes(to);
  // An unreadable window should not lock everyone out.
  if (fromMin === null || toMin === null || toMin <= fromMin) return { allowed: true, msUntilEnd: null, message: '' };

  const window = `${label(from)} to ${label(to)}`;
  if (secondsInDay < fromMin * 60) {
    return { allowed: false, msUntilEnd: null, message: `${what}The system opens at ${label(from)}. Office hours: ${window}.` };
  }
  if (secondsInDay >= toMin * 60) {
    return { allowed: false, msUntilEnd: null, message: `${what}Office hours are over (${window}). Please log in again on the next working day.` };
  }
  return { allowed: true, msUntilEnd: (toMin * 60 - secondsInDay) * 1000, message: '' };
}

function isExemptRole(role) {
  return EXEMPT_ROLES.includes(String(role || '').trim().toLowerCase());
}

/**
 * Office-hours status for a role. Fails open (allowed) if the settings cannot be
 * read, so a database hiccup never locks everyone out.
 */
async function officeHoursStatus(role) {
  if (isExemptRole(role)) return { exempt: true, allowed: true, msUntilEnd: null, message: '' };
  try {
    return { exempt: false, ...evaluateOfficeHours(await loadSettings()) };
  } catch (err) {
    console.error('Office hours check error (allowing):', err);
    return { exempt: false, allowed: true, msUntilEnd: null, message: '' };
  }
}

module.exports = { officeHoursStatus, clearOfficeHoursCache, isExemptRole };
