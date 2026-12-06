// Working-time clock for Turn-Around Time (TAT) and office deadlines.
//
// A task's allowed duration only counts time inside the official working hours
// (Settings → Default Schedule) and skips holidays / uses the special hours set
// in Settings → Special Dates. "1 day" means one working day (the average length
// of the enabled weekdays).
//
// All times are Philippine time (Asia/Manila, UTC+8, no daylight saving).
// Mirrors frontend/src/lib/workingTime.ts: keep the two in step.
const SystemSettings = require('../models/SystemSettings');

const MANILA_OFFSET_MS = 8 * 3600000;
const DAY_MS = 24 * 3600000;
const FALLBACK_WORKDAY_MS = 8 * 3600000;
const MAX_DAYS = 3660;

const WEEKDAY_BY_INDEX = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];

const DEFAULT_WORK_SCHEDULE = {
  monday:    { enabled: true,  from: '08:00', to: '17:00' },
  tuesday:   { enabled: true,  from: '08:00', to: '17:00' },
  wednesday: { enabled: true,  from: '08:00', to: '17:00' },
  thursday:  { enabled: true,  from: '08:00', to: '17:00' },
  friday:    { enabled: true,  from: '08:00', to: '17:00' },
  saturday:  { enabled: false, from: '',      to: ''      },
  sunday:    { enabled: false, from: '',      to: ''      },
};

function timeToMinutes(raw) {
  const str = String(raw ?? '').trim().toUpperCase();
  if (!str) return null;
  const m = str.match(/^(\d{1,2})(?::(\d{2}))?\s*(AM|PM)?$/);
  if (!m) return null;
  let hours = parseInt(m[1], 10);
  const minutes = m[2] ? parseInt(m[2], 10) : 0;
  if (m[3] === 'PM' && hours < 12) hours += 12;
  if (m[3] === 'AM' && hours === 12) hours = 0;
  if (hours > 24 || minutes > 59) return null;
  return hours * 60 + minutes;
}

function windowMinutes(from, to) {
  const a = timeToMinutes(from);
  const b = timeToMinutes(to);
  if (a === null || b === null || b <= a) return null;
  return [a, b];
}

function dayWindow(dayStartUtc, settings) {
  const d = new Date(dayStartUtc + MANILA_OFFSET_MS);
  const yyyy = d.getUTCFullYear();
  const mm = String(d.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(d.getUTCDate()).padStart(2, '0');
  const full = `${yyyy}-${mm}-${dd}`;
  const mmdd = `${mm}-${dd}`;

  const special = (settings.specialDates || []).find((sd) => {
    const date = String(sd?.date || '');
    if (sd?.section === 'non-recurrent') return date === full;
    return (date.length === 10 ? date.slice(5) : date) === mmdd;
  });
  if (special) return windowMinutes(special.from, special.to); // no hours = holiday

  const day = settings.schedule?.[WEEKDAY_BY_INDEX[d.getUTCDay()]];
  if (!day?.enabled) return null;
  return windowMinutes(day.from, day.to);
}

/** Working milliseconds between two instants (stops once the total reaches cap). */
function workingMsBetween(startMs, endMs, settings, cap = Infinity) {
  if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || endMs <= startMs) return 0;
  let dayStart = Math.floor((startMs + MANILA_OFFSET_MS) / DAY_MS) * DAY_MS - MANILA_OFFSET_MS;
  let total = 0;
  for (let i = 0; dayStart < endMs && i < MAX_DAYS; i++, dayStart += DAY_MS) {
    const w = dayWindow(dayStart, settings);
    if (w) {
      const from = Math.max(dayStart + w[0] * 60000, startMs);
      const to = Math.min(dayStart + w[1] * 60000, endMs);
      if (to > from) total += to - from;
      if (total >= cap) return total;
    }
  }
  return total;
}

/** Length of one working day: the average of the enabled weekdays (8 hours if none). */
function workdayMs(settings) {
  const lengths = Object.values(settings.schedule || {})
    .filter((d) => d?.enabled)
    .map((d) => windowMinutes(d.from, d.to))
    .filter(Boolean)
    .map(([a, b]) => (b - a) * 60000);
  if (lengths.length === 0) return FALLBACK_WORKDAY_MS;
  return lengths.reduce((s, x) => s + x, 0) / lengths.length;
}

/** A task duration such as "2 days" or "4 hours", as working milliseconds (0 if unreadable). */
function durationToWorkingMs(durationStr, settings) {
  const s = String(durationStr || '').toLowerCase().trim();
  const match = s.match(/^(\d+(?:\.\d+)?)\s*(day|days|hour|hours|hr|hrs|min|mins|minute|minutes|sec|secs|second|seconds)$/);
  if (!match) return 0;
  const value = parseFloat(match[1]);
  const unit = match[2];
  if (unit.startsWith('day')) return value * workdayMs(settings);
  if (unit.startsWith('hour') || unit === 'hr' || unit === 'hrs') return value * 3600000;
  if (unit.startsWith('min')) return value * 60000;
  if (unit.startsWith('sec')) return value * 1000;
  return 0;
}

/** "1d 3h overdue" / "2h overdue" (days are working days). */
function overdueLabel(overdueWorkingMs, settings) {
  const dayMs = workdayMs(settings);
  const days = Math.floor(overdueWorkingMs / dayMs);
  const hours = Math.floor((overdueWorkingMs - days * dayMs) / 3600000);
  return { overdueDays: days, overdueHours: hours, overdueLabel: days > 0 ? `${days}d ${hours}h overdue` : `${hours}h overdue` };
}

/** The saved schedule and special dates (defaults when nothing is saved). */
async function loadWorkSettings() {
  try {
    const s = await SystemSettings.findOne({ key: 'global' }).lean();
    return {
      schedule: { ...DEFAULT_WORK_SCHEDULE, ...(s?.defaultSchedule || {}) },
      specialDates: Array.isArray(s?.specialDates) ? s.specialDates : [],
    };
  } catch (err) {
    console.error('loadWorkSettings error:', err);
    return { schedule: DEFAULT_WORK_SCHEDULE, specialDates: [] };
  }
}

module.exports = {
  DEFAULT_WORK_SCHEDULE,
  timeToMinutes,
  workingMsBetween,
  workdayMs,
  durationToWorkingMs,
  overdueLabel,
  loadWorkSettings,
};
