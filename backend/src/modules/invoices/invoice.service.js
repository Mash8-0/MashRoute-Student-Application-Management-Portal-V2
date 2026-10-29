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
async function createDraft(tenantId, user, body) {
  const app = await access.application(user, tenantId, body.applicationId);
  const student = await access.student(user, tenantId, app.studentId);
  const account = await prisma.paymentDestinationAccount.findFirst({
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
  return prisma.$transaction(
    async (tx) => {
      const section = await tx.paymentFeeSection.create({
        data: {
          tenantId,
          studentId: student.id,
          applicationId: app.id,
          sectionType: "OTHER",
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
    },
    { isolationLevel: "Serializable" },
  );
}
async function getInvoice(id, tenantId) {
  const row = await prisma.invoice.findFirst({
    where: { id, ...(tenantId ? { tenantId } : {}) },
    include,
  });
  if (!row) access.fail("Invoice not found");
  return row;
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
  return { invoices, pagination: getPaginationMeta(total, page, limit) };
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
    return {
      id: randomUUID(),
      updatedAt: new Date(),
      description: String(item.description || "")
        .trim()
        .slice(0, 500),
      quantity: decimal(quantity),
      unitPrice: decimal(price),
      amount: decimal((quantity * price + 50n) / 100n),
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
      if (!row.originalInvoiceId) await syncFee(tx, updated, items);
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
  const row = await getInvoice(id, tenantId);
  if (row.status !== "DRAFT") access.fail("Invoice already issued", 409);
  if (!row.InvoiceItem.length) access.fail("Add invoice line items first", 422);
  const total =
    row.InvoiceItem.reduce(
      (n, i) => n + parseMoney(i.amount, "amount", true),
      0n,
    ) + parseMoney(row.sstAmount || 0, "tax", true);
  if (total !== parseMoney(row.grandTotal, "total", true))
    access.fail("Invoice totals and line items do not agree", 409);
  const year = new Date().getUTCFullYear();
  const seq = await prisma.invoiceSequence.upsert({
    where: { tenantId_year: { tenantId, year } },
    create: {
      id: randomUUID(),
      tenantId,
      year,
      lastSequence: 1,
      updatedAt: new Date(),
    },
    update: { lastSequence: { increment: 1 }, updatedAt: new Date() },
  });
  const invoiceNo =
    row.invoiceNo ||
    `INV-${tenantId.slice(0, 8).toUpperCase()}-${year}-${String(seq.lastSequence).padStart(6, "0")}`;
  const path = await require("../../services/invoicePdf").generateInvoicePdf({
    invoice: { ...row, invoiceNo, items: row.InvoiceItem },
    payment: row.Payment,
    application: row.Application || { student: row.Student },
    tenant: row.Tenant,
  });
  const stored = await require("../../services/driveUpload").uploadToDrive(
    { path, originalname: `${invoiceNo}.pdf`, mimetype: "application/pdf" },
    "invoices",
  );
  return prisma.$transaction(
    async (tx) => {
      let status = "ISSUED";
      if (row.emgsFeeItemId) {
        const fee = await tx.emgsFeeItem.findFirst({
          where: {
            id: row.emgsFeeItemId,
            tenantId,
            status: { notIn: ["CANCELLED", "NOT_REQUIRED"] },
          },
        });
        if (!fee || parseMoney(fee.amount) !== total)
          access.fail(
            "EMGS fee and invoice no longer agree. Review the draft first.",
            409,
          );
        status = ["FULLY_PAID", "OVERPAID"].includes(fee.status)
          ? "PAID"
          : "ISSUED";
      } else await syncFee(tx, row, row.InvoiceItem);
      if (row.originalInvoiceId)
        await tx.invoice.updateMany({
          where: {
            tenantId,
            paymentSectionId: row.paymentSectionId,
            id: { not: id },
            status: { notIn: ["DRAFT", "CANCELLED", "AMENDED"] },
          },
          data: { status: "AMENDED", updatedAt: new Date() },
        });
      const updated = await tx.invoice.update({
        where: { id, status: "DRAFT", updatedAt: row.updatedAt },
        data: {
          invoiceNo,
          status,
          issuedAt: new Date(),
          issuedById: user.id,
          pdfUrl: stored.fileUrl,
          updatedAt: new Date(),
        },
      });
      await audit(tx, row, user, "ISSUED", { invoiceNo });
      return updated;
    },
    { isolationLevel: "Serializable" },
  );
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
    if (row.status !== "DRAFT" || !row.originalInvoiceId)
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
