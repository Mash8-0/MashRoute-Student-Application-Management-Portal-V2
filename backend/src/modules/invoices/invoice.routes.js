const express = require('express');
const router = express.Router();
const paymentService = require('./invoice.service');
const ApiResponse = require('../../utils/apiResponse');
const asyncHandler = require('../../utils/asyncHandler');
const { authenticate, authorize } = require('../../middleware/auth.middleware');
const { tenantContext } = require('../../middleware/tenant.middleware');

router.use(authenticate, tenantContext);
require('../../security/access').resourceParam(router, 'id', 'invoice');

router.get('/statement/university/:universityId', authorize('TENANT_ADMIN','SUPER_ADMIN'), asyncHandler(async(req,res)=> {
  const service=require('./universityStatement'), data=await service.statement(req.user,req.tenantId,req.params.universityId,req.query);
  res.set('Cache-Control','private, no-store');
  if(req.query.format==='csv') return res.type('text/csv').attachment('university-statement.csv').send(require('../finance/ledger/reports').csv(data.rows,['date','reference','account','description','debit','credit','balance']));
  if(req.query.format==='pdf') {const path=await service.pdf(data);try{return res.type('application/pdf').attachment('university-statement.pdf').send(require('node:fs').readFileSync(path));}finally{require('node:fs').rmSync(path,{force:true});}}
  ApiResponse.success(res,data);
}));

router.get('/folio/application/:applicationId', asyncHandler(async(req,res)=>ApiResponse.success(res,await require('./folio').folio(req.user,req.tenantId,req.params.applicationId,req.query))));
router.get('/folio/application/:applicationId/download', asyncHandler(async(req,res)=>{
 const service=require('./folio'),data=await service.folio(req.user,req.tenantId,req.params.applicationId,req.query);
 res.set('Cache-Control','private, no-store');
 if(req.query.format==='csv')return res.type('text/csv').attachment('student-folio.csv').send(require('../finance/ledger/reports').csv(data.rows,['date','reference','description','debit','credit','balance']));
 const path=await service.pdf(data);try{res.type('application/pdf').attachment('student-folio.pdf').send(require('node:fs').readFileSync(path));}finally{require('node:fs').rmSync(path,{force:true});}
}));
router.post('/company', authorize('TENANT_ADMIN','SUPER_ADMIN'), asyncHandler(async(req,res)=>ApiResponse.created(res,await require('./companyDocuments').create(req.user,req.tenantId,req.get('Idempotency-Key'),req.body))));
router.post('/', authorize('TENANT_ADMIN', 'SUPER_ADMIN'), asyncHandler(async (req,res) => ApiResponse.created(res, await paymentService.createDraft(req.tenantId,req.user,req.body,{key:req.get('Idempotency-Key')}))));
router.get('/', asyncHandler(async (req, res) => {
  const result = await paymentService.listInvoices(req.tenantId, req.query, req.user);
  return ApiResponse.paginated(res, result.invoices, result.pagination);
}));

router.get('/:id', asyncHandler(async (req, res) => {
  const invoice = await paymentService.getInvoice(req.params.id, req.tenantId);
  return ApiResponse.success(res, invoice);
}));

router.get('/:id/preview', asyncHandler(async (req, res) => {
  const invoice = await paymentService.previewInvoice(req.params.id, req.tenantId);
  return ApiResponse.success(res, invoice);
}));

router.get('/:id/download', asyncHandler(async (req, res) => {
  const invoice = await paymentService.getInvoice(req.params.id, req.tenantId);
  if (!invoice.pdfUrl) return ApiResponse.error(res, 'Invoice PDF not found', 404);
  res.set('Cache-Control', 'private, no-store');
  return res.type('application/pdf').attachment(`${invoice.invoiceNo || 'invoice'}.pdf`).send(await require('../../security/privateFiles').readStoredFile({ fileUrl: invoice.pdfUrl, tenantId: invoice.tenantId }));
}));

router.patch('/:id', authorize('TENANT_ADMIN', 'SUPER_ADMIN'), asyncHandler(async (req, res) => {
  const invoice = await paymentService.updateInvoice(req.params.id, req.tenantId, req.user, req.body);
  return ApiResponse.success(res, invoice, 'Invoice draft updated');
}));

router.post('/:id/generate', authorize('TENANT_ADMIN', 'SUPER_ADMIN'), asyncHandler(async (req, res) => {
  const invoice = await paymentService.generateInvoice(req.params.id, req.tenantId, req.user);
  return ApiResponse.success(res, invoice, 'Final invoice generated');
}));

router.post('/:id/amend', authorize('TENANT_ADMIN', 'SUPER_ADMIN'), asyncHandler(async (req, res) => {
  const invoice = await paymentService.amendInvoice(req.params.id, req.tenantId, req.user);
  return ApiResponse.success(res, invoice, 'Amendment draft created');
}));

router.post('/:id/cancel', authorize('TENANT_ADMIN', 'SUPER_ADMIN'), asyncHandler(async (req, res) => {
  const invoice = await paymentService.cancelInvoice(req.params.id, req.tenantId, req.user, req.body.reason || req.body.notes);
  return ApiResponse.success(res, invoice, 'Invoice cancelled');
}));

router.post('/:id/send', authorize('TENANT_ADMIN','SUPER_ADMIN'), asyncHandler(async(req,res)=>ApiResponse.success(res,await require('./delivery').queue(req.user,req.tenantId,req.params.id))));

router.post('/:id/mark-paid', authorize('TENANT_ADMIN', 'SUPER_ADMIN'), asyncHandler(async (req, res) => {
  const invoice = await paymentService.markInvoiceStatus(req.params.id, req.tenantId, req.user, 'PAID');
  return ApiResponse.success(res, invoice, 'Invoice marked paid');
}));

router.post('/:id/mark-unpaid', authorize('TENANT_ADMIN', 'SUPER_ADMIN'), asyncHandler(async (req, res) => {
  const invoice = await paymentService.markInvoiceStatus(req.params.id, req.tenantId, req.user, 'UNPAID');
  return ApiResponse.success(res, invoice, 'Invoice marked unpaid');
}));

router.post('/:id/mark-due', authorize('TENANT_ADMIN', 'SUPER_ADMIN'), asyncHandler(async (req, res) => {
  const invoice = await paymentService.markInvoiceStatus(req.params.id, req.tenantId, req.user, 'DUE');
  return ApiResponse.success(res, invoice, 'Invoice marked due');
}));

module.exports = router;
