require('dotenv').config();
const fs=require('node:fs'),C=require('../src/modules/finance/ledger/core'),A=require('../src/modules/finance/ledger/adapters');
const args=process.argv.slice(2),arg=name=>{const index=args.indexOf(name);return index>=0&&!args[index+1]?.startsWith('--')?args[index+1]:undefined;};
async function reconcile({tenantId,actorId,apply=false,after='',limit=100,reviewed=[]}){
 if(!Number.isInteger(limit)||limit<1||limit>1000)throw new Error('Batch limit must be 1–1000');
 if(!tenantId)throw new Error('--tenant-id is required; no global financial backfill');
 const actor=actorId?await C.prisma.user.findFirst({where:{id:actorId,isActive:true,deletedAt:null}}):null;
 if(apply)C.scope(actor,tenantId);
 const reviewedMap=new Map(reviewed.map(r=>[`${r.sourceType}:${r.sourceId}`,r]));const result=[];
 for(const [type,model]of [['EMGS_TRANSACTION','emgsPaymentTransaction'],['SECTION_TRANSACTION','paymentSectionTransaction'],['RevenueEntry','revenueEntry'],['FinanceMovement','financeMovement'],['AgentCommission','agentCommission'],['StaffIncentive','staffIncentive'],['Invoice','invoice']].sort(([a],[b])=>a<b?-1:1)){
  const rows=await C.prisma[model].findMany({where:{tenantId},orderBy:{id:'asc'}});
  for(const row of rows){const cursor=`${type}:${row.id}`;if(after&&cursor<=after)continue;if(result.length>=limit)break;const existing=await C.prisma.financeLegacyMapping.findUnique({where:{tenantId_sourceType_sourceId:{tenantId,sourceType:type,sourceId:row.id}}});if(['POSTED','THIRD_PARTY','LINKED'].includes(existing?.status)){
    if(existing.sourceHash!==A.sourceHash(row)){const explanation='Source changed since reconciliation. Review its journal and source audit; no automatic reposting.';if(apply)await C.prisma.financeLegacyMapping.update({where:{id:existing.id},data:{status:'EXCEPTION',explanation}});result.push({cursor,status:'EXCEPTION',action:'SOURCE_CHANGED',explanation});}
    else result.push({cursor,status:existing.status,action:'UNCHANGED'});continue;
   }
   if(existing?.explanation?.startsWith('Source changed since reconciliation')){result.push({cursor,status:'EXCEPTION',action:'REVIEW_REQUIRED',explanation:existing.explanation});continue;}
   let status='EXCEPTION',explanation='Requires operator evidence, account and opening-balance reconciliation.';
   if(['EMGS_TRANSACTION','SECTION_TRANSACTION'].includes(type)){if(row.status==='VERIFIED'&&row.paymentDate&&row.destinationAccountId){status=row.destinationType==='TENANT_ACCOUNT'?'READY':'THIRD_PARTY';explanation='Verified allocation source with recorded payment date and destination.';}else{status='EXCEPTION';explanation='Not a verified payment or source metadata is incomplete; do not invent cash.';}}
   if(type==='RevenueEntry'&&row.status==='PENDING'){status='FORECAST';explanation='Pending revenue is not earned income.';}
   if(type==='RevenueEntry'&&reviewedMap.has(cursor)&&!['CANCELLED','REFUNDED','PENDING'].includes(row.status)){status='READY';explanation='Explicitly reviewed legacy recognition.';}
   if(type==='Invoice'&&(row.paymentSectionId||row.emgsFeeItemId)){status='LINKED';explanation=`Canonical obligation ${row.paymentSectionId?'PaymentFeeSection':'EmgsFeeItem'}:${row.paymentSectionId||row.emgsFeeItemId}; legacy Payment ${row.paymentId||'none'} is not an additional charge.`;}
   if(apply)await C.prisma.$transaction(async tx=>{await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`finance:${tenantId}`}))`;if(['EMGS_TRANSACTION','SECTION_TRANSACTION'].includes(type)&&['READY','THIRD_PARTY'].includes(status)){const credit=type==='SECTION_TRANSACTION'?await tx.studentPaymentCredit.findUnique({where:{transactionId:row.id}}):null;await A.collect(tx,row,type,actor.id,String(credit?.amount||'0'));}else if(type==='RevenueEntry'&&status==='READY'){const review=reviewedMap.get(cursor);if(!review.recognitionDate||!review.reason)throw new Error('Reviewed recognition needs date and reason');await A.revenue(tx,{...row,revenueDate:C.date(review.recognitionDate)},actor.id);}else await A.mapping(tx,row,type,status,explanation);},{isolationLevel:'Serializable'});
   result.push({cursor,status,action:apply?'RECONCILED':'DRY_RUN',explanation});
  }
 }
 return{tenantId,apply,rows:result,nextCursor:result.at(-1)?.cursor||null};
}
if(require.main===module)reconcile({tenantId:arg('--tenant-id'),actorId:arg('--operator-id'),apply:args.includes('--apply'),after:args.includes('--after')?arg('--after'):'',limit:args.includes('--limit')?Number(arg('--limit')):100,reviewed:args.includes('--reviewed-plan')?JSON.parse(fs.readFileSync(arg('--reviewed-plan'),'utf8')):[]}).then(result=>console.log(JSON.stringify(result,null,2))).catch(()=>{console.error('Financial reconciliation failed; no secret values are printed. Check tenant, operator, reviewed plan and database readiness.');process.exitCode=1;}).finally(()=>C.prisma.$disconnect());
module.exports={reconcile};
