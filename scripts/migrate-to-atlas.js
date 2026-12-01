/**
 * Copy every collection from the local MongoDB database to Atlas.
 *
 *   node scripts/migrate-to-atlas.js            -> copy (skips collections that already have data in Atlas)
 *   node scripts/migrate-to-atlas.js --overwrite -> replace Atlas collections with the local copy
 *
 * Source: LOCAL_MONGODB_URI (default mongodb://localhost:27017/dts_db)
 * Target: MONGODB_URI (from .env)
 */
require('dotenv').config();
const { MongoClient } = require('mongodb');

const SOURCE_URI = process.env.LOCAL_MONGODB_URI || 'mongodb://localhost:27017/dts_db';
const TARGET_URI = process.env.MONGODB_URI;
const OVERWRITE = process.argv.includes('--overwrite');
const BATCH = 500;

async function main() {
  if (!TARGET_URI || TARGET_URI.includes('localhost')) {
    throw new Error('MONGODB_URI in .env must point to Atlas, not localhost.');
  }

  const source = new MongoClient(SOURCE_URI);
  const target = new MongoClient(TARGET_URI);
  await source.connect();
  await target.connect();

  const srcDb = source.db();
  const dstDb = target.db();
  console.log(`Source: ${srcDb.databaseName} (local)`);
  console.log(`Target: ${dstDb.databaseName} (Atlas)\n`);

  const collections = (await srcDb.listCollections({}, { nameOnly: true }).toArray())
    .map((c) => c.name)
    .filter((n) => !n.startsWith('system.'));

  for (const name of collections) {
    const src = srcDb.collection(name);
    const dst = dstDb.collection(name);
    const existing = await dst.countDocuments();

    if (existing > 0 && !OVERWRITE) {
      console.log(`- ${name}: skipped (Atlas already has ${existing} docs; use --overwrite)`);
      continue;
    }
    if (existing > 0) await dst.deleteMany({});

    let copied = 0;
    let batch = [];
    for await (const doc of src.find()) {
      batch.push(doc);
      if (batch.length >= BATCH) {
        await dst.insertMany(batch, { ordered: false });
        copied += batch.length;
        batch = [];
      }
    }
    if (batch.length) {
      await dst.insertMany(batch, { ordered: false });
      copied += batch.length;
    }
    if (copied === 0) await dstDb.createCollection(name).catch(() => {});

    // Recreate indexes (unique emails, etc.)
    const indexes = (await src.indexes()).filter((i) => i.name !== '_id_');
    for (const { key, v, ns, ...opts } of indexes) {
      await dst.createIndex(key, opts).catch((e) => console.warn(`  index ${opts.name} on ${name}: ${e.message}`));
    }

    console.log(`- ${name}: ${copied} docs, ${indexes.length} indexes`);
  }

  await source.close();
  await target.close();
  console.log('\nDone.');
}

main().catch((err) => {
  console.error('Migration failed:', err.message);
  process.exit(1);
});
