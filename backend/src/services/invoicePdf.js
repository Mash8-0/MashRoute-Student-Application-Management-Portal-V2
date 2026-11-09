const fs = require("fs");
const os = require("os");
const path = require("path");
const crypto = require("crypto");
const PDFDocument = require("pdfkit");
const money = (amount, currency = 'MYR') => `${currency} ${require('../modules/revenue/revenue.money').fromCents(require('../modules/revenue/revenue.money').toCents(amount || '0'))}`;
const date = (value) =>
  value
    ? new Date(value).toLocaleDateString("en-GB", {
        timeZone: "Asia/Kuala_Lumpur",
        day: "2-digit",
        month: "short",
        year: "numeric",
      })
    : "-";
const text = (value) => (value == null || value === "" ? "-" : String(value));
const colour = {
  blue: "#0f8be8",
  purple: "#7c2ff2",
  ink: "#202337",
  muted: "#64748b",
  line: "#dbe3ee",
};

// Totals are supplied by the authoritative invoice ledger. This module only formats them.
async function generateInvoicePdf({
  invoice,
  payment = {},
  application = {},
  tenant = {},
}) {
  const invoiceNo =
    invoice.invoiceNo || invoice.displayInvoiceNo || `DRAFT-${invoice.id}`;
  const target = path.join(
    os.tmpdir(),
    `mashroute-invoice-${crypto.randomUUID()}.pdf`,
  );
  const doc = new PDFDocument({ size: "A4", margin: 40, bufferPages: true });
  const stream = fs.createWriteStream(target);
  const finished = new Promise((resolve, reject) => {
    stream.once("finish", resolve);
    stream.once("error", reject);
    doc.once("error", reject);
  });
  doc.pipe(stream);
  doc.registerFont('Latin',path.join(__dirname,'../../assets/fonts/NotoSans.ttf'));
  doc.registerFont('Bangla',path.join(__dirname,'../../assets/fonts/NotoSansBengali.ttf'));
  const fontFor=value=>/[\u0980-\u09ff]/.test(String(value||''))?'Bangla':'Latin';
  const title=invoice.invoiceType==='COMMISSION_CLAIM'?'COMMISSION INVOICE':invoice.invoiceType==='RECEIPT'?'RECEIPT':invoice.invoiceType==='CREDIT_NOTE'?'CREDIT NOTE':invoice.invoiceType==='DEBIT_NOTE'?'DEBIT NOTE':invoice.invoiceType==='FOLIO'?'ACCOUNT FOLIO':invoice.invoiceType==='STATEMENT'?'UNIVERSITY STATEMENT':invoice.invoiceType==='REPORT'?'FINANCE REPORT':'INVOICE';

  const width = 515,
    edge = 40,
    bottom = 780;
  let y = 48;
  const currency = invoice.currency || payment.currency || "MYR";
  const student = application.student || payment.student || {};
  const university = application.university || {};
  const items = invoice.items?.length
    ? invoice.items
    : [
        {
          description: payment.description || invoice.invoiceType || "Payment",
          quantity: 1,
          unitPrice: invoice.amount,
          amount: invoice.amount,
        },
      ];
  const newPage = () => {
    doc.addPage();
    doc
      .fillColor(colour.blue)
      .font("Latin")
      .fontSize(16)
      .text(title, edge, 40, { width: 300 });
    doc
      .fillColor(colour.muted)
      .font("Latin")
      .fontSize(9)
      .text(invoiceNo, 285, 44, { width: 270, align: "right" });
    y = 76;
  };
  const ensure = (height) => {
    if (y + height > bottom) newPage();
  };
  const write = (
    value,
    x,
    top,
    w,
    size = 10,
    bold = false,
    ink = colour.ink,
    align = "left",
  ) => {
    doc
      .font(fontFor(value))
      .fontSize(size)
      .fillColor(ink);
    const height = doc.heightOfString(text(value), { width: w, lineGap: 2 });
    doc.text(text(value), x, top, { width: w, lineGap: 2, align });
    return height;
  };
  doc
    .fillColor(colour.blue)
    .font("Latin")
    .fontSize(title.length>12?20:32)
    .text(title, edge, y, { width: 230 });
  if(invoice.issuerSnapshot?.logoBytes){try{doc.image(Buffer.from(invoice.issuerSnapshot.logoBytes,'base64'),edge,y+48,{fit:[150,55]});}catch{/* A readable document remains available if an old logo is unsupported. */}}
  let companyY = y;
  companyY +=
    write(
      invoice.tenantName || tenant.name,
      285,
      companyY,
      270,
      21,
      true,
      colour.ink,
      "right",
    ) + 7;
  companyY +=
    write(
      "MashRoute - Student Admissions",
      285,
      companyY,
      270,
      10,
      false,
      colour.muted,
      "right",
    ) + 6;
  for (const value of [
    invoice.tenantAddress || tenant.address,
    invoice.tenantEmail || tenant.email,
    invoice.tenantPhone || tenant.phone,
  ].filter(Boolean))
    companyY +=
      write(value, 285, companyY, 270, 9, false, colour.muted, "right") + 3;
  y = Math.max(135, companyY + 20);
  const meta = [
    ["Invoice number", invoiceNo],
    [
      "Reference",
      invoice.referenceNo ||
        application.referenceNo ||
        payment.transactionReference,
    ],
    ["Issue date", date(invoice.issueDate)],
    ["Due date", date(invoice.dueDate)],
  ];
  if (invoice.paymentDate || payment.paymentDate)
    meta.push([
      "Payment date",
      date(invoice.paymentDate || payment.paymentDate),
    ]);
  for (const [key, value] of meta) {
    ensure(24);
    write(key, edge, y, 110, 10);
    const height = write(
      value,
      155,
      y,
      400,
      10,
      true,
      key === "Due date" ? colour.purple : colour.ink,
    );
    y += Math.max(21, height + 5);
  }
  y += 14;
  ensure(155);
  write("BILL TO", edge, y, width, 13, true, colour.blue);
  y += 26;
  const rows = (entries, x, top, w) => {
    let cursor = top;
    for (const [key, value] of entries) {
      const labelHeight = write(key, x, cursor, 75, 9, false, colour.muted);
      const h = write(value, x + 80, cursor, w - 80, 9, true);
      cursor += Math.max(labelHeight, h) + 9;
    }
    return cursor;
  };
  const left = rows(
    [
      [invoice.billToType === "UNIVERSITY" ? "University" : "Name", invoice.billToSnapshot?.name || invoice.studentName || student.fullName],
      ["Email", invoice.billToSnapshot?.email || invoice.studentEmail || student.email],
      ["Phone", invoice.studentPhone || student.phone],
    ],
    edge,
    y,
    250,
  );
  const right = rows(
    [
      ["University", invoice.universityName || university.name],
      ["Programme", invoice.programmeName || application.program],
      ["Intake", invoice.intake || application.intake],
    ],
    310,
    y,
    245,
  );
  y = Math.max(left, right) + 20;
  const columns = [
    { x: 40, w: 265 },
    { x: 305, w: 45 },
    { x: 350, w: 100 },
    { x: 450, w: 105 },
  ];
  const tableHeader = () => {
    ensure(36);
    doc.rect(edge, y, width, 31).fill(colour.blue);
    for (const [i, label] of (['FOLIO','STATEMENT'].includes(invoice.invoiceType) ? ['Description','Charge','Payment','Balance'] : ['Description','Qty','Unit price','Amount']).entries())
      write(
        label,
        columns[i].x + 8,
        y + 10,
        columns[i].w - 16,
        9,
        true,
        "#ffffff",
        i === 0 ? "left" : "right",
      );
    y += 31;
  };
  tableHeader();
  for (const source of items) {
    const item = {...source, description: source.description + (require('../modules/revenue/revenue.money').toCents(source.discountAmount || '0') > 0n ? `\nDiscount: ${money(source.discountAmount,currency)}` : '')};
    doc.font(fontFor(item.description)).fontSize(9);
    const h = Math.max(
      32,
      doc.heightOfString(text(item.description), { width: 249, lineGap: 2 }) +
        18,
    );
    if (y + h > bottom) {
      newPage();
      tableHeader();
    }
    doc.rect(edge, y, width, h).fill("#ffffff");
    doc
      .moveTo(edge, y + h)
      .lineTo(edge + width, y + h)
      .strokeColor(colour.line)
      .lineWidth(0.7)
      .stroke();
    for (const [i, value] of [
      item.description,
      ['FOLIO','STATEMENT'].includes(invoice.invoiceType) ? item.quantity : item.quantity || 1,
      money(item.unitPrice, currency),
      money(item.amount, currency),
    ].entries())
      write(
        value,
        columns[i].x + 8,
        y + 9,
        columns[i].w - 16,
        9,
        false,
        colour.ink,
        i === 0 ? "left" : "right",
      );
    y += h;
  }
  y += 24;
  const account = invoice.paymentAccountSnapshot;
  let accountNumber = "";
  if (account?.protectedAccountNumber)
    accountNumber =
      require("../modules/payments/emgsPayment.service").revealAccountNumber(
        account.protectedAccountNumber,
      );
  const instructions = account
    ? [
        ["Bank", account.bankName],
        ["Account name", account.accountHolderName],
        [
          "Account number",
          accountNumber || account.accountNumber || account.maskedAccountNumber,
        ],
        ["Currency", currency],
        ["Branch", account.branchName],
        ["SWIFT/BIC", account.swiftBic],
        ["IBAN", account.iban],
        ["Routing number", account.routingNumber],
        ["Instructions", account.paymentInstructions],
      ]
        .filter(([, v]) => v)
        .map(([k, v]) => `${k}: ${v}`)
        .join("\n")
    : invoice.notes || "Upload payment proof through MashRoute after payment.";
  doc.font("Latin").fontSize(9);
  const accountHeight =
    doc.heightOfString(instructions, { width: 250, lineGap: 3 }) + 42;
  const summaryHeight = Math.max(135, accountHeight);
  ensure(summaryHeight);
  write(
    account ? "PAYMENT INSTRUCTIONS" : "NOTES",
    edge,
    y,
    250,
    11,
    true,
    colour.purple,
  );
  write(instructions, edge, y + 24, 250, 9);
  const totals = ['REPORT','STATEMENT'].includes(invoice.invoiceType) ? [] : [
    ["Subtotal", invoice.subtotal ?? invoice.amount],
    ["Tax (configured)", invoice.sstAmount || 0],
  ];
  let sumY = y;
  for (const [key, value] of totals) {
    write(key, 330, sumY, 100, 10);
    write(
      money(value, currency),
      435,
      sumY,
      120,
      10,
      false,
      colour.ink,
      "right",
    );
    sumY += 25;
  }
  doc.moveTo(330, sumY).lineTo(555, sumY).strokeColor(colour.line).stroke();
  if(!['REPORT','STATEMENT'].includes(invoice.invoiceType)){
  write(invoice.invoiceType==='FOLIO'?'CLOSING BALANCE':'TOTAL', 330, sumY + 16, 220, 11, true, colour.purple);
  write(
    money(invoice.grandTotal ?? invoice.amount, currency),
    330,
    sumY + 38,
    225,
    21,
    true,
    colour.blue,
    "right",
  );
  }
  y += summaryHeight + 18;
  if (account && invoice.notes) {
    ensure(40);
    write(invoice.notes, edge, y, width, 9, false, colour.muted);
  }
  const range = doc.bufferedPageRange();
  for (let page = range.start; page < range.start + range.count; page++) {
    doc.switchToPage(page);
    if(invoice.status==='DRAFT'){doc.save().opacity(.12).font('Latin').fontSize(70).fillColor(colour.muted).rotate(-30,{origin:[300,420]}).text('DRAFT',140,400,{width:350}).restore();}
    doc.moveTo(edge, 799).lineTo(555, 799).strokeColor(colour.line).stroke();
    doc
      .font("Latin")
      .fontSize(8)
      .fillColor(colour.muted)
      .text(
        invoice.footerNote || "Generated by MashRoute. No signature required.",
        edge,
        807,
        { width: 440, height: 18, ellipsis: true },
      )
      .text(`${page + 1} / ${range.count}`, 495, 807, {
        width: 60,
        height: 18,
        align: "right",
      });
  }
  doc.end();
  await finished;
  return target;
}
module.exports = { generateInvoicePdf };
