// Philippine holidays put in Settings → Special Dates → Recurrent the first time
// the server starts (once only: after that the admin manages them in Settings).
const SystemSettings = require('../models/SystemSettings');

// Recurrent dates only use month and day; the year is just what the date
// picker in Settings expects.
const YEAR = '2027';

// [MM-DD, description, working hours or none for a no-work day].
// Chinese New Year, Maundy Thursday, Good Friday, Black Saturday and National
// Heroes Day fall on a different date every year: update them each year.
const DEFAULT_HOLIDAYS = [
  ['01-01', "New Year's Day (Regular Holiday)"],
  ['02-06', 'Chinese New Year (Additional Special Non-Working Day)'],
  ['02-25', 'EDSA People Power Revolution Anniversary (Special Working Day)', ['08:00', '17:00']],
  ['03-25', 'Maundy Thursday (Regular Holiday)'],
  ['03-26', 'Good Friday (Regular Holiday)'],
  ['03-27', 'Black Saturday (Additional Special Non-Working Day)'],
  ['04-09', 'Araw ng Kagitingan (Regular Holiday)'],
  ['05-01', 'Labor Day (Regular Holiday)'],
  ['06-12', 'Independence Day (Regular Holiday)'],
  ['08-21', 'Ninoy Aquino Day (Special Non-Working Day)'],
  ['08-30', 'National Heroes Day (Regular Holiday)'],
  ['11-01', "All Saints' Day (Special Non-Working Day)"],
  ['11-02', "All Souls' Day (Additional Special Non-Working Day)"],
  ['11-30', 'Bonifacio Day (Regular Holiday)'],
  ['12-08', 'Feast of the Immaculate Conception of Mary (Special Non-Working Day)'],
  ['12-24', 'Christmas Eve (Additional Special Non-Working Day)'],
  ['12-25', 'Christmas Day (Regular Holiday)'],
  ['12-30', 'Rizal Day (Regular Holiday)'],
  ['12-31', 'Last Day of the Year (Additional Special Non-Working Day)'],
];

/** The default holidays as Special Date entries (section "recurrent"). */
function defaultRecurrentDates() {
  const stamp = Date.now();
  return DEFAULT_HOLIDAYS.map(([mmdd, description, hours], i) => ({
    id: `${stamp}-${i}`,
    date: `${YEAR}-${mmdd}`,
    from: hours ? hours[0] : null,
    to: hours ? hours[1] : null,
    description,
    section: 'recurrent',
  }));
}

/**
 * Replace the Recurrent list with the default holidays, once: the settings are
 * marked so later restarts leave the admin's changes alone. One-time dates are kept.
 */
async function seedRecurrentHolidays() {
  const settings = await SystemSettings.findOne({ key: 'global' }).lean();
  if (settings?.recurrentHolidaysSeeded) return false;
  const oneTime = (settings?.specialDates ?? []).filter((d) => d.section === 'non-recurrent');
  await SystemSettings.findOneAndUpdate(
    { key: 'global', recurrentHolidaysSeeded: { $ne: true } },
    { $set: { specialDates: [...defaultRecurrentDates(), ...oneTime], recurrentHolidaysSeeded: true } },
    { upsert: true, setDefaultsOnInsert: true },
  ).catch((err) => {
    // Another server instance seeded it first (duplicate key on upsert): fine.
    if (err?.code !== 11000) throw err;
  });
  return true;
}

module.exports = { DEFAULT_HOLIDAYS, defaultRecurrentDates, seedRecurrentHolidays };
