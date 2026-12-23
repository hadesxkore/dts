const User = require('../models/User');
const EndUser = require('../models/EndUser');
const ProcurementUser = require('../models/ProcurementUser');
const { escapeRegex } = require('./officeName');

const LISTS = [
  { model: User, label: 'Admin' },
  { model: EndUser, label: 'End Users' },
  { model: ProcurementUser, label: 'Procurement Users' },
];

/** Mongo filter for a username, ignoring letter case and outer spaces. */
function usernameQuery(username) {
  return { $regex: `^${escapeRegex(String(username || '').trim())}$`, $options: 'i' };
}

/**
 * The list ("End Users", ...) that already has this username, or null. Everyone
 * signs in on the same page, so a username must be unique across all the lists.
 * exceptId: the account being edited.
 */
async function usernameTakenIn(username, exceptId) {
  const filter = { username: usernameQuery(username) };
  if (exceptId) filter._id = { $ne: exceptId };
  const found = await Promise.all(LISTS.map(({ model }) => model.findOne(filter).select('_id')));
  const i = found.findIndex(Boolean);
  return i === -1 ? null : LISTS[i].label;
}

module.exports = { usernameQuery, usernameTakenIn };
