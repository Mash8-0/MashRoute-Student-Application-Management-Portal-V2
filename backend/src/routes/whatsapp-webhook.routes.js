const express = require('express');
const crypto = require('crypto');
const prisma = require('../config/database');
const router = express.Router();
function validSignature(raw, signature, secret) {
  if (!secret || !Buffer.isBuffer(raw) || !/^sha256=[a-f0-9]{64}$/.test(signature || '')) return false;
  const digest = crypto.createHmac('sha256', secret).update(raw).digest();
  return crypto.timingSafeEqual(digest, Buffer.from(signature.slice(7), 'hex'));
}
function deliveryStatus(current, incoming) {
  const map = { sent:'SENT',delivered:'DELIVERED',read:'READ',failed:'FAILED' };
  const next = map[incoming]; const rank={QUEUED:0,SENDING:0,ACCEPTED:1,FAILED:1,SENT:2,DELIVERED:3,READ:4};
  if (!next || (rank[current] || 0) > rank[next]) return current;
  return next;
}
router.get('/', (req,res) => {
  const expected=process.env.WHATSAPP_VERIFY_TOKEN;
  const token=req.query['hub.verify_token'];const challenge=req.query['hub.challenge'];
  if(expected && token===expected && req.query['hub.mode']==='subscribe' && typeof challenge==='string') return res.status(200).type('text/plain').send(challenge);
  return res.sendStatus(403);
});
router.post('/', async (req,res,next) => {
  if (!validSignature(req.rawBody,req.get('x-hub-signature-256'),process.env.WHATSAPP_APP_SECRET)) return res.sendStatus(403);
  try {
    const id=crypto.createHash('sha256').update(req.rawBody).digest('hex');
    await prisma.$transaction(async tx => {
      if(await tx.webhookReceipt.findUnique({where:{id}})) return;
      await tx.webhookReceipt.create({data:{id,provider:'WHATSAPP'}});
      for(const entry of req.body.entry||[]) for(const change of entry.changes||[]) {
        if (String(change.value?.metadata?.phone_number_id)!==String(process.env.WHATSAPP_PHONE_NUMBER_ID)) continue;
        for(const status of change.value?.statuses||[]) {
          const delivery=await tx.notificationDelivery.findUnique({where:{providerId:status.id}});
          if(!delivery || delivery.channel!=='WHATSAPP')continue;
          await tx.notificationDelivery.update({where:{id:delivery.id},data:{status:deliveryStatus(delivery.status,status.status)}});
        }
      }
      // Incoming messages are not attached to students by phone-number matching.
    },{isolationLevel:'Serializable'});
    return res.sendStatus(200);
  } catch(err) { if(err.code==='P2002')return res.sendStatus(200); next(err); }
});
module.exports=router;
module.exports.validSignature=validSignature;
module.exports.deliveryStatus=deliveryStatus;
