// Read-only by default. Requires an operator-selected tenant and explicit --apply.
require("dotenv").config();
const prisma = require("../src/config/database");
const { getDriveClient } = require("../src/config/drive");
const { readStoredFile, driveId } = require("../src/security/privateFiles");
const sources = [
  ["document", ["fileUrl", "driveViewLink"]],
  [
    "application",
    [
      "offerLetterUrl",
      "paymentProofUrl",
      "evisaUrl",
      "emgsApprovalUrl",
      "evalApprovalUrl",
      "flightTicketUrl",
      "tuitionProofUrl",
      "mdacProofUrl",
    ],
  ],
  ["emgsPaymentTransaction", ["proofFileUrl"]],
  ["paymentSectionTransaction", ["proofFileUrl"]],
  ["invoice", ["pdfUrl"]],
  ["lOE", ["fileUrl"]],
  ["agentCommission", ["agentInvoiceUrl"]],
  ["financeEvidence", ["fileUrl"]],
];
async function main() {
  const apply = process.argv[2] === "--apply",
    tenantId = process.argv[3] || process.argv[2];
  if (!tenantId || tenantId.startsWith("--"))
    throw new Error(
      "Usage: node scripts/audit-drive-permissions.js [--apply] TENANT_ID",
    );
  if (!(await prisma.tenant.findUnique({ where: { id: tenantId } })))
    throw new Error("Select an existing tenant");
  const drive = getDriveClient(),
    seen = new Set();
  const report = {
    tenantId,
    examined: 0,
    publicPermissions: 0,
    revoked: 0,
    inherited: 0,
    unavailable: 0,
    unrecognizedStorage: 0,
    mode: apply ? "APPLIED" : "DRY_RUN",
  };
  for (const [model, fields] of sources) {
    let cursor;
    while (true) {
      const rows = await prisma[model].findMany({
        where: { tenantId },
        orderBy: { id: "asc" },
        take: 100,
        ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
      });
      if (!rows.length) break;
      for (const row of rows) {
        const ids = new Set(fields.map((f) => driveId(row[f])).filter(Boolean));
        if (
          model === "document" &&
          row.publicId &&
          row.fileSource === "google_drive"
        )
          ids.add(row.publicId);
        if (
          !ids.size &&
          fields.some(
            (f) =>
              row[f] &&
              /^https?:/.test(row[f]) &&
              !row[f].includes("/uploads/"),
          )
        )
          report.unrecognizedStorage++;
        for (const id of ids) {
          if (seen.has(id)) continue;
          seen.add(id);
          report.examined++;
          try {
            const result = await drive.permissions.list({
              fileId: id,
              fields: "permissions(id,type,permissionDetails)",
              supportsAllDrives: true,
            });
            for (const permission of result.data.permissions || []) {
              if (permission.type !== "anyone") continue;
              report.publicPermissions++;
              if (permission.permissionDetails?.some((d) => d.inherited)) {
                report.inherited++;
                continue;
              }
              if (apply) {
                await readStoredFile({ publicId: id });
                await drive.permissions.delete({
                  fileId: id,
                  permissionId: permission.id,
                  supportsAllDrives: true,
                });
                report.revoked++;
              }
            }
          } catch {
            report.unavailable++;
          }
        }
      }
      cursor = rows.at(-1).id;
    }
  }
  // Counts only: no passport details, storage identifiers, file contents or credentials in logs.
  console.log(JSON.stringify(report, null, 2));
  if (report.unavailable) process.exitCode = 2;
}
main()
  .catch(() => {
    console.error(
      "Storage audit stopped. Check provider configuration; incomplete access changes require review.",
    );
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
