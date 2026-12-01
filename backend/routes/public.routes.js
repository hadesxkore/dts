/**
 * Public (no login) endpoints.
 *
 * GET /api/public/track/:trackingNo
 *   Used by the QR code printed on PR / OBR forms. Returns a limited,
 *   read-only view of a document's routing history: no amounts, suppliers,
 *   user names or other internal details.
 */
const express = require('express');
const Document = require('../models/Document');

const router = express.Router();

/* ---------- tiny in-memory rate limiter (per IP) ---------- */
const WINDOW_MS = 5 * 60 * 1000;
const MAX_REQUESTS = 60;
const hits = new Map();

function rateLimit(req, res, next) {
  const now = Date.now();
  // Behind the hosting proxy, the right-most X-Forwarded-For entry is the client IP the proxy saw.
  const xff = String(req.headers['x-forwarded-for'] || '').split(',').map((s) => s.trim()).filter(Boolean);
  const key = xff.length ? xff[xff.length - 1] : req.ip || 'unknown';
  const entry = hits.get(key);
  if (!entry || now - entry.start > WINDOW_MS) {
    hits.set(key, { start: now, count: 1 });
  } else {
    entry.count += 1;
    if (entry.count > MAX_REQUESTS) {
      res.set('Retry-After', String(Math.ceil((entry.start + WINDOW_MS - now) / 1000)));
      return res.status(429).json({ message: 'Too many requests. Please try again in a few minutes.' });
    }
  }
  if (hits.size > 5000) {
    for (const [k, v] of hits) if (now - v.start > WINDOW_MS) hits.delete(k);
  }
  next();
}

/* ---------- helpers ---------- */
const TRACKING_RE = /^[A-Za-z0-9-]{6,40}$/;

function actionOf(label) {
  // Ignore a leading short office prefix such as "GSO: APPROVED: ...".
  const l = String(label || '').trim().toLowerCase().replace(/^[a-z0-9_ -]{1,15}:\s*(?=(submitted|received|approved|returned|transferred|completed|discontinued|cancel))/, '');
  if (l.startsWith('submitted')) return 'submitted';
  if (l.startsWith('received')) return 'received';
  if (l.startsWith('approved')) return 'approved';
  if (l.startsWith('returned') || l.includes('transferred to end user')) return 'returned';
  if (l.startsWith('transferred')) return 'transferred';
  if (l.startsWith('completed')) return 'completed';
  if (l.startsWith('discontinued') || l.startsWith('cancel')) return 'discontinued';
  return 'update';
}

/** Strip "OFFICE:" / "APPROVED:" style prefixes so only the remark remains. */
function remarksOf(label) {
  const original = String(label || '').trim();
  const receivedFor = original.match(/^received\s+for\s+(.+)$/i);
  if (receivedFor) return receivedFor[1].trim();
  const paren = original.match(/\(([^)]+)\)\s*$/);
  let text = original;
  let prev = '';
  while (prev !== text) {
    prev = text;
    text = text.replace(/^(?:[A-Za-z0-9_ -]{1,15}:|approved:|returned:|submitted:|remarks?:)\s*/i, '').trim();
  }
  if (paren && paren[1]) return paren[1].trim();
  if (!text || text.toLowerCase() === original.toLowerCase()) return '';
  // A bare action word ("Approved", "Returned") carries no extra remark.
  if (/^(approved|returned|submitted|received|completed|transferred)$/i.test(text)) return '';
  return text;
}

function statusLabel(statusRaw) {
  const s = String(statusRaw || '').trim().toLowerCase();
  const map = {
    'pending': 'Pre-validation',
    'pending-gso': 'Pre-validation (GSO)',
    'pending-bac': 'Pre-validation (BAC)',
    'ready-transfer': 'Ready for Transfer',
    'for-revision': 'For Revision',
    'returned': 'Returned',
    'ongoing': 'Ongoing',
    'in-budget': 'Ongoing (Budget)',
    'in-pto': 'Ongoing (PTO)',
    'approved': 'Completed',
    'completed': 'Completed',
    'discontinued': 'Discontinued',
  };
  return map[s] || (s ? s.replace(/-/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()) : 'Unknown');
}

function currentLocation(doc) {
  const s = String(doc?.status || '').trim().toLowerCase();
  if (s === 'in-budget') return 'BUDGET';
  if (s === 'in-pto') return 'PTO';
  if (s === 'pending-bac') return 'BAC';
  if (s === 'pending-gso' || s === 'pending') return 'GSO';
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

/* ---------- route ---------- */
router.get('/track/:trackingNo', rateLimit, async (req, res) => {
  try {
    const trackingNo = String(req.params.trackingNo || '').trim();
    if (!TRACKING_RE.test(trackingNo)) {
      return res.status(400).json({ message: 'Invalid tracking number.' });
    }

    const doc = await Document.findOne({ trackingNo })
      .select('trackingNo purpose office department status createdAt updatedAt logs prEnabled obrEnabled')
      .lean();

    if (!doc) return res.status(404).json({ message: 'No document was found for this tracking number.' });

    const timeline = (Array.isArray(doc.logs) ? doc.logs : [])
      .filter((l) => String(l?.label || '').trim())
      .map((l) => ({
        action: actionOf(l.label),
        label: String(l.label || '').trim(),
        remarks: remarksOf(l.label),
        office: String(l.byOffice || '').trim(),
        at: l.createdAt || null,
      }))
      .sort((a, b) => new Date(a.at || 0) - new Date(b.at || 0));

    res.set('Cache-Control', 'no-store');
    res.json({
      trackingNo: doc.trackingNo,
      purpose: doc.purpose || '',
      requestingOffice: doc.office || doc.department || '',
      documents: [doc.prEnabled !== false ? 'PR' : null, doc.obrEnabled !== false ? 'OBR' : null].filter(Boolean),
      status: String(doc.status || ''),
      statusLabel: statusLabel(doc.status),
      currentLocation: currentLocation(doc),
      dateFiled: doc.createdAt || null,
      lastUpdated: timeline.length ? timeline[timeline.length - 1].at : doc.updatedAt || doc.createdAt || null,
      timeline,
      retrievedAt: new Date().toISOString(),
    });
  } catch (err) {
    console.error('Public track error:', err);
    res.status(500).json({ message: 'Server error' });
  }
});

module.exports = router;
