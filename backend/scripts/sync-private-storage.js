#!/usr/bin/env node
require('dotenv').config();
const prisma = require('../src/config/database');
async function main() {
  if (!process.argv.includes('--apply')) {
    const rows = await prisma.storageAsset.groupBy({ by: ['provider', 'syncStatus'], _count: true });
    process.stdout.write(JSON.stringify({ dryRun: true, counts: rows }) + '\n'); return;
  }
  const result = await require('../src/modules/storage/storage.service').syncPending();
  process.stdout.write(JSON.stringify(result) + '\n');
}
main().catch(() => { process.stderr.write('Storage sync failed; inspect redacted diagnostics.\n'); process.exitCode = 1; }).finally(() => prisma.$disconnect());
