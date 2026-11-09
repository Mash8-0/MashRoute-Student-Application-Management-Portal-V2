// Synthetic artifact generator: no database, recipients or provider calls.
const fs=require('node:fs'),path=require('node:path');
const {generateInvoicePdf}=require('../src/services/invoicePdf');
async function main(){
 const output=path.resolve(process.argv[2]||'/tmp/mashroute-finance-pdf');fs.mkdirSync(output,{recursive:true});
 const items=Array.from({length:45},(_,index)=>({description:`APP-${String(index+1).padStart(3,'0')} · শিক্ষার্থী আবেদন · International Diploma in Hospitality and Tourism Management — extensive programme description to verify wrapping`,quantity:1,unitPrice:'100.00',discountAmount:index===0?'10.00':'0.00',amount:index===0?'90.00':'100.00'}));
 const generated=await generateInvoicePdf({invoice:{id:'synthetic',invoiceNo:'CLAIM-SYNTHETIC-2026-000001',invoiceType:'COMMISSION_CLAIM',status:'ISSUED',currency:'MYR',issueDate:'2026-11-03T00:00:00Z',dueDate:'2026-12-03T00:00:00Z',billToSnapshot:{name:'Synthetic University বাংলা',address:'Synthetic long address for layout validation'},programmeName:'Long international programme name বাংলা',items,subtotal:'4490.00',grandTotal:'4490.00',notes:'Synthetic acceptance document. No payment requested. Discount is included in net line amounts.'},tenant:{name:'Synthetic MashRoute বাংলা',address:'Synthetic test address',email:'test@example.invalid'}});
 const target=path.join(output,'unicode-multipage.pdf');fs.copyFileSync(generated,target);fs.unlinkSync(generated);console.log(JSON.stringify({path:target,expectedTotal:'4490.00',status:'ISSUED',lines:45,includesBangla:true}));
}
main().catch(()=>{console.error('Synthetic PDF generation failed');process.exitCode=1;});
