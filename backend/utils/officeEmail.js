const Department = require('../models/Department');
const Office = require('../models/Office');

// "OFFICE OF THE PROVINCIAL ACCOUNTANTS" and "Office of the Provincial Accountant"
// normalize to the same key so offices and departments can be matched by name.
function normalizeName(value) {
  return String(value || '')
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => (w.length > 3 && w.endsWith('s') ? w.slice(0, -1) : w))
    .join(' ');
}

function findDepartment(departments, name) {
  const key = normalizeName(name);
  if (!key) return null;
  const exact = departments.find((d) => normalizeName(d.name) === key);
  if (exact) return exact;
  // e.g. office "BIDS AND AWARDS COMMITTEE" -> "OFFICE OF THE PROVINCIAL GOVERNOR - BIDS AND AWARDS COMMITTEE"
  if (key.split(' ').length >= 3) {
    return departments.find((d) => normalizeName(d.name).endsWith(` ${key}`)) || null;
  }
  return null;
}

/**
 * Resolve the email shown on an end user's / procurement user's account.
 * Priority: the department's email (set in Offices > Department List),
 * then the office's email, then whatever the user saved on their own profile.
 */
async function resolveOfficeEmail(officeName, ownEmail = '') {
  const name = String(officeName || '').trim();
  const own = String(ownEmail || '').trim();
  if (!name) return { email: own, source: own ? 'user' : 'none' };

  const [departments, offices] = await Promise.all([
    Department.find({ status: { $ne: 'archived' } }).select('name email').lean(),
    Office.find({}).select('name description email').lean(),
  ]);

  const key = normalizeName(name);
  const office = offices.find((o) => normalizeName(o.name) === key);

  const department =
    findDepartment(departments, name) || (office ? findDepartment(departments, office.description) : null);

  if (department?.email) return { email: department.email, source: 'department' };
  if (office?.email) return { email: office.email, source: 'office' };
  return { email: own, source: own ? 'user' : 'none' };
}

module.exports = { resolveOfficeEmail, normalizeName };
