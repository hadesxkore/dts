/**
 * Admin-only report endpoints.
 *
 * GET /api/reports/admin/offices?kind=end-user|procurement
 *   Office names that can be selected in the report:
 *     end-user    = departments, End User offices and any office that filed a document
 *     procurement = offices (Offices page) and Procurement User offices
 *
 * GET /api/reports/admin/office-summary          (End User report)
 *   Per-office summary of documents FILED on the selected date(s).
 *
 * GET /api/reports/admin/procurement-summary     (Procurement report)
 *   Per procurement office: actions it took (received, transferred, approved,
 *   returned, completed, discontinued) on the selected date(s), and the
 *   documents they were on. Same query as office-summary.
 *   Query:
 *     mode    = single | range | multiple
 *     date / from,to / dates   (see officeReport.resolveDays)
 *     tz      = client Date#getTimezoneOffset() in minutes
 *     offices = comma-separated office names (empty = all offices)
 */
const Document = require('../models/Document');
const Office = require('../models/Office');
const Department = require('../models/Department');
const EndUser = require('../models/EndUser');
const ProcurementUser = require('../models/ProcurementUser');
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
    const kind = String(req.query.kind || 'end-user').toLowerCase() === 'procurement' ? 'procurement' : 'end-user';
    const map = new Map();
    const add = (rawName, description, type, archived) => {
      const name = String(rawName || '').trim();
      if (name && !map.has(name.toUpperCase())) map.set(name.toUpperCase(), { name, description: String(description || ''), type, archived: Boolean(archived) });
    };
    if (kind === 'procurement') {
      const [offices, userOffices] = await Promise.all([
        Office.find({}).select('name description status').lean(),
        ProcurementUser.distinct('office'),
      ]);
      for (const o of offices) add(o.name, o.description, 'procurement', o.status === 'archived');
      for (const n of userOffices) add(n, '', 'procurement', false);
    } else {
      const [departments, userOffices, docOffices] = await Promise.all([
        Department.find({}).select('name description status').lean(),
        EndUser.distinct('office'),
        Document.distinct('office'),
      ]);
      for (const d of departments) add(d.name, d.description, 'end-user', d.status === 'archived');
      for (const n of userOffices) add(n, '', 'end-user', false);
      for (const n of docOffices) add(n, '', 'end-user', false);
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

/** Kind of action a log entry records for the Procurement report (null = not counted). */
function procurementAction(label) {
  const l = String(label || '').trim().toLowerCase();
  if (l.startsWith('received')) return 'received';
  if (l.startsWith('approved')) return 'approved';
  if (l.startsWith('returned') || l.includes('transferred to end user')) return 'returned';
  if (l.startsWith('transferred')) return 'transferred';
  if (l.startsWith('completed')) return 'completed';
  if (l.startsWith('discontinued')) return 'discontinued';
  return null;
}

const ACTIONS = ['received', 'transferred', 'approved', 'returned', 'completed', 'discontinued'];

async function adminProcurementSummaryHandler(req, res) {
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

    // No selection = every procurement office.
    let officeNames = selected;
    if (!officeNames.length) {
      const [offices, userOffices] = await Promise.all([Office.find({}).select('name').lean(), ProcurementUser.distinct('office')]);
      officeNames = Array.from(new Set([...offices.map((o) => String(o.name || '').trim()), ...userOffices.map((n) => String(n || '').trim())].filter(Boolean)));
    }

    const emptyCounts = () => Object.fromEntries(ACTIONS.map((a) => [a, 0]));
    const groups = new Map();
    for (const name of officeNames) {
      const key = name.toUpperCase();
      if (!groups.has(key)) groups.set(key, { office: name, documentsHandled: 0, totalActions: 0, totalAmount: 0, counts: emptyCounts(), documents: [] });
    }

    const lower = dayStartUtc(days[0], tz);
    const upper = dayStartUtc(days[days.length - 1], tz) + DAY_MS - 1;
    const docs = officeNames.length
      ? await Document.find({
        logs: {
          $elemMatch: {
            createdAt: { $gte: new Date(lower), $lte: new Date(upper) },
            byOffice: { $in: officeNames.map((o) => new RegExp(`^${escapeRegex(o)}$`, 'i')) },
          },
        },
      })
        .select('trackingNo prNo obrNo purpose fund amount status office createdAt logs')
        .sort({ createdAt: 1 })
        .lean()
      : [];

    const totals = { documentsHandled: 0, totalActions: 0, totalAmount: 0, counts: emptyCounts() };

    for (const doc of docs) {
      const amount = parseAmount(doc.amount);
      const perOffice = new Map();
      for (const l of Array.isArray(doc.logs) ? doc.logs : []) {
        const g = groups.get(String(l?.byOffice || '').trim().toUpperCase());
        if (!g) continue;
        const type = procurementAction(l?.label);
        if (!type) continue;
        const day = toLocalDay(l?.createdAt, tz);
        if (!daySet.has(day)) continue;
        if (!perOffice.has(g)) perOffice.set(g, []);
        perOffice.get(g).push({ type, label: String(l.label || ''), byUser: String(l.byUser || ''), at: l.createdAt, date: day });
      }
      if (!perOffice.size) continue;
      totals.documentsHandled += 1;
      totals.totalAmount += amount;
      for (const [g, actions] of perOffice) {
        g.documentsHandled += 1;
        g.totalAmount += amount;
        for (const a of actions) {
          g.counts[a.type] += 1;
          g.totalActions += 1;
          totals.counts[a.type] += 1;
          totals.totalActions += 1;
        }
        g.documents.push({
          id: String(doc._id),
          trackingNo: doc.trackingNo || '',
          prNo: doc.prNo || '',
          obrNo: doc.obrNo || '',
          purpose: doc.purpose || '',
          fund: doc.fund || '',
          amount,
          status: doc.status || '',
          bucket: adminBucket(doc),
          currentLocation: currentLocation(doc),
          requestingOffice: doc.office || '',
          lastActionDate: actions[actions.length - 1].date,
          actions,
        });
      }
    }

    const offices = Array.from(groups.values())
      .map((g) => ({ ...g, totalAmount: Math.round(g.totalAmount * 100) / 100 }))
      .sort((a, b) => a.office.localeCompare(b.office));
    totals.totalAmount = Math.round(totals.totalAmount * 100) / 100;

    res.json({ mode, days, selectedOffices: selected, offices, totals, generatedAt: new Date().toISOString() });
  } catch (err) {
    console.error('Admin procurement summary error:', err);
    res.status(500).json({ message: 'Server error' });
  }
}

module.exports = { adminOfficeListHandler, adminOfficeSummaryHandler, adminProcurementSummaryHandler, adminBucket };
