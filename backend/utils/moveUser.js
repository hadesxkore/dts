const EndUser = require('../models/EndUser');
const ProcurementUser = require('../models/ProcurementUser');

const MODELS = { enduser: EndUser, procurement: ProcurementUser };

function escapeRegex(s) {
  return String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Move an end user / procurement user to another office and, optionally, to the
 * other user list. Switching lists copies the account (same _id, password hash,
 * status and details) into the target collection and removes the original, so
 * the person keeps signing in with the same username and password.
 *
 * Returns { status, body } for the route to send.
 */
async function moveUser(fromKind, id, { to, office } = {}) {
  const Source = MODELS[fromKind];
  const toKind = to === undefined || to === null || to === '' ? fromKind : String(to);
  const Target = MODELS[toKind];
  const targetOffice = String(office || '').trim();

  if (!Source || !Target) return { status: 400, body: { message: 'Invalid target list.' } };
  if (!targetOffice) return { status: 400, body: { message: 'Please select an office.' } };

  const user = await Source.findById(id);
  if (!user) return { status: 404, body: { message: 'User not found' } };

  // Same list: just change the office.
  if (Source === Target) {
    user.office = targetOffice;
    user.updatedAt = Date.now();
    await user.save();
    return { status: 200, body: { message: 'User moved successfully', user: { id: user._id, office: user.office, list: toKind } } };
  }

  const taken = await Target.findOne({ username: { $regex: `^${escapeRegex(user.username)}$`, $options: 'i' } }).select('_id');
  if (taken) {
    return { status: 400, body: { message: `Username "${user.username}" already exists in the target list.` } };
  }

  // Raw copy keeps the already-hashed password (no pre-save re-hash).
  const raw = user.toObject({ depopulate: true, transform: false, virtuals: false });
  delete raw.__v;
  raw.office = targetOffice;
  raw.updatedAt = new Date();

  await Target.collection.insertOne(raw);
  try {
    await Source.deleteOne({ _id: user._id });
  } catch (err) {
    await Target.collection.deleteOne({ _id: raw._id }).catch(() => {});
    throw err;
  }

  return { status: 200, body: { message: 'User moved successfully', user: { id: raw._id, office: raw.office, list: toKind } } };
}

module.exports = { moveUser };
