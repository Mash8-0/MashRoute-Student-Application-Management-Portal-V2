const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
// Regenerate via `node scripts/audit-api-contracts.js` before running the audit suite.
// This exhaustively checks entry authentication, not every endpoint's business contract.
test('every inventoried mounted API method rejects unauthenticated access or invalid public input', {skip:process.env.MASHROUTE_INTEGRATION !== '1',timeout:60000}, async t => {
  assert.match(process.env.DATABASE_URL, /127\.0\.0\.1:55439\/mashroute_test/);
  process.env.OUTBOUND_MESSAGING_ENABLED='false';process.env.NOTIFICATION_WORKER_ENABLED='false';
  const inventoryPath = path.resolve(__dirname,'../../docs/qa/review-2026-11-11/api-inventory.json');
  assert.ok(fs.existsSync(inventoryPath),'Generate current API inventory before integration testing');
  const routes=JSON.parse(fs.readFileSync(inventoryPath)).routes.filter(row=>row.path.startsWith('/api/'));
  const express=require('express'),app=express();
  app.use(express.json({verify:(req,_res,bytes)=>{req.rawBody=bytes;}}));
  app.use('/api/v1',require('../src/routes'));
  app.use('/api/admin',require('../src/modules/admin/admin.routes'));
  app.use('/api/webhooks/whatsapp',require('../src/routes/whatsapp-webhook.routes'));
  app.use(require('../src/middleware/error.middleware'));
  const server=app.listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));
  t.after(async()=>{server.closeAllConnections();await new Promise(r=>server.close(r));await require('../src/config/database').$disconnect();});
  const base=`http://127.0.0.1:${server.address().port}`;
  const publicInput = /\/auth\/(login|refresh|forgot-password|reset-password)$|\/register(?:-company)?$|\/integrations\/resend\/webhook$|\/offer-letter\/(view|file)\//;
  for(const row of routes){
    const url=row.path.replace(/:[A-Za-z]+/g,'synthetic-missing-record');
    for(const invalidToken of [false,true]){
      const response=await fetch(base+url,{method:row.method,headers:{'Content-Type':'application/json',...(invalidToken?{Authorization:'Bearer invalid-synthetic-token'}:{})},...(['GET','HEAD'].includes(row.method)?{}:{body:'{}'})});
      if(publicInput.test(url)) assert.ok([400,401,403,404,410,422,503].includes(response.status),`${row.method} ${row.path}: invalid public input returned ${response.status}`);
      else assert.ok([401,403].includes(response.status),`${row.method} ${row.path}: authentication returned ${response.status}`);
      await response.arrayBuffer();
    }
  }
  t.diagnostic(`${routes.length} mounted method/path pairs; ${routes.length*2} unauthorized/invalid-input requests; real providers disabled`);
});
