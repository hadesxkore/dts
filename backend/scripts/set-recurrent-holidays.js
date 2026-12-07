/**
 * Replace the Recurrent list in Settings → Special Dates with the default holidays.
 * One-time (non-recurrent) dates are left as they are.
 *
 * The list is in utils/defaultHolidays.js (the server also adds it once on
 * its first start). Use this to put it back after changes in Settings.
 *
 *   node scripts/set-recurrent-holidays.js           Shows what would change.
 *   node scripts/set-recurrent-holidays.js --apply   Saves it.
 *
 * Uses MONGODB_URI from backend/.env (same as the server).
 */
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });
const mongoose = require('mongoose');
const SystemSettings = require('../models/SystemSettings');
const { defaultRecurrentDates } = require('../utils/defaultHolidays');

const apply = process.argv.includes('--apply');

(async () => {
  const uri = process.env.MONGODB_URI || 'mongodb://localhost:27017/dts_db';
  await mongoose.connect(uri);

  const settings = await SystemSettings.findOne({ key: 'global' }).lean();
  const current = settings?.specialDates ?? [];
  const kept = current.filter((d) => d.section === 'non-recurrent');
  const removed = current.filter((d) => d.section !== 'non-recurrent');

  const recurrent = defaultRecurrentDates();

  console.log(`Recurrent dates now: ${removed.length} (will be replaced)`);
  for (const d of removed) console.log(`  - ${d.date}  ${d.description}`);
  console.log(`\nNew recurrent dates: ${recurrent.length}`);
  for (const d of recurrent) console.log(`  + ${d.date.slice(5)}  ${d.description}${d.from ? `  ${d.from}-${d.to}` : '  (no work)'}`);
  console.log(`\nOne-time dates kept: ${kept.length}`);

  if (!apply) {
    console.log('\nNothing written. Run again with --apply to save.');
  } else {
    await SystemSettings.findOneAndUpdate(
      { key: 'global' },
      { $set: { specialDates: [...recurrent, ...kept], recurrentHolidaysSeeded: true } },
      { upsert: true, new: true, setDefaultsOnInsert: true },
    );
    console.log('\nSaved. The server picks it up within a few seconds.');
  }

  await mongoose.disconnect();
})().catch((err) => {
  console.error(err);
  process.exit(1);
});
