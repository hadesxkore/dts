/**
 * Admin-only report endpoints.
 *
 * GET /api/reports/admin/offices
 *   Office names that can be selected in the report (all configured offices
 *   plus any requesting office found on documents).
 *
 * GET /api/reports/admin/office-summary
 *   Per-office summary of documents FILED on the selected date(s).
 *   Query:
 *     mode    = single | range | multiple
 *     date / from,to / dates   (see officeReport.resolveDays)
 *     tz      = client Date#getTimezoneOffset() in minutes
 *     offices = comma-separated office names (empty = all offices)
 */
const Document = require('../models/Document');
const Office = require('../models/Office');
const { resolveDays, statusBucket } = require('./officeReport');

const ADMIN_ROLES = new Set(['superadmin', 'admin', 'user']);
const DAY_MS = 24 * 3600000;
const MAX_OFFICES = 200;

const escapeRegex = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const parseAmount = (raw) => {
  const n = Number.parseFloat(String(raw || '').replace(/[^0-9.-]/g, ''));
  return Number.isFinite(n) ? n : 0;
};
const dayStartUtc = (day, tz) => new Date(`${day}T00:00:00Z`).getTime() + tz * 60000;
const toLocalDay = (value, tz) => {
  const t = new Date(value).getTime();
  return Number.isFinite(t) ? new Date(t - tz * 60000).toISOString().slice(0, 10) : '';
};

/** Admin report buckets: Ongoing (incl. pre-validation), Returned, Completed, Cancelled. */
function adminBucket(doc) {
  const b = statusBucket(doc);
  if (b === 'pre-validation' || b === 'ongoing') return 'ongoing';
  if (b === 'discontinued') return 'cancelled';
  return b; // returned | completed
}

function currentLocation(doc) {
  const s = String(doc?.status || '').trim().toLowerCase();
  if (s === 'in-budget') return 'BUDGET';
  if (s === 'in-pto') return 'PTO';
  if (s === 'pending-bac') return 'BAC';
  if (s === 'pending-gso' || s === 'pending') return 'GSO';
  if (s === 'ready-transfer') return 'PROCUREMENT';
  if (s === 'returned' || s === 'for-revision') return 'END USER';
  if (s === 'completed' || s === 'approved') return 'COMPLETED';
  if (s === 'discontinued') return 'CANCELLED';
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

function requireAdmin(req, res) {
  if (!ADMIN_ROLES.has(String(req.user?.role || '').toLowerCase())) {
    res.status(403).json({ message: 'Only administrators can access this report.' });
    return false;
  }
  return true;
}

async function adminOfficeListHandler(req, res) {
  try {
    if (!requireAdmin(req, res)) return;
    const [offices, docOffices] = await Promise.all([
      Office.find({}).select('name description type status').lean(),
      Document.distinct('office'),
    ]);
    const map = new Map();
    for (const o of offices) {
      const name = String(o.name || '').trim();
      if (!name) continue;
      map.set(name.toUpperCase(), { name, description: String(o.description || ''), type: o.type || '', archived: o.status === 'archived' });
    }
    for (const n of docOffices) {
      const name = String(n || '').trim();
      if (name && !map.has(name.toUpperCase())) map.set(name.toUpperCase(), { name, description: '', type: 'requesting', archived: false });
    }
    const list = Array.from(map.values()).sort((a, b) => a.name.localeCompare(b.name));
    res.json({ offices: list });
  } catch (err) {
    console.error('Admin office list error:', err);
    res.status(500).json({ message: 'Server error' });
  }
}

async function adminOfficeSummaryHandler(req, res) {
  try {
    if (!requireAdmin(req, res)) return;

    const resolved = resolveDays(req.query);
    if (resolved.error) return res.status(400).json({ message: resolved.error });
    const { mode, days } = resolved;
    const daySet = new Set(days);

    const tzRaw = Number.parseInt(String(req.query.tz ?? '0'), 10);
    const tz = Number.isFinite(tzRaw) && Math.abs(tzRaw) <= 14 * 60 ? tzRaw : 0;

    const selected = Array.from(
      new Set(
        String(req.query.offices || '')
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean)
      )
    );
    if (selected.length > MAX_OFFICES) return res.status(400).json({ message: `You can select up to ${MAX_OFFICES} offices.` });

    const lower = dayStartUtc(days[0], tz);
    const upper = dayStartUtc(days[days.length - 1], tz) + DAY_MS - 1;
    const query = { createdAt: { $gte: new Date(lower), $lte: new Date(upper) } };
    if (selected.length) {
      query.office = { $in: selected.map((o) => new RegExp(`^${escapeRegex(o)}$`, 'i')) };
    }

    const docs = await Document.find(query)
      .select('trackingNo prNo obrNo purpose fund amount status office createdBy createdAt logs')
      .sort({ createdAt: 1 })
      .lean();

    const emptyCounts = () => ({ ongoing: 0, returned: 0, completed: 0, cancelled: 0 });
    const groups = new Map();
    const ensure = (name) => {
      const key = String(name || 'Unspecified').trim().toUpperCase() || 'UNSPECIFIED';
      if (!groups.has(key)) {
        groups.set(key, { office: String(name || 'Unspecified').trim() || 'Unspecified', total: 0, totalAmount: 0, counts: emptyCounts(), documents: [] });
      }
      return groups.get(key);
    };
    // Selected offices always appear, even with no documents.
    for (const o of selected) ensure(o);

    const now = Date.now();
    const totals = { total: 0, totalAmount: 0, counts: emptyCounts() };

    for (const doc of docs) {
      const day = toLocalDay(doc.createdAt, tz);
      if (!daySet.has(day)) continue;
      const bucket = adminBucket(doc);
      const amount = parseAmount(doc.amount);
      const g = ensure(doc.office);
      g.total += 1;
      g.totalAmount += amount;
      g.counts[bucket] += 1;
      totals.total += 1;
      totals.totalAmount += amount;
      totals.counts[bucket] += 1;
      const created = new Date(doc.createdAt).getTime();
      g.documents.push({
        id: String(doc._id),
        trackingNo: doc.trackingNo || '',
        prNo: doc.prNo || '',
        obrNo: doc.obrNo || '',
        purpose: doc.purpose || '',
        fund: doc.fund || '',
        amount,
        status: doc.status || '',
        bucket,
        currentLocation: currentLocation(doc),
        createdBy: doc.createdBy || '',
        dateFiled: day,
        createdAt: doc.createdAt,
        ageDays: Number.isFinite(created) ? Math.max(0, Math.floor((now - created) / DAY_MS)) : 0,
      });
    }

    const offices = Array.from(groups.values())
      .map((g) => ({ ...g, totalAmount: Math.round(g.totalAmount * 100) / 100 }))
      .sort((a, b) => a.office.localeCompare(b.office));
    totals.totalAmount = Math.round(totals.totalAmount * 100) / 100;

    res.json({ mode, days, selectedOffices: selected, offices, totals, generatedAt: new Date().toISOString() });
  } catch (err) {
    console.error('Admin office summary error:', err);
    res.status(500).json({ message: 'Server error' });
  }
}

module.exports = { adminOfficeListHandler, adminOfficeSummaryHandler, adminBucket };
