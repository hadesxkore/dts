const EndUser = require('../models/EndUser');
const ProcurementUser = require('../models/ProcurementUser');
const Document = require('../models/Document');

function escapeRegex(s) {
  return String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Mongo filter for a field holding an office name that matches `name`
 * regardless of letter case and stray leading/trailing spaces.
 */
function officeNameQuery(name) {
  const trimmed = String(name || '').trim();
  if (!trimmed) return null;
  return { $regex: `^\\s*${escapeRegex(trimmed)}\\s*$`, $options: 'i' };
}

/**
 * Everything that refers to an office by its name. Renaming an office or
 * department must update all of these, or its users and documents stop being
 * found under it (they look deleted even though they are still stored).
 */
function renameTargets(from, to) {
  const q = officeNameQuery(from);
  const regex = new RegExp(q.$regex, q.$options);
  const now = Date.now();
  return [
    { label: 'end users', model: EndUser, filter: { office: q }, update: { $set: { office: to, updatedAt: now } } },
    { label: 'procurement users', model: ProcurementUser, filter: { office: q }, update: { $set: { office: to, updatedAt: now } } },
    { label: 'documents (office)', model: Document, filter: { office: q }, update: { $set: { office: to } } },
    { label: 'documents (department)', model: Document, filter: { department: q }, update: { $set: { department: to } } },
    {
      label: 'document history entries',
      model: Document,
      filter: { 'logs.byOffice': q },
      update: { $set: { 'logs.$[l].byOffice': to } },
      options: { arrayFilters: [{ 'l.byOffice': regex }] },
    },
    {
      label: 'sub-document history entries',
      model: Document,
      filter: { 'subDocuments.logs.byOffice': q },
      update: { $set: { 'subDocuments.$[].logs.$[l].byOffice': to } },
      options: { arrayFilters: [{ 'l.byOffice': regex }] },
    },
  ];
}

/**
 * Renames an office/department everywhere it is referenced by name.
 * With { dryRun: true } nothing changes; it only counts what would.
 * Returns [{ label, matched, modified }].
 */
async function renameOfficeReferences(oldName, newName, { dryRun = false } = {}) {
  const from = String(oldName || '').trim();
  const to = String(newName || '').trim();
  if (!from || !to || from === to) return [];
  const results = [];
  for (const t of renameTargets(from, to)) {
    if (dryRun) {
      results.push({ label: t.label, matched: await t.model.countDocuments(t.filter), modified: 0 });
    } else {
      const r = await t.model.updateMany(t.filter, t.update, t.options || {});
      results.push({ label: t.label, matched: r.matchedCount, modified: r.modifiedCount });
    }
  }
  return results;
}

module.exports = { escapeRegex, officeNameQuery, renameOfficeReferences };
