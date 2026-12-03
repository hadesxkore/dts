const EndUser = require('../models/EndUser');
const ProcurementUser = require('../models/ProcurementUser');

function escapeRegex(s) {
  return String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Mongo filter for a user's `office` field that matches `name` regardless of
 * letter case and stray leading/trailing spaces, so users are found the same
 * way they are counted.
 */
function officeNameQuery(name) {
  const trimmed = String(name || '').trim();
  if (!trimmed) return null;
  return { $regex: `^\\s*${escapeRegex(trimmed)}\\s*$`, $options: 'i' };
}

/**
 * Users store their office by name, so renaming an office/department must
 * carry its end users and procurement users along; otherwise they drop out of
 * every office folder.
 */
async function renameUsersOffice(oldName, newName) {
  const from = String(oldName || '').trim();
  const to = String(newName || '').trim();
  if (!from || !to || from === to) return;
  const query = officeNameQuery(from);
  const update = { $set: { office: to, updatedAt: Date.now() } };
  await Promise.all([
    EndUser.updateMany({ office: query }, update),
    ProcurementUser.updateMany({ office: query }, update),
  ]);
}

module.exports = { escapeRegex, officeNameQuery, renameUsersOffice };
