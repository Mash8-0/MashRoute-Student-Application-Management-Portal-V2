const prisma = require("../../config/database");
const { randomUUID } = require("crypto");
const { parseMoney, decimal } = require("../payments/studentPayment.service");
const { getPagination, getPaginationMeta } = require("../../utils/pagination");
const access = require("../../security/access");
const include = {
  InvoiceItem: true,
  Payment: true,
  Student: true,
  Tenant: true,
  Application: { include: { student: true, university: true } },
};
async function createDraft(tenantId, user, body, options = {}) {
  if(options.key) return require('../finance/ledger/core').operation(user,tenantId,options.key,'STUDENT_INVOICE_DRAFT',body,(tx)=>createDraft(tenantId,user,body,{tx}));
  const db=options.tx||prisma;
  const app = await access.application(user, tenantId, body.applicationId, db);
  const student = await access.student(user, tenantId, app.studentId, db);
  if(body.paymentSectionId)return require('./existingFeeInvoice').create(user,tenantId,app,student,body,options.tx);
  const account = await db.paymentDestinationAccount.findFirst({
    where: {
      id: body.destinationAccountId,
      tenantId,
      isActive: true,
      archivedAt: null,
      currency: body.currency,
    },
  });
  if (
    !account ||
    (account.accountType === "UNIVERSITY_ACCOUNT" &&
      account.universityId !== app.universityId)
  )
    access.fail("Select an eligible payment account", 400);
  const amount = decimal(parseMoney(body.amount));
  const dueDate = new Date(body.dueDate);
  if (Number.isNaN(dueDate.getTime())) access.fail("Due date required", 400);
  const snapshot = require("../payments/emgsPayment.service").snapshot(account);
  const create = async (tx) => {
      const section = await tx.paymentFeeSection.create({
        data: {
          tenantId,
          studentId: student.id,
          applicationId: app.id,
          sectionType: "OTHER",
          status: "NOT_CONFIGURED",
          category:
            body.invoiceType === "TUITION" ? "TUITION_FEE" : "CUSTOM_OTHER",
          customLabel: body.description || "Invoice",
          currency: account.currency,
          dueDate,
          destinationType: account.accountType,
          destinationAccountId: account.id,
          destinationSnapshot: snapshot,
          allowPartialPayment: true,
          createdByUserId: user.id,
          updatedByUserId: user.id,
          lines: {
            create: {
              tenantId,
              feeCode: "INVOICE",
              description: body.description || "Invoice fee",
              baseAmount: amount,
              preTaxAmount: amount,
              sstAmount: "0",
              finalAmount: amount,
              calculationSnapshot: { policy: "NO_SST", amount },
            },
          },
        },
      });
      const payment = await tx.payment.create({
        data: {
          tenantId,
          studentId: student.id,
          applicationId: app.id,
          amount,
          currency: account.currency,
          dueDate,
          description: body.description || "Invoice fee",
        },
      });
      const invoice = await tx.invoice.create({
        data: {
          id: randomUUID(),
          tenantId,
          studentId: student.id,
          applicationId: app.id,
          paymentId: payment.id,
          paymentSectionId: section.id,
          invoiceType: body.invoiceType === "TUITION" ? "TUITION" : "OTHER",
          amount,
          subtotal: amount,
          grandTotal: amount,
          currency: account.currency,
          dueDate,
          status: "DRAFT",
          updatedAt: new Date(),
          createdById: user.id,
          studentName: student.fullName,
          studentEmail: student.email,
          passportNo: student.passportNumber,
          paymentAccountSnapshot: snapshot,
          destinationAccountId: account.id,
          paymentDestinationType: account.accountType,
          InvoiceItem: {
            create: {
              id: randomUUID(),
              description: body.description || "Invoice fee",
              quantity: 1,
              unitPrice: amount,
              amount,
              updatedAt: new Date(),
            },
          },
        },
      });
      await audit(tx, invoice, user, "DRAFT_CREATED", {
        paymentSectionId: section.id,
        amount,
        currency: account.currency,
      });
      return invoice;
    };
  return options.tx ? create(options.tx) : prisma.$transaction(create,{isolationLevel:"Serializable"});
}
async function getInvoice(id, tenantId) {
  const row = await prisma.invoice.findFirst({
    where: { id, ...(tenantId ? { tenantId } : {}) },
    include,
  });
  if (!row) access.fail("Invoice not found");
  const settlement=await require('./balances').settlement(row);
  return settlement?{...row,...settlement}:row;
}
async function listInvoices(tenantId, query, actor) {
  const { page, limit, skip } = getPagination(query);
  const where = {
    ...access.tenantScope(actor, tenantId),
    ...(query.applicationId ? { applicationId: query.applicationId } : {}),
    ...(query.studentId ? { studentId: query.studentId } : {}),
    ...(query.status ? { status: query.status } : {}),
    ...(access.admin(actor)
      ? {}
      : {
          OR: [
            { applicationId: null, Student: access.studentScope(actor) },
            { Application: access.applicationScope(actor) },
          ],
        }),
  };
  const [invoices, total] = await Promise.all([
    prisma.invoice.findMany({
      where,
      skip,
      take: limit,
      orderBy: { createdAt: "desc" },
      include: { InvoiceItem: true },
    }),
    prisma.invoice.count({ where }),
  ]);
  return { invoices: await Promise.all(invoices.map(async row => ({...row, ...await require('./balances').settlement(row)}))), pagination: getPaginationMeta(total, page, limit) };
}
async function audit(tx, row, user, action, details) {
  await tx.invoiceAuditLog.create({
    data: {
      id: randomUUID(),
      tenantId: row.tenantId,
      userId: user.id,
      entityType: "Invoice",
      entityId: row.id,
      action,
      newValue: details,
    },
  });
}
function lines(body) {
  if (
    !Array.isArray(body.items) ||
    !body.items.length ||
    body.items.length > 100
  )
    access.fail("Invoice needs line items", 400);
  return body.items.map((item) => {
    const quantity = parseMoney(item.quantity || 1, "quantity");
    const price = parseMoney(item.unitPrice, "unit price", true);
    const discount=parseMoney(item.discountAmount||0,'discount',true),gross=(quantity*price+50n)/100n;
    if(discount>gross)access.fail('Discount exceeds line amount',400);
    return {
      id: randomUUID(),
      updatedAt: new Date(),
      discountAmount:decimal(discount),
      description: String(item.description || "")
        .trim()
        .slice(0, 500),
      quantity: decimal(quantity),
      unitPrice: decimal(price),
      amount: decimal(gross-discount),
    };
  });
}
async function assertUnposted(tx, row) {
  if (!row.paymentSectionId)
    access.fail("Legacy invoice requires reconciliation before amendment", 409);
  if (
    await tx.paymentSectionTransaction.count({
      where: {
        sectionId: row.paymentSectionId,
        status: { notIn: ["REJECTED", "REVERSED"] },
      },
    })
  )
    access.fail(
      "Review or reverse existing payments before amending the fee",
      409,
    );
}
async function syncFee(tx, row, items) {
  await assertUnposted(tx, row);
  if (
    await tx.paymentSectionAllocation.count({
      where: { feeLine: { sectionId: row.paymentSectionId } },
    })
  )
    access.fail(
      "Previously allocated lines are immutable. Record a separate fee adjustment.",
      409,
    );
  await tx.paymentFeeLine.deleteMany({
    where: { sectionId: row.paymentSectionId },
  });
  const tax = parseMoney(row.sstAmount || 0, "tax", true);
  await tx.paymentFeeLine.createMany({
    data: items.map((item, index) => ({
      tenantId: row.tenantId,
      sectionId: row.paymentSectionId,
      feeCode: `INVOICE_${index + 1}`,
      description: item.description,
      baseAmount: item.amount,
      preTaxAmount: item.amount,
      sstAmount: index === 0 ? decimal(tax) : "0",
      finalAmount: decimal(
        parseMoney(item.amount, "amount", true) + (index === 0 ? tax : 0n),
      ),
      sortOrder: index,
      calculationSnapshot: {
        invoiceId: row.id,
        quantity: String(item.quantity),
        unitPrice: String(item.unitPrice),
        tax: index === 0 ? decimal(tax) : "0",
      },
    })),
  });
  await tx.paymentFeeSection.update({where:{id:row.paymentSectionId},data:{status:"PAYMENT_PENDING"}});
  await tx.payment.update({
    where: { id: row.paymentId },
    data: {
      amount: row.grandTotal,
      currency: row.currency,
      dueDate: row.dueDate,
    },
  });
}
async function updateInvoice(id, tenantId, user, body) {
  return prisma.$transaction(
    async (tx) => {
      const row = await tx.invoice.findFirst({
        where: { id, tenantId, status: "DRAFT" },
      });
      if (!row) access.fail("Only draft invoices can be edited", 409);
      if (
        !body.updatedAt ||
        new Date(body.updatedAt).getTime() !== row.updatedAt.getTime()
      )
        access.fail("Invoice changed. Reload before saving.", 409);
      if(row.billToSnapshot?.existingObligation)access.fail('Amend the source fee before changing its invoice',409);
      await assertUnposted(tx, row);
      const items = lines(body);
      if (items.some((i) => !i.description))
        access.fail("Every line needs a description", 400);
      const subtotal = items.reduce(
        (n, i) => n + parseMoney(i.amount, "amount", true),
        0n,
      );
      const tax = parseMoney(body.sstAmount || 0, "tax", true);
      await tx.invoiceItem.deleteMany({ where: { invoiceId: id } });
      const updated = await tx.invoice.update({
        where: { id, updatedAt: row.updatedAt },
        data: {
          amount: decimal(subtotal + tax),
          subtotal: decimal(subtotal),
          sstAmount: decimal(tax),
          grandTotal: decimal(subtotal + tax),
          notes: body.notes,
          footerNote: body.footerNote,
          updatedById: user.id,
          updatedAt: new Date(),
          InvoiceItem: { create: items },
        },
        include: { InvoiceItem: true },
      });
      // A revision changes the fee only when issued; its predecessor remains authoritative until then.
      // Draft edits do not activate or change collectible obligations.
      await audit(tx, row, user, "DRAFT_UPDATED", {
        subtotal: decimal(subtotal),
        sstAmount: decimal(tax),
        grandTotal: decimal(subtotal + tax),
      });
      return updated;
    },
    { isolationLevel: "Serializable" },
  );
}
async function generateInvoice(id, tenantId, user) {
  if (!access.admin(user)) access.fail('Finance administrator required',403);
  access.tenantScope(user,tenantId);
  const row = await prisma.$transaction(async tx => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`invoice:${id}`}))`;
    const current=await tx.invoice.findFirst({where:{id,tenantId},include});
    if(!current)access.fail();
    if(current.status!=='DRAFT') { if(['CANCELLED','AMENDED'].includes(current.status))access.fail('Cancelled or amended invoices cannot be reissued',409);return current; }
    const total=current.InvoiceItem.reduce((n,item)=>n+parseMoney(item.amount,'line amount',true),0n)+parseMoney(current.sstAmount||0,'tax',true);
    if(total!==parseMoney(current.grandTotal))access.fail('Invoice totals and line items do not agree',409);
    let finalStatus='ISSUED';
    if(current.billToType==='STUDENT') {
      if(current.emgsFeeItemId){const fee=await tx.emgsFeeItem.findFirst({where:{id:current.emgsFeeItemId,tenantId,status:{notIn:['CANCELLED','NOT_REQUIRED']}}});if(!fee||parseMoney(fee.amount)!==total)access.fail('EMGS fee and invoice no longer agree',409);if(['FULLY_PAID','OVERPAID'].includes(fee.status))finalStatus='PAID';}
      else if(current.billToSnapshot?.existingObligation){const section=await tx.paymentFeeSection.findFirst({where:{id:current.paymentSectionId,tenantId},include:{lines:true}});if(!section||section.lines.reduce((n,l)=>n+parseMoney(l.finalAmount),0n)!==total)access.fail('Existing fee changed. Reconcile before issuing this invoice',409);}
      else await syncFee(tx,current,current.InvoiceItem);
    }
    const year=Number(new Intl.DateTimeFormat('en',{year:'numeric',timeZone:'Asia/Kuala_Lumpur'}).format(new Date()));
    const type=current.invoiceType==='COMMISSION_CLAIM'?'CLAIM':current.billToType==='STUDENT'?'INV':current.invoiceType;
    const oldSequence=type==='INV'?await tx.invoiceSequence.findUnique({where:{tenantId_year:{tenantId,year}}}):null;
    const sequence=await tx.financialDocumentSequence.upsert({where:{tenantId_documentType_year:{tenantId,documentType:type,year}},create:{tenantId,documentType:type,year,lastSequence:(oldSequence?.lastSequence||0)+1},update:{lastSequence:{increment:1}}});
    const invoiceNo=current.invoiceNo||`${type}-${tenantId.slice(0,8).toUpperCase()}-${year}-${String(sequence.lastSequence).padStart(6,'0')}`;
    const issuer={name:current.Tenant.name,address:current.Tenant.address,email:current.Tenant.email,phone:current.Tenant.phone,logo:current.Tenant.logo};
    if(issuer.logo){try{const bytes=await require('../../security/privateFiles').readStoredFile({fileUrl:issuer.logo,tenantId});if(bytes.length<=200000)issuer.logoBytes=bytes.toString('base64');}catch{/* Preserve a readable invoice without an unavailable historical logo. */}}
    const recipient=current.billToSnapshot||{type:'STUDENT',name:current.studentName||current.Student?.fullName,email:current.studentEmail||current.Student?.email};
    const snapshot=JSON.parse(JSON.stringify({...current,InvoiceItem:undefined,Payment:undefined,Student:undefined,Tenant:undefined,Application:undefined,financialSnapshot:undefined,issuerSnapshot:issuer,billToSnapshot:recipient,invoiceNo,status:finalStatus,watermarkStatus:finalStatus,items:current.InvoiceItem,tenantName:issuer.name,tenantAddress:issuer.address,tenantEmail:issuer.email,tenantPhone:issuer.phone,programmeName:current.programmeName||current.Application?.program,universityName:current.universityName||current.Application?.university?.name}));
    if(current.originalInvoiceId&&current.paymentSectionId)await tx.invoice.updateMany({where:{tenantId,paymentSectionId:current.paymentSectionId,id:{not:id},status:{notIn:['DRAFT','CANCELLED','AMENDED']}},data:{status:'AMENDED',updatedAt:new Date()}});
    const result=await tx.invoice.update({where:{id},data:{invoiceNo,status:finalStatus,issuedAt:new Date(),issuedById:user.id,issuerSnapshot:issuer,billToSnapshot:recipient,financialSnapshot:snapshot,generationStatus:'PENDING',updatedAt:new Date()}});
    await audit(tx,result,user,'ISSUED',{invoiceNo,snapshotFrozen:true});return result;
  },{isolationLevel:'Serializable',timeout:20000});
  if(row.generationStatus==='READY'&&row.pdfUrl)return row;
  const lease=await prisma.invoice.updateMany({where:{id,tenantId,OR:[{generationStatus:{in:['PENDING','FAILED']}},{generationStatus:'GENERATING',updatedAt:{lt:new Date(Date.now()-5*60000)}}]},data:{generationStatus:'GENERATING',generationError:null,updatedAt:new Date()}});
  if(!lease.count)return {...row,message:'PDF generation is in progress'};
  let path;
  try {
    const snapshot=row.financialSnapshot;
    if(!snapshot)access.fail('Historical invoice needs an approved snapshot before regeneration',409);
    path=await require('../../services/invoicePdf').generateInvoicePdf({invoice:snapshot,tenant:snapshot.issuerSnapshot});
    const stored=await require('../../services/driveUpload').uploadToDrive({path,originalname:`${row.invoiceNo}.pdf`,mimetype:'application/pdf'},'invoices',{tenantId,studentId:row.studentId,applicationId:row.applicationId});
    return await prisma.invoice.update({where:{id},data:{pdfUrl:stored.fileUrl,generationStatus:'READY',generationError:null,updatedAt:new Date()}});
  }catch(err){await prisma.invoice.update({where:{id},data:{generationStatus:'FAILED',generationError:'PDF generation failed. Issued snapshot and number retained; retry generation.',updatedAt:new Date()}});throw err;}
  finally{if(path)require('node:fs').rmSync(path,{force:true});}
}
async function amendInvoice(id, tenantId, user) {
  return prisma.$transaction(
    async (tx) => {
      const row = await tx.invoice.findFirst({
        where: { id, tenantId },
        include: { InvoiceItem: true },
      });
      if (!row || ["DRAFT", "CANCELLED", "AMENDED"].includes(row.status))
        access.fail("Current issued invoice required", 409);
      await assertUnposted(tx, row);
      if (
        await tx.invoice.count({
          where: {
            tenantId,
            paymentSectionId: row.paymentSectionId,
            status: "DRAFT",
          },
        })
      )
        access.fail("An amendment draft already exists", 409);
      const {
        InvoiceItem,
        id: oldId,
        invoiceNo,
        pdfUrl,
        pdfFilePath,
        createdAt,
        updatedAt,
        ...copy
      } = row;
      const latest = await tx.invoice.findFirst({
        where: {
          OR: [
            { id: row.originalInvoiceId || id },
            { originalInvoiceId: row.originalInvoiceId || id },
          ],
        },
        orderBy: { revisionNo: "desc" },
      });
      const revision = await tx.invoice.create({
        data: {
          ...copy,
          id: randomUUID(),
          invoiceNo: null,
          pdfUrl: null,
          issuerSnapshot: undefined,
          financialSnapshot: undefined,
          generationStatus: 'PENDING',
          status: "DRAFT",
          originalInvoiceId: row.originalInvoiceId || id,
          revisionNo: latest.revisionNo + 1,
          amendedById: user.id,
          amendedAt: new Date(),
          updatedAt: new Date(),
          issuedAt: null,
          issuedById: null,
          InvoiceItem: {
            create: InvoiceItem.map(({ id, invoiceId, ...item }) => ({
              ...item,
              id: randomUUID(),
            })),
          },
        },
      });
      await audit(tx, revision, user, "AMENDMENT_CREATED", {
        originalInvoiceId: id,
        revisionNo: revision.revisionNo,
      });
      return revision;
    },
    { isolationLevel: "Serializable" },
  );
}
async function cancelInvoice(id, tenantId, user, reason) {
  if (!String(reason || "").trim())
    access.fail("Cancellation reason required", 400);
  return prisma.$transaction(async (tx) => {
    const row = await tx.invoice.findFirst({ where: { id, tenantId } });
    if (!row) access.fail();
    await assertUnposted(tx, row);
    if (!row.billToSnapshot?.existingObligation && (row.status !== "DRAFT" || !row.originalInvoiceId))
      await tx.paymentFeeSection.update({
        where: { id: row.paymentSectionId },
        data: { status: "CANCELLED", cancelledAt: new Date() },
      });
    const result = await tx.invoice.update({
      where: { id },
      data: {
        status: "CANCELLED",
        cancelledAt: new Date(),
        cancelledById: user.id,
        updatedAt: new Date(),
      },
    });
    await audit(tx, row, user, "CANCELLED", { reason });
    return result;
  });
}
async function markInvoiceStatus(id, tenantId, user, status) {
  if (status === "PAID")
    access.fail(
      "Invoice payment status is derived from verified allocations",
      409,
    );
  return prisma.$transaction(async (tx) => {
    const row = await tx.invoice.findFirst({ where: { id, tenantId } });
    if (!row || !["ISSUED", "DUE", "UNPAID"].includes(row.status))
      access.fail(
        "Only open issued invoices can change collection status",
        409,
      );
    const result = await tx.invoice.update({
      where: { id },
      data: { status, updatedAt: new Date() },
    });
    await audit(tx, row, user, "COLLECTION_STATUS", { status });
    return result;
  });
}
module.exports = {
  createDraft,
  getInvoice,
  listInvoices,
  previewInvoice: getInvoice,
  updateInvoice,
  generateInvoice,
  amendInvoice,
  cancelInvoice,
  markInvoiceStatus,
};
