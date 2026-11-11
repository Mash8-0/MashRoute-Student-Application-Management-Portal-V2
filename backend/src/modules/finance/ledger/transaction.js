// Database-only financial work may be retried after PostgreSQL serialization
// conflicts. Acquire the tenant lock before source rows to keep lock order stable.
async function financialTransaction(db, tenantId, action) {
  for (let attempt = 0; attempt < 4; attempt++) {
    try {
      return await db.$transaction(async tx => {
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`finance:${tenantId}`}))`;
        return action(tx);
      }, { isolationLevel: 'Serializable', timeout: 20000 });
    } catch (error) {
      if (error.code !== 'P2034' || attempt === 3) throw error;
    }
  }
}
module.exports = financialTransaction;
