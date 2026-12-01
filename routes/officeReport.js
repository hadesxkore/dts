/**
 * GET /api/reports/office-activity
 *
 * Office-scoped report for End Users and Procurement Users.
 * The office is always taken from the logged-in account (never from the
 * query string), so users can only report on their own office. Admins may
 * pass ?office=<name> or omit it for all offices.
 *
 * Query parameters:
 *   mode   = single | range | multiple
 *   date   = YYYY-MM-DD                      (mode=single)
 *   from   = YYYY-MM-DD, to = YYYY-MM-DD     (mode=range, max 366 days)
 *   dates  = YYYY-MM-DD,YYYY-MM-DD,...       (mode=multiple, max 31 dates)
 *   tz     = client timezone offset in minutes (Date#getTimezoneOffset), so
 *            "a day" matches the user's local calendar day
 *   scope  = requests  (documents requested by the office, by date created)
 *          | processed (documents the office acted on, by action date)
 */
const Document = require('../models/Document');
const EndUser = require('../models/EndUser');
const ProcurementUser = require('../models/ProcurementUser');

const ADMIN_ROLES = new Set(['superadmin', 'admin', 'user']);
const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;
const MAX_RANGE_DAYS = 366;
const MAX_MULTIPLE_DATES = 31;
const DAY_MS = 24 * 3600000;

const escapeRegex = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const parseAmount = (raw) => {
  const n = Number.parseFloat(String(raw || '').replace(/[^0-9.-]/g, ''));
  return Number.isFinite(n) ? n : 0;
};

const isValidDay = (s) => {
  if (!DAY_RE.test(String(s || ''))) return false;
  const d = new Date(`${s}T00:00:00Z`);
  return Number.isFinite(d.getTime()) && d.toISOString().slice(0, 10) === s;
};

/** UTC instant of local midnight for a YYYY-MM-DD day, given the client tz offset. */
const dayStartUtc = (day, tzOffsetMin) => new Date(`${day}T00:00:00Z`).getTime() + tzOffsetMin * 60000;

/** Local YYYY-MM-DD for an instant, given the client tz offset. */
const toLocalDay = (value, tzOffsetMin) => {
  const t = new Date(value).getTime();
  if (!Number.isFinite(t)) return '';
  return new Date(t - tzOffsetMin * 60000).toISOString().slice(0, 10);
};

function resolveDays(query) {
  const mode = String(query.mode || 'range').toLowerCase();

  if (mode === 'single') {
    const day = String(query.date || '').trim();
    if (!isValidDay(day)) return { error: 'Please provide a valid date.' };
    return { mode, days: [day] };
  }

  if (mode === 'multiple') {
    const list = String(query.dates || '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const unique = Array.from(new Set(list)).sort();
    if (unique.length === 0) return { error: 'Please select at least one date.' };
    if (unique.length > MAX_MULTIPLE_DATES) return { error: `You can select up to ${MAX_MULTIPLE_DATES} dates.` };
    if (unique.some((d) => !isValidDay(d))) return { error: 'One or more selected dates are invalid.' };
    return { mode, days: unique };
  }

  // range (default)
  const from = String(query.from || '').trim();
  const to = String(query.to || '').trim();
  if (!isValidDay(from) || !isValidDay(to)) return { error: 'Please provide a valid start and end date.' };
  if (from > to) return { error: 'The start date must be on or before the end date.' };
  const span = Math.round((new Date(`${to}T00:00:00Z`) - new Date(`${from}T00:00:00Z`)) / DAY_MS) + 1;
  if (span > MAX_RANGE_DAYS) return { error: `The date range cannot exceed ${MAX_RANGE_DAYS} days.` };
  const days = [];
  for (let i = 0; i < span; i++) {
    days.push(new Date(new Date(`${from}T00:00:00Z`).getTime() + i * DAY_MS).toISOString().slice(0, 10));
  }
  return { mode: 'range', days };
}

const PREVALIDATION_STATUSES = new Set([
  'pending', 'pending-gso', 'pending-bac', 'ready-transfer', 'for-validation', 'pre-validation', 'for-revision',
]);

const hasTransferredLog = (doc) =>
  (Array.isArray(doc?.logs) ? doc.logs : []).some((l) => String(l?.label || '').toLowerCase().includes('transferred to'));

/** Same buckets as the End User "Office Requests" tabs. */
function statusBucket(doc) {
  const s = String(doc?.status || '').toLowerCase();
  if (PREVALIDATION_STATUSES.has(s)) return hasTransferredLog(doc) ? 'ongoing' : 'pre-validation';
  if (s === 'returned') return 'returned';
  if (s === 'ongoing' || s === 'in-budget' || s === 'in-pto' || s === 'in-progress') return 'ongoing';
  if (s === 'approved' || s === 'completed') return 'completed';
  if (s === 'discontinued' || s === 'cancelled' || s === 'canceled') return 'discontinued';
  return 'ongoing';
}

function inferCurrentLocation(doc) {
  const s = String(doc?.status || '').trim().toLowerCase();
  if (s === 'in-budget') return 'BUDGET';
  if (s === 'in-pto') return 'PTO';
  if (s === 'pending-bac' || s.includes('bac')) return 'BAC';
  if (s === 'pending-gso' || s.includes('gso')) return 'GSO';
  if (s === 'ready-transfer') return 'PROCUREMENT';
  if (s === 'returned' || s === 'for-revision') return 'END USER';
  if (s === 'completed' || s === 'approved') return 'COMPLETED';
  if (s === 'discontinued') return 'DISCONTINUED';
  const logs = Array.isArray(doc?.logs) ? doc.logs : [];
  for (let i = logs.length - 1; i >= 0; i--) {
    const label = String(logs[i]?.label || '').trim().toLowerCase();
    if (label.startsWith('transferred to')) {
      const m = label.slice('transferred to'.length).trim().match(/^([^(:]+)/);
      if (m) return m[1].trim().toUpperCase();
    }
  }
  return String(doc?.office || '').toUpperCase();
}

function actionType(label) {
  const l = String(label || '').trim().toLowerCase();
  if (l.startsWith('received')) return 'received';
  if (l.startsWith('approved')) return 'approved';
  if (l.startsWith('returned') || l.includes('transferred to end user')) return 'returned';
  if (l.startsWith('transferred')) return 'transferred';
  if (l.startsWith('completed')) return 'completed';
  return null;
}

async function resolveOffice(user, requestedOffice) {
  const role = String(user?.role || '').toLowerCase();
  if (ADMIN_ROLES.has(role)) {
    const o = String(requestedOffice || '').trim();
    return { office: o && o !== 'All' ? o : null, isAdmin: true, isProcurement: false };
  }
  if (role === 'procurement') {
    const pu = await ProcurementUser.findById(user.userId).select('office').lean();
    return { office: String(pu?.office || '').trim(), isAdmin: false, isProcurement: true };
  }
  const eu = await EndUser.findById(user.userId).select('office').lean();
  return { office: String(eu?.office || '').trim(), isAdmin: false, isProcurement: false };
}

async function officeActivityHandler(req, res) {
  try {
    const resolved = resolveDays(req.query);
    if (resolved.error) return res.status(400).json({ message: resolved.error });
    const { mode, days } = resolved;
    const daySet = new Set(days);

    const tzRaw = Number.parseInt(String(req.query.tz ?? '0'), 10);
    const tz = Number.isFinite(tzRaw) && Math.abs(tzRaw) <= 14 * 60 ? tzRaw : 0;

    const { office, isAdmin, isProcurement } = await resolveOffice(req.user, req.query.office);
    if (!isAdmin && !office) {
      return res.status(403).json({ message: 'Your account is not assigned to an office.' });
    }

    const scope = String(req.query.scope || 'requests').toLowerCase() === 'processed' && (isProcurement || isAdmin)
      ? 'processed'
      : 'requests';

    const lower = dayStartUtc(days[0], tz);
    const upper = dayStartUtc(days[days.length - 1], tz) + DAY_MS - 1;
    const officeRegex = office ? { $regex: `^${escapeRegex(office)}$`, $options: 'i' } : null;

    const query = scope === 'requests'
      ? { createdAt: { $gte: new Date(lower), $lte: new Date(upper) }, ...(officeRegex ? { office: officeRegex } : {}) }
      : {
        logs: {
          $elemMatch: {
            createdAt: { $gte: new Date(lower), $lte: new Date(upper) },
            ...(officeRegex ? { byOffice: officeRegex } : {}),
          },
        },
      };

    const docs = await Document.find(query)
      .select('trackingNo prNo obrNo purpose fund amount status office createdBy createdAt logs')
      .sort({ createdAt: -1 })
      .lean();

    const officeUpper = office ? office.toUpperCase() : null;
    const daily = new Map(days.map((d) => [d, { date: d, count: 0, amount: 0 }]));
    const summary = {
      total: 0,
      totalAmount: 0,
      byStatus: { 'pre-validation': 0, ongoing: 0, returned: 0, completed: 0, discontinued: 0 },
      byAction: { received: 0, approved: 0, returned: 0, transferred: 0, completed: 0 },
    };
    const documents = [];

    for (const doc of docs) {
      const amount = parseAmount(doc.amount);
      const bucket = statusBucket(doc);
      const base = {
        id: String(doc._id),
        trackingNo: doc.trackingNo || '',
        prNo: doc.prNo || '',
        obrNo: doc.obrNo || '',
        purpose: doc.purpose || '',
        fund: doc.fund || '',
        amount,
        status: doc.status || '',
        statusBucket: bucket,
        currentLocation: inferCurrentLocation(doc),
        requestingOffice: doc.office || '',
        createdBy: doc.createdBy || '',
        createdAt: doc.createdAt,
      };

      if (scope === 'requests') {
        const day = toLocalDay(doc.createdAt, tz);
        if (!daySet.has(day)) continue;
        summary.total += 1;
        summary.totalAmount += amount;
        summary.byStatus[bucket] = (summary.byStatus[bucket] || 0) + 1;
        const d = daily.get(day);
        d.count += 1;
        d.amount += amount;
        documents.push({ ...base, date: day });
        continue;
      }

      // processed: actions taken by this office on the selected days
      const actions = (Array.isArray(doc.logs) ? doc.logs : [])
        .filter((l) => {
          if (officeUpper && String(l?.byOffice || '').trim().toUpperCase() !== officeUpper) return false;
          return daySet.has(toLocalDay(l?.createdAt, tz)) && actionType(l?.label);
        })
        .map((l) => ({
          type: actionType(l.label),
          label: String(l.label || ''),
          byUser: String(l.byUser || ''),
          at: l.createdAt,
          date: toLocalDay(l.createdAt, tz),
        }));
      if (actions.length === 0) continue;

      summary.total += 1;
      summary.totalAmount += amount;
      summary.byStatus[bucket] = (summary.byStatus[bucket] || 0) + 1;
      for (const a of actions) {
        summary.byAction[a.type] = (summary.byAction[a.type] || 0) + 1;
        const d = daily.get(a.date);
        if (d) d.count += 1;
      }
      const firstDay = actions.map((a) => a.date).sort()[0];
      const d = daily.get(firstDay);
      if (d) d.amount += amount;
      documents.push({ ...base, date: actions.map((a) => a.date).sort().slice(-1)[0], actions });
    }

    summary.totalAmount = Math.round(summary.totalAmount * 100) / 100;

    res.json({
      office: office || 'All Offices',
      scope,
      mode,
      days,
      summary,
      daily: Array.from(daily.values()).map((d) => ({ ...d, amount: Math.round(d.amount * 100) / 100 })),
      documents,
      generatedAt: new Date().toISOString(),
    });
  } catch (err) {
    console.error('Office activity report error:', err);
    res.status(500).json({ message: 'Server error' });
  }
}

module.exports = { officeActivityHandler, resolveDays, statusBucket };
