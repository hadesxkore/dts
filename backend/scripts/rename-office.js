/**
 * Repair users and documents left under an office's old name after it was
 * renamed (before renames carried them over automatically).
 *
 *   node scripts/rename-office.js
 *       Lists office names still used by users/documents that match no
 *       current office or department (the ones left behind).
 *
 *   node scripts/rename-office.js "OLD NAME" "NEW NAME"
 *       Shows what would change (nothing is written).
 *
 *   node scripts/rename-office.js "OLD NAME" "NEW NAME" --apply
 *       Moves them to NEW NAME.
 *
 * Uses MONGODB_URI from backend/.env (same as the server).
 */
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });
const mongoose = require('mongoose');
const Office = require('../models/Office');
const Department = require('../models/Department');
const EndUser = require('../models/EndUser');
const ProcurementUser = require('../models/ProcurementUser');
const Document = require('../models/Document');
const { renameOfficeReferences } = require('../utils/officeName');

const key = (s) => String(s || '').trim().replace(/\s+/g, ' ').toLowerCase();

async function listOrphans() {
  const [offices, departments] = await Promise.all([Office.find({}, 'name').lean(), Department.find({}, 'name').lean()]);
  const known = new Set([...offices, ...departments].map((o) => key(o.name)));
  console.log('Current offices / departments:');
  for (const o of [...offices, ...departments]) console.log(`  - ${o.name}`);

  const sources = [
    ['end users', EndUser, 'office'],
    ['procurement users', ProcurementUser, 'office'],
    ['documents (office)', Document, 'office'],
    ['documents (department)', Document, 'department'],
  ];
  const orphans = new Map();
  for (const [label, model, field] of sources) {
    const rows = await model.aggregate([{ $group: { _id: `$${field}`, n: { $sum: 1 } } }]);
    for (const { _id, n } of rows) {
      if (!key(_id) || known.has(key(_id))) continue;
      // Spelling variants ("PGSO", "pgso ") are one name: the rename matches them all.
      if (!orphans.has(key(_id))) orphans.set(key(_id), { name: String(_id).trim(), parts: [] });
      orphans.get(key(_id)).parts.push(`${n} ${label}`);
    }
  }
  if (orphans.size === 0) {
    console.log('\nNo users or documents are under an unknown office name.');
    return;
  }
  console.log('\nNames used by data that match no current office/department:');
  for (const { name, parts } of orphans.values()) console.log(`  "${name}"  ->  ${parts.join(', ')}`);
  console.log('\nTo move one:  node scripts/rename-office.js "OLD NAME" "NEW NAME" --apply');
}

(async () => {
  const args = process.argv.slice(2);
  const apply = args.includes('--apply');
  const [oldName, newName] = args.filter((a) => a !== '--apply');

  await mongoose.connect(process.env.MONGODB_URI || 'mongodb://localhost:27017/dts_db');
  try {
    if (!oldName) return await listOrphans();
    if (!newName) throw new Error('Give both the OLD and the NEW office name.');

    const results = await renameOfficeReferences(oldName, newName, { dryRun: !apply });
    console.log(`${apply ? 'Moved' : 'Would move'} "${oldName}" -> "${newName}":`);
    for (const r of results) console.log(`  ${r.label}: ${apply ? `${r.modified} updated` : `${r.matched} found`}`);
    if (!apply) console.log('\nNothing changed. Add --apply to do it.');
  } finally {
    await mongoose.disconnect();
  }
})().catch((err) => {
  console.error(err.message || err);
  process.exit(1);
});
