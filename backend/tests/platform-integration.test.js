const test = require("node:test");
const assert = require("node:assert/strict");
const { randomUUID } = require("crypto");
const enabled = process.env.MASHROUTE_INTEGRATION === "1";
test(
  "platform HTTP boundaries, submissions, document history and finance invariants",
  { skip: !enabled, timeout: 120000 },
  async (t) => {
    assert.match(
      process.env.DATABASE_URL,
      /127\.0\.0\.1:55439\/mashroute_test/,
      "Only the disposable test database is permitted",
    );
    process.env.NODE_ENV = "test";
    process.env.JWT_SECRET = "integration-test-secret-not-for-production";
    process.env.USE_LOCAL_STORAGE = "true";
    const prisma = require("../src/config/database");
    const express = require("express");
    const app = express();
    app.use(express.json());
    app.use("/api/v1", require("../src/routes"));
    app.use(require("../src/middleware/error.middleware"));
    const server = app.listen(0, "127.0.0.1");
    await new Promise((r) => server.once("listening", r));
    const base = `http://127.0.0.1:${server.address().port}/api/v1`;
    t.after(async () => {
      server.closeAllConnections();
      await new Promise((r) => server.close(r));
      await prisma.$disconnect();
    });
    const { generateAccessToken } = require("../src/utils/tokenUtils");
    const tag = randomUUID();
    const tenant = await prisma.tenant.create({
      data: {
        name: "Development Test Tenant",
        slug: `test-${tag}`,
        email: `test-${tag}@example.invalid`,
        status: "ACTIVE",
        maxStudents: 500,
      },
    });
    const other = await prisma.tenant.create({
      data: {
        name: "Other Test Tenant",
        slug: `other-${tag}`,
        email: `other-${tag}@example.invalid`,
        status: "ACTIVE",
      },
    });
    async function user(role, tenantId = tenant.id) {
      return prisma.user.create({
        data: {
          role,
          tenantId,
          email: `${role}-${randomUUID()}@example.invalid`,
          password: "unused",
          firstName: role,
          lastName: "Test",
          isActive: true,
        },
      });
    }
    const admin = await user("TENANT_ADMIN"),
      staff = await user("STAFF"),
      stranger = await user("STAFF"),
      foreign = await user("TENANT_ADMIN", other.id),
      agentUser = await user("REGISTERED_AGENT");
    const agent = await prisma.agent.create({
      data: {
        tenantId: tenant.id,
        type: "REGISTERED_AGENT",
        displayName: "Test source agency",
        linkedUserId: agentUser.id,
        createdByUserId: admin.id,
      },
    });
    const student = await prisma.student.create({
      data: {
        tenantId: tenant.id,
        fullName: "Synthetic Student",
        phone: "+60123456789",
        email: "synthetic@example.invalid",
        sourceType: "REGISTERED_AGENT",
        sourceAgentId: agent.id,
        assignedStaffId: staff.id,
        createdById: admin.id,
      },
    });
    const otherStudent = await prisma.student.create({
      data: {
        tenantId: other.id,
        fullName: "Other Synthetic",
        assignedStaffId: foreign.id,
      },
    });
    const uni = await prisma.university.create({
      data: {
        name: "Test University",
        country: "Malaysia",
        tenantId: null,
        assignedTenants: { connect: { id: tenant.id } },
      },
    });
    const createApp = () =>
      prisma.application.create({
        data: {
          tenantId: tenant.id,
          studentId: student.id,
          universityId: uni.id,
          agentId: staff.id,
          referenceNo: `TEST-${randomUUID()}`,
          program: "Test programme",
        },
      });
    const first = await createApp(),
      second = await createApp();
    async function request(actor, path, method = "GET", body) {
      const res = await fetch(base + path, {
        method,
        headers: {
          Authorization: `Bearer ${generateAccessToken({ id: actor.id })}`,
          "Content-Type": "application/json",
        },
        ...(body ? { body: JSON.stringify(body) } : {}),
      });
      const result = await res.json();
      return { status: res.status, ...result };
    }
    await t.test("new workspaces can read and save intake lead-time settings", async () => {
      const defaults = await request(admin, "/intakes/settings");
      assert.equal(defaults.status, 200);
      assert.equal(defaults.data.minimumInternationalLeadTimeDays, 75);
      assert.equal(await prisma.intakeSetting.count({ where: { tenantId: tenant.id } }), 0, "reading defaults does not create settings");
      const saved = await request(admin, "/intakes/settings", "PATCH", { minimumInternationalLeadTimeDays: 60 });
      assert.equal(saved.status, 200);
      assert.ok(saved.data.id);
      assert.ok(saved.data.updatedAt);
      assert.equal((await request(admin, "/intakes/settings")).data.minimumInternationalLeadTimeDays, 60);
      assert.equal((await request(foreign, "/intakes/settings")).data.minimumInternationalLeadTimeDays, 75);
      assert.equal((await request(admin, "/intakes/settings", "PATCH", { minimumInternationalLeadTimeDays: 0 })).status, 400);
    });
    await t.test(
      "tenant admins cannot elevate themselves, change foreign users, reset or delete foreign accounts",
      async () => {
        assert.equal(
          (
            await request(admin, `/users/${admin.id}`, "PATCH", {
              role: "SUPER_ADMIN",
            })
          ).status,
          403,
        );
        for (const [method, path, body] of [
          ["PATCH", `/users/${foreign.id}`, { firstName: "Changed" }],
          [
            "POST",
            `/users/${foreign.id}/reset-password`,
            { newPassword: "integration-new-password" },
          ],
          ["DELETE", `/users/${foreign.id}`, null],
        ])
          assert.equal((await request(admin, path, method, body)).status, 404);
        assert.equal(
          (await prisma.user.findUnique({ where: { id: foreign.id } }))
            .firstName,
          "TENANT_ADMIN",
        );
      },
    );
    await t.test(
      "search cannot overwrite staff scope; details, notes, updates and OCR reject unrelated/cross-tenant actors",
      async () => {
        assert.equal(
          (await request(admin, `/students/${otherStudent.id}`)).status,
          404,
        );
        assert.equal(
          (
            await request(stranger, `/applications/${first.id}`, "PATCH", {
              program: "Hijack",
            })
          ).status,
          404,
        );
        assert.equal(
          (await request(stranger, `/applications/${first.id}/notes`)).status,
          404,
        );
        assert.equal(
          (await request(stranger, "/students?search=Synthetic")).data.length,
          0,
        );
        assert.equal(
          (await request(agentUser, `/students/${student.id}`)).status,
          200,
        );
        assert.equal(
          (
            await request(admin, `/universities/${uni.id}`, "PATCH", {
              name: "Hijack",
            })
          ).status,
          404,
        );
        const note = await prisma.applicationNote.create({
          data: {
            applicationId: first.id,
            authorId: admin.id,
            content: "private secret",
            isPrivate: true,
          },
        });
        const result = await request(staff, `/applications/${first.id}`);
        assert.equal(result.status, 200);
        assert.ok(!result.data.notes.some((n) => n.id === note.id));
      },
    );
    let requirement;
    await t.test(
      "two applications retain independent requirements and internal approval never records submission",
      async () => {
        const created = await request(
          admin,
          "/workspace/requirements",
          "POST",
          {
            universityId: uni.id,
            title: "Basic requirements",
            rules: { profileFields: ["fullName"], documentTypes: [] },
          },
        );
        assert.equal(created.status, 200, JSON.stringify(created));
        requirement = created.data;
        const configure = await request(
          staff,
          `/workspace/applications/${first.id}/selections`,
          "PUT",
          {
            version: 1,
            requirementVersionId: requirement.id,
            qualificationIds: [],
            englishAttemptIds: [],
          },
        );
        assert.equal(configure.status, 200, JSON.stringify(configure));
        let row = configure.data;
        let next = await request(
          staff,
          `/workspace/applications/${first.id}/stage`,
          "POST",
          { version: row.admissionVersion, stage: "INTERNAL_REVIEW" },
        );
        assert.equal(next.status, 200, JSON.stringify(next));
        row = next.data;
        next = await request(
          admin,
          `/workspace/applications/${first.id}/stage`,
          "POST",
          { version: row.admissionVersion, stage: "READY_TO_SUBMIT", reviewConfirmed: true },
        );
        assert.equal(next.status, 200, JSON.stringify(next));
        assert.equal(next.data.submittedAt, null);
        assert.equal(next.data.status, "ACCEPTED");
        assert.equal(
          (await prisma.application.findUnique({ where: { id: second.id } }))
            .requirementVersionId,
          null,
        );
        assert.equal(
          (
            await request(admin, `/applications/${first.id}/status`, "PATCH", {
              status: "SENT_TO_UNIVERSITY",
            })
          ).status,
          409,
        );
      },
    );
    let doc;
    await t.test(
      "private downloads, document review permissions and immutable submission profile",
      async () => {
        const fs = require("fs");
        fs.mkdirSync("uploads/temp", { recursive: true });
        const filename = `integration-${tag}.pdf`;
        fs.writeFileSync(
          `uploads/temp/${filename}`,
          "%PDF-1.4\n% test fixture",
        );
        doc = await prisma.document.create({
          data: {
            tenantId: tenant.id,
            studentId: student.id,
            applicationId: first.id,
            type: "ADDITIONAL",
            status: "UPLOADED",
            originalName: filename,
            fileName: filename,
            fileUrl: `/uploads/temp/${filename}`,
            mimeType: "application/pdf",
          },
        });
        assert.equal(
          (await request(stranger, `/documents/${doc.id}`)).status,
          404,
        );
        assert.equal(
          (await request(foreign, `/extraction/${doc.id}/logs`)).status,
          404,
        );
        assert.equal(
          (
            await request(staff, `/documents/${doc.id}/status`, "PATCH", {
              status: "VERIFIED",
            })
          ).status,
          403,
        );
        const downloaded = await fetch(base + `/documents/${doc.id}/download`, {
          headers: {
            Authorization: `Bearer ${generateAccessToken({ id: staff.id })}`,
          },
        });
        assert.equal(downloaded.status, 200);
        assert.match(await downloaded.text(), /%PDF/);
        const app = await prisma.application.findUnique({
          where: { id: first.id },
        });
        const submitted = await request(
          admin,
          `/workspace/applications/${first.id}/stage`,
          "POST",
          {
            version: app.admissionVersion,
            stage: "SUBMITTED_TO_UNIVERSITY",
            declaration: "Confirmed student declaration",
            channel: "University portal",
            reference: "TEST-SUBMISSION",
            evidenceDocumentId: doc.id,
            submittedAt: new Date().toISOString(),
          },
        );
        assert.equal(submitted.status, 200, JSON.stringify(submitted));
        assert.equal(submitted.data.status, "AWAITING_OFFER_LETTER");
        const saved = await request(staff, `/students/${student.id}`, "PATCH", {
          revision: 1,
          fullName: "Synthetic Revised",
        });
        assert.equal(saved.status, 200, JSON.stringify(saved));
        assert.equal(
          (
            await request(staff, `/students/${student.id}`, "PATCH", {
              revision: 1,
              fullName: "Stale",
            })
          ).status,
          409,
        );
        const version = await prisma.submissionVersion.findFirst({
          where: { applicationId: first.id },
        });
        assert.equal(version.snapshot.student.fullName, "Synthetic Student");
        const original =
          await require("../src/modules/documents/document.service").replaceDocument(
            doc.id,
            tenant.id,
            staff.id,
            {
              path: `uploads/temp/${filename}`,
              originalname: filename,
              mimetype: "application/pdf",
              size: 25,
            },
          );
        assert.equal(original.previousDocumentId, doc.id);
        assert.equal(original.verificationStatus, "NONE");
        assert.equal(
          (await prisma.document.findUnique({ where: { id: doc.id } }))
            .isActive,
          false,
        );
        assert.ok(fs.existsSync(`uploads/temp/${filename}`));
      },
    );
    await t.test(
      "verified allocations, concurrency, reversal and currencies are coherent",
      async () => {
        const emgs = require("../src/modules/payments/emgsPayment.service");
        await prisma.applicationPaymentAccount.create({
          data: {
            tenantId: tenant.id,
            applicationId: first.id,
            studentId: student.id,
          },
        });
        const fee = await prisma.emgsFeeItem.create({
          data: {
            tenantId: tenant.id,
            applicationId: first.id,
            studentId: student.id,
            paymentAccountId: (
              await prisma.applicationPaymentAccount.findUnique({
                where: { applicationId: first.id },
              })
            ).id,
            description: "EMGS fee",
            amount: "100.00",
            currency: "MYR",
            destinationType: "TENANT_ACCOUNT",
            destinationAccountId: "test-account",
            destinationSnapshot: {},
            dueDate: new Date(),
            createdByUserId: admin.id,
          },
        });
        async function proof(
          amount,
          destinationType = "TENANT_ACCOUNT",
          currency = "MYR",
        ) {
          return prisma.emgsPaymentTransaction.create({
            data: {
              tenantId: tenant.id,
              applicationId: first.id,
              studentId: student.id,
              feeItemId: fee.id,
              amount,
              currency,
              paymentDate: new Date(),
              paymentMethod: "BANK_TRANSFER",
              paidBy: "STUDENT",
              destinationType,
              destinationAccountId: "test-account",
              destinationSnapshot: {},
              proofFileUrl: doc.fileUrl,
              submittedByUserId: staff.id,
            },
          });
        }
        const partial = await proof("40.00");
        await emgs.verify(partial.id, tenant.id, admin.id, {});
        assert.equal(
          (await emgs.summary(first.id, tenant.id)).totals[0].outstanding,
          "60.00",
        );
        const rest = await proof("60.00");
        const results = await Promise.allSettled([
          emgs.verify(rest.id, tenant.id, admin.id, {}),
          emgs.verify(rest.id, tenant.id, admin.id, {}),
        ]);
        assert.ok(results.some((r) => r.status === "fulfilled"));
        assert.equal(
          await prisma.emgsPaymentAllocation.count({
            where: { transactionId: rest.id },
          }),
          1,
        );
        assert.equal(
          (await emgs.summary(first.id, tenant.id)).totals[0].outstanding,
          "0.00",
        );
        await emgs.reverse(rest.id, tenant.id, admin.id, {
          reason: "Test reversal",
        });
        assert.equal(
          (await emgs.summary(first.id, tenant.id)).totals[0].outstanding,
          "60.00",
        );
        assert.ok(
          (await prisma.application.findUnique({ where: { id: first.id } }))
            .submittedAt,
        );
        assert.ok(
          await prisma.paymentWorkflowTask.findUnique({
            where: { id: `payment-exception:${rest.id}` },
          }),
        );
        const direct = await proof("25.00", "UNIVERSITY_ACCOUNT", "USD");
        await prisma.emgsPaymentTransaction.update({
          where: { id: direct.id },
          data: { status: "VERIFIED" },
        });
        const summary =
          await require("../src/modules/finance/finance.service").overview(
            admin,
            tenant.id,
          );
        assert.equal(
          summary.currencies.find((c) => c.currency === "MYR")
            .companyCollections,
          "40.00",
        );
        assert.equal(
          summary.currencies.find((c) => c.currency === "USD")
            .companyCollections,
          "0.00",
        );
        assert.equal(
          summary.currencies.find((c) => c.currency === "USD")
            .directUniversityPayments,
          "25.00",
        );
      },
    );
    await t.test(
      "new drafts have tasks, agency ownership is enforced and shared contacts stay reviewable",
      async () => {
        const created = await request(agentUser, "/students", "POST", {
          fullName: "Agency Draft",
          sourceType: "DIRECT_STUDENT",
          assignedStaffId: foreign.id,
        });
        assert.equal(created.status, 201, JSON.stringify(created));
        assert.equal(created.data.sourceAgentId, agent.id);
        assert.equal(created.data.assignedStaffId, null);
        assert.equal(
          await prisma.paymentWorkflowTask.count({
            where: { studentId: created.data.id },
          }),
          1,
        );
        const appDraft = await request(agentUser, "/applications", "POST", {
          studentId: created.data.id,
          universityId: uni.id,
          program: "Test programme",
        });
        assert.equal(appDraft.status, 201, JSON.stringify(appDraft));
        assert.equal(appDraft.data.agentId, null);
        assert.equal(appDraft.data.createdById, agentUser.id);
        assert.equal(
          await prisma.paymentWorkflowTask.count({
            where: { applicationId: appDraft.data.id },
          }),
          1,
        );
        const shared = await request(staff, "/students", "POST", {
          fullName: "Different identity",
          phone: student.phone,
          sourceType: "DIRECT_STUDENT",
        });
        assert.equal(shared.status, 201, JSON.stringify(shared));
        assert.equal(shared.data.possibleDuplicate, true);
      },
    );
    await t.test(
      "invoice line changes, issue, revisions and cancellation preserve authoritative fees",
      async () => {
        const service = require("../src/modules/invoices/invoice.service");
        const account = await prisma.paymentDestinationAccount.create({
          data: {
            tenantId: tenant.id,
            accountType: "TENANT_ACCOUNT",
            label: "Test bank",
            accountHolderName: "Test Company",
            bankName: "Test Bank",
            accountNumber: "TEST12345",
            maskedAccountNumber: "••••2345",
            currency: "MYR",
            createdByUserId: admin.id,
            updatedByUserId: admin.id,
          },
        });
        let draft = await service.createDraft(tenant.id, admin, {
          applicationId: second.id,
          destinationAccountId: account.id,
          amount: "100",
          currency: "MYR",
          dueDate: "2027-01-01",
          description: "Test fee",
        });
        draft = await service.updateInvoice(draft.id, tenant.id, admin, {
          updatedAt: draft.updatedAt,
          items: [
            { description: "First line", quantity: 2, unitPrice: "30.25" },
            { description: "Second line", quantity: 1, unitPrice: "10" },
          ],
          sstAmount: "1.50",
        });
        assert.equal(String(draft.grandTotal), "72");
        let fee = await prisma.paymentFeeSection.findUnique({
          where: { id: draft.paymentSectionId },
          include: { lines: true },
        });
        assert.equal(fee.status,"NOT_CONFIGURED","Drafts are not collectible obligations");
        assert.equal(fee.lines.reduce((n,l)=>n+Number(l.finalAmount),0),100,"Draft edits wait for finalization");
        const issued = await service.generateInvoice(
          draft.id,
          tenant.id,
          admin,
        );
        assert.ok(issued.pdfUrl);
        assert.equal(
          (await request(foreign, `/invoices/${issued.id}`)).status,
          404,
        );
        const invoicePdf = await fetch(
          base + `/invoices/${issued.id}/download`,
          {
            headers: {
              Authorization: `Bearer ${generateAccessToken({ id: admin.id })}`,
            },
          },
        );
        assert.equal(invoicePdf.status, 200);
        assert.match(
          Buffer.from(await invoicePdf.arrayBuffer())
            .subarray(0, 5)
            .toString(),
          /%PDF/,
        );
        let revision = await service.amendInvoice(issued.id, tenant.id, admin);
        revision = await service.updateInvoice(revision.id, tenant.id, admin, {
          updatedAt: revision.updatedAt,
          items: [{ description: "Revised", quantity: 1, unitPrice: "90" }],
          sstAmount: "0",
        });
        fee = await prisma.paymentFeeSection.findUnique({
          where: { id: draft.paymentSectionId },
          include: { lines: true },
        });
        assert.equal(
          fee.lines.reduce((n, l) => n + Number(l.finalAmount), 0),
          72,
          "Draft amendment cannot change issued obligation",
        );
        await service.generateInvoice(revision.id, tenant.id, admin);
        assert.equal(
          (await prisma.invoice.findUnique({ where: { id: issued.id } }))
            .status,
          "AMENDED",
        );
        assert.equal(
          String(
            (
              await prisma.paymentFeeLine.findFirst({
                where: { sectionId: draft.paymentSectionId },
              })
            ).finalAmount,
          ),
          "90",
        );
        await service.cancelInvoice(
          revision.id,
          tenant.id,
          admin,
          "Test cancellation",
        );
        assert.equal(
          (
            await prisma.paymentFeeSection.findUnique({
              where: { id: draft.paymentSectionId },
            })
          ).status,
          "CANCELLED",
        );
      },
    );

    await t.test(
      "EMGS invoice publication, private proof upload and cross-ledger deduplication",
      async () => {
        const emgs = require("../src/modules/payments/emgsPayment.service");
        const invoices = require("../src/modules/invoices/invoice.service");
        const app = await createApp();
        await prisma.application.update({
          where: { id: app.id },
          data: {
            offerLetterUrl: doc.fileUrl,
            admissionStage: "FULL_OFFER_ISSUED",
            status: "OFFER_LETTER_ISSUED",
          },
        });
        const account = await prisma.paymentDestinationAccount.findFirst({
          where: { tenantId: tenant.id },
        });
        const fee = await emgs.setup(app.id, tenant.id, admin.id, {
          amount: "10",
          currency: "MYR",
          dueDate: "2027-01-01",
          destinationAccountId: account.id,
          generateInvoice: true,
        });
        await emgs.amendFee(fee.id, tenant.id, admin.id, { amount: "12" });
        assert.equal(
          String(
            (await invoices.getInvoice(fee.invoice.id, tenant.id)).grandTotal,
          ),
          "12",
        );
        const upload = async (actor, path, fields) => {
          const form = new FormData();
          for (const [key, value] of Object.entries(fields))
            form.append(key, value);
          form.append(
            "file",
            new Blob([`%PDF-1.4\n% proof-${tag}`], { type: "application/pdf" }),
            "synthetic-proof.pdf",
          );
          const res = await fetch(base + path, {
            method: "POST",
            headers: {
              Authorization: `Bearer ${generateAccessToken({ id: actor.id })}`,
            },
            body: form,
          });
          return { status: res.status, ...(await res.json()) };
        };
        const input = {
          feeItemId: fee.id,
          amount: "12",
          currency: "MYR",
          paymentDate: "2026-10-01",
          transactionReference: `proof-${tag}`,
        };
        assert.equal(
          (
            await upload(
              foreign,
              `/emgs-payments/applications/${app.id}/proofs`,
              input,
            )
          ).status,
          404,
        );
        assert.equal(
          (
            await upload(
              stranger,
              `/emgs-payments/applications/${app.id}/proofs`,
              input,
            )
          ).status,
          404,
        );
        const proof = await upload(
          staff,
          `/emgs-payments/applications/${app.id}/proofs`,
          input,
        );
        assert.equal(proof.status, 201, JSON.stringify(proof));
        const section = await invoices.createDraft(tenant.id, admin, {
          applicationId: app.id,
          destinationAccountId: account.id,
          amount: "12",
          currency: "MYR",
          dueDate: "2027-01-01",
          description: "Separate fee",
        });
        const duplicate = await upload(
          staff,
          `/student-payments/sections/${section.paymentSectionId}/proofs`,
          {
            amount: "12",
            currency: "MYR",
            paymentDate: "2026-10-01",
            paymentMethod: "BANK_TRANSFER",
            paidBy: "STUDENT",
            transactionReference: `proof-${tag}`,
          },
        );
        assert.equal(duplicate.status, 409, JSON.stringify(duplicate));
        await emgs.verify(proof.data.id, tenant.id, admin.id, {});
        const issue = await request(
          admin,
          `/applications/${app.id}/issue-invoice`,
          "POST",
          {},
        );
        assert.equal(issue.status, 200, JSON.stringify(issue));
        assert.ok(issue.data.invoiceIssuedAt, "Invoice issuance is persisted even without a stage change");
        assert.equal(issue.data.status, "OFFER_LETTER_ISSUED", "Only actual EMGS submission starts processing");
        assert.equal((await request(admin, `/applications/${app.id}/issue-invoice`, "POST", {})).status, 400);
        let invoice = await invoices.getInvoice(fee.invoice.id, tenant.id);
        assert.ok(invoice.pdfUrl);
        assert.ok(invoice.invoiceNo);
        assert.equal(invoice.status, "PAID");
        assert.equal(
          issue.data.emgsSubmission,
          null,
          "Issuing invoice cannot fabricate actual EMGS submission",
        );
        await emgs.reverse(proof.data.id, tenant.id, admin.id, {
          reason: "Synthetic reversal",
        });
        invoice = await invoices.getInvoice(fee.invoice.id, tenant.id);
        assert.equal(invoice.status, "UNPAID");
      },
    );
    await t.test(
      "education and follow-up backfills are resumable without inventing history",
      async () => {
        await prisma.student.update({
          where: { id: otherStudent.id },
          data: {
            sscInstitution: "Legacy school",
            sscGrade: "A",
            sscYear: 2020,
            hasIELTS: true,
            ieltsScore: 6.5,
          },
        });
        const { execFileSync } = require("node:child_process");
        const run = (file) =>
          execFileSync(process.execPath, [file, "--apply"], {
            cwd: require("node:path").resolve(__dirname, ".."),
            env: process.env,
            encoding: "utf8",
          });
        run("scripts/backfill-education.js");
        run("scripts/backfill-education.js");
        assert.equal(
          await prisma.qualification.count({
            where: {
              studentId: otherStudent.id,
              legacyKey: `${otherStudent.id}:ssc`,
            },
          }),
          1,
        );
        assert.equal(
          await prisma.englishAttempt.count({
            where: {
              studentId: otherStudent.id,
              legacyKey: `${otherStudent.id}:IELTS`,
            },
          }),
          1,
        );
        assert.equal(
          (await prisma.student.findUnique({ where: { id: otherStudent.id } }))
            .sscInstitution,
          "Legacy school",
        );
        const legacyApp = await createApp();
        run("scripts/backfill-workspace-tasks.js");
        run("scripts/backfill-workspace-tasks.js");
        const tasks = await prisma.paymentWorkflowTask.findMany({
          where: { applicationId: legacyApp.id },
        });
        assert.equal(tasks.length, 1);
        assert.ok(tasks[0].ownerId);
        assert.ok(tasks[0].dueAt);
        assert.equal(
          await prisma.submissionVersion.count({
            where: { applicationId: legacyApp.id },
          }),
          0,
        );
        assert.equal(
          await prisma.communicationConsent.count({
            where: { recipientId: otherStudent.id },
          }),
          0,
        );
      },
    );
    await t.test(
      "consent and opt-out gate delivery; provider failure cannot undo a business change",
      async () => {
        await prisma.tenant.update({
          where: { id: tenant.id },
          data: { settings: { notificationMode: "PORTAL_EMAIL" } },
        });
        const worker = require("../src/modules/communications/events");
        const event = await prisma.notificationEvent.create({
          data: {
            tenantId: tenant.id,
            applicationId: first.id,
            eventKey: `${tag}:failure-test`,
            eventType: "APPLICATION_UPDATED",
            payload: {},
          },
        });
        const key = {
          tenantId: tenant.id,
          eventId: event.id,
          recipientId: staff.id,
          channel: "EMAIL",
        };
        let delivery = await prisma.notificationDelivery.create({ data: key });
        let calls = 0;
        await worker.processDeliveries(prisma, {
          email: async () => {
            calls++;
            return { id: "should-not-send" };
          },
        });
        assert.equal(calls, 0);
        assert.equal(
          (
            await prisma.notificationDelivery.findUnique({
              where: { id: delivery.id },
            })
          ).status,
          "SUPPRESSED",
        );
        await prisma.communicationConsent.create({
          data: {
            tenantId: tenant.id,
            recipientId: staff.id,
            recipientType: "USER",
            channel: "EMAIL",
            address: staff.email,
            categories: ["APPLICATION_UPDATES"],
            source: "INTEGRATION_FIXTURE",
            consentAt: new Date(),
            recordedById: staff.id,
          },
        });
        await prisma.notificationDelivery.update({
          where: { id: delivery.id },
          data: { status: "QUEUED" },
        });
        await worker.processDeliveries(prisma, {
          email: async () => {
            calls++;
            throw new Error("Synthetic provider failure");
          },
        });
        assert.equal(calls, 1);
        assert.ok(
          (await prisma.application.findUnique({ where: { id: first.id } }))
            .submittedAt,
        );
        assert.equal(
          (
            await prisma.notificationDelivery.findUnique({
              where: { id: delivery.id },
            })
          ).status,
          "NEEDS_REVIEW",
        );
        await prisma.communicationConsent.updateMany({
          where: { recipientId: staff.id },
          data: { optedOutAt: new Date() },
        });
        await prisma.notificationDelivery.update({
          where: { id: delivery.id },
          data: { status: "QUEUED", nextAttemptAt: new Date(0) },
        });
        await worker.processDeliveries(prisma, {
          email: async () => {
            calls++;
            return { id: "must-not-send" };
          },
        });
        assert.equal(calls, 1);
        assert.equal(
          (
            await prisma.notificationDelivery.findUnique({
              where: { id: delivery.id },
            })
          ).status,
          "SUPPRESSED",
        );
        let entered = 0,
          release;
        const gate = new Promise((r) => (release = r));
        const firstLock = worker.withLease(`test-lock:${tag}`, async () => {
          entered++;
          await gate;
        });
        while (!entered) await new Promise((r) => setTimeout(r, 10));
        const secondLock = await worker.withLease(
          `test-lock:${tag}`,
          async () => {
            entered++;
          },
        );
        assert.equal(secondLock.skipped, true);
        release();
        await firstLock;
        assert.equal(entered, 1);
      },
    );
    await t.test(
      "webhook signatures, duplicate receipts and out-of-order statuses are enforced over HTTP",
      async () => {
        process.env.WHATSAPP_APP_SECRET = "synthetic-app-secret";
        process.env.WHATSAPP_PHONE_NUMBER_ID = "test-number";
        const webhook = require("../src/routes/whatsapp-webhook.routes");
        const webhookApp = express();
        webhookApp.use(
          express.json({ verify: (req, res, buf) => (req.rawBody = buf) }),
        );
        webhookApp.use("/", webhook);
        webhookApp.use(require("../src/middleware/error.middleware"));
        const hookServer = webhookApp.listen(0, "127.0.0.1");
        await new Promise((r) => hookServer.once("listening", r));
        const url = `http://127.0.0.1:${hookServer.address().port}`;
        try {
          const event = await prisma.notificationEvent.create({
            data: {
              tenantId: tenant.id,
              applicationId: first.id,
              eventKey: `${tag}:webhook`,
              eventType: "APPLICATION_UPDATED",
              payload: {},
            },
          });
          const providerId = `synthetic-${tag}`;
          const delivery = await prisma.notificationDelivery.create({
            data: {
              tenantId: tenant.id,
              eventId: event.id,
              recipientId: staff.id,
              channel: "WHATSAPP",
              providerId,
              status: "ACCEPTED",
            },
          });
          const post = async (status, valid = true) => {
            const body = JSON.stringify({
              entry: [
                {
                  changes: [
                    {
                      value: {
                        metadata: { phone_number_id: "test-number" },
                        statuses: [{ id: providerId, status }],
                      },
                    },
                  ],
                },
              ],
            });
            const sig = require("crypto")
              .createHmac("sha256", process.env.WHATSAPP_APP_SECRET)
              .update(body)
              .digest("hex");
            return fetch(url, {
              method: "POST",
              headers: {
                "Content-Type": "application/json",
                "X-Hub-Signature-256": valid ? `sha256=${sig}` : "sha256=bad",
              },
              body,
            });
          };
          assert.equal((await post("read", false)).status, 403);
          assert.equal((await post("read")).status, 200);
          assert.equal((await post("read")).status, 200);
          assert.equal((await post("sent")).status, 200);
          assert.equal(
            (
              await prisma.notificationDelivery.findUnique({
                where: { id: delivery.id },
              })
            ).status,
            "READ",
          );
        } finally {
          hookServer.closeAllConnections();
          await new Promise((r) => hookServer.close(r));
        }
      },
    );
    await t.test(
      "socket rooms are derived from the authenticated user; arbitrary joins have no effect",
      async () => {
        const { Server } = require("socket.io");
        const {
          io: client,
        } = require("../../frontend/node_modules/socket.io-client");
        const http = require("http").createServer();
        const sockets = new Server(http);
        require("../src/security/socket").installSocketAuth(sockets);
        await new Promise((r) => http.listen(0, "127.0.0.1", r));
        const url = `http://127.0.0.1:${http.address().port}`;
        let socket;
        try {
          const invalid = client(url, { reconnection: false, timeout: 2000 });
          await new Promise((resolve, reject) => {
            invalid.once("connect", () =>
              reject(new Error("Unauthenticated connection accepted")),
            );
            invalid.once("connect_error", resolve);
          });
          invalid.disconnect();
          socket = client(url, {
            auth: { token: generateAccessToken({ id: staff.id }) },
            reconnection: false,
          });
          await new Promise((resolve, reject) => {
            socket.once("connect", resolve);
            socket.once("connect_error", reject);
          });
          socket.emit("join-tenant", other.id);
          socket.emit("join-application", first.id);
          await new Promise((r) => setTimeout(r, 25));
          const serverSocket = [...sockets.sockets.sockets.values()][0];
          assert.deepEqual(
            [...serverSocket.rooms].sort(),
            [serverSocket.id, `user:${staff.id}`].sort(),
          );
        } finally {
          socket?.disconnect();
          await new Promise((r) => sockets.close(r));
        }
      },
    );

    await t.test(
      "entitlement rules, exact payouts and reversals preserve company earnings",
      async () => {
        assert.equal((await request(staff, "/finance/overview")).status, 403);
        let rule = await request(admin, "/finance/rules", "POST", {
          universityId: uni.id,
          recipientType: "AGENT",
          calculationType: "PERCENTAGE",
          basisName: "Verified net tuition",
          rate: "10",
          currency: "MYR",
          milestone: "SUBMITTED_TO_UNIVERSITY",
        });
        assert.equal(rule.status, 201, JSON.stringify(rule));
        const input = {
          applicationId: first.id,
          ruleId: rule.data.id,
          basisAmount: "200",
          bonusAmount: "5",
          evidenceDocumentId: doc.id,
        };
        let entitlement = await request(
          admin,
          "/finance/entitlements",
          "POST",
          input,
        );
        assert.equal(entitlement.status, 201, JSON.stringify(entitlement));
        assert.equal(String(entitlement.data.agentCommission), "20");
        assert.equal(String(entitlement.data.bonusAmount), "5");
        assert.equal(
          (await request(admin, "/finance/entitlements", "POST", input)).data
            .id,
          entitlement.data.id,
        );
        const id = entitlement.data.id;
        const change = (status, extra = {}) =>
          request(admin, `/finance/entitlements/${id}`, "PATCH", {
            recipientType: "AGENT",
            status,
            reason: "Synthetic finance review",
            ...extra,
          });
        for (const stage of ["ELIGIBLE", "APPROVED", "SCHEDULED"])
          assert.equal((await change(stage)).status, 200);
        assert.equal((await change("PAID")).status, 422);
        const finance = require("../src/modules/finance/finance.service");
        const before = await finance.overview(admin, tenant.id);
        const payoutAccount = await prisma.companyCashAccount.create({data:{tenantId:tenant.id,name:'Synthetic payout bank',currency:'MYR'}});
        const movement = {
          accountId: payoutAccount.id,
          applicationId: first.id,
          entitlementId: id,
          kind: "COMMISSION_PAYOUT",
          amount: "25",
          currency: "MYR",
          evidenceDocumentId: doc.id,
          reference: `payout-${tag}`,
          reason: "Synthetic bank payout",
          occurredAt: new Date().toISOString(),
        };
        assert.equal(
          (
            await request(admin, "/finance/movements", "POST", {
              ...movement,
              amount: "24",
            })
          ).status,
          400,
        );
        const paid = await request(
          admin,
          "/finance/movements",
          "POST",
          movement,
        );
        assert.equal(paid.status, 201, JSON.stringify(paid));
        assert.equal(
          (await request(admin, "/finance/movements", "POST", movement)).status,
          409,
        );
        assert.equal(
          (await change("PAID", { payoutMovementId: paid.data.id })).status,
          200,
        );
        const after = await finance.overview(admin, tenant.id);
        assert.equal(
          after.currencies.find((v) => v.currency === "MYR").expenses,
          before.currencies.find((v) => v.currency === "MYR").expenses,
          "Payout cannot deduct approved expense twice",
        );
        const reversal = await request(admin, "/finance/movements", "POST", {
          ...movement,
          kind: "COMMISSION_PAYOUT_REVERSAL",
          reference: `reverse-${tag}`,
        });
        assert.equal(reversal.status, 201, JSON.stringify(reversal));
        assert.equal(
          (await change("REVERSED", { payoutMovementId: reversal.data.id }))
            .status,
          200,
        );
        const expense = await request(admin, "/finance/movements", "POST", {
          ...movement,
          entitlementId: undefined,
          kind: "EXPENSE",
          amount: "5",
          reference: `expense-${tag}`,
        });
        assert.equal(expense.status, 201);
        const reverse = await request(admin, "/finance/movements", "POST", {
          ...movement,
          entitlementId: undefined,
          kind: "REVERSAL",
          amount: "5",
          reference: `expense-reverse-${tag}`,
          reversesMovementId: expense.data.id,
        });
        assert.equal(reverse.status, 201, JSON.stringify(reverse));
        assert.equal(
          (await finance.earnings(agentUser, tenant.id)).currencies[0].paid,
          "0.00",
        );
      },
    );
    let offer;
    await t.test("awaiting offer letter preserves the accepted submission and requires a reviewer", async () => {
      const sent = await prisma.application.findUnique({ where: { id: first.id } });
      const action = { version: sent.admissionVersion, stage: "UNDER_UNIVERSITY_REVIEW" };
      const denied = await request(staff, `/workspace/applications/${first.id}/stage`, "POST", action);
      assert.equal(denied.status, 403);
      const awaiting = await request(admin, `/workspace/applications/${first.id}/stage`, "POST", action);
      assert.equal(awaiting.status, 200, JSON.stringify(awaiting));
      assert.equal(awaiting.data.status, "AWAITING_OFFER_LETTER");
      assert.equal(awaiting.data.admissionStage, "UNDER_UNIVERSITY_REVIEW");
      assert.equal(awaiting.data.submittedAt, sent.submittedAt.toISOString());
      assert.equal(awaiting.data.isAccepted, true);
      assert.equal(await prisma.submissionVersion.count({ where: { applicationId: first.id } }), 1);
    });
    await t.test("simple lifecycle: case owners submit, admin accepts and controls EMGS milestones", async () => {
      let row;
      for (const actor of [admin, staff, agentUser]) {
        const result = await request(actor, "/applications", "POST", { studentId: student.id, universityId: uni.id, program: "Lifecycle course", submitForReview: true });
        assert.equal(result.status, 201, JSON.stringify(result));
        assert.equal(result.data.status, "SUBMITTED");
        assert.equal(result.data.admissionStage, "INTERNAL_REVIEW");
        assert.equal(result.data.requirementVersionId, null);
        assert.equal(result.data.isAccepted, false);
        assert.equal(result.data.submittedAt, null, "University submission is not fabricated by initial submission");
        row = result.data;
      }
      const move = (actor, stage, extra = {}) => request(actor, `/workspace/applications/${row.id}/stage`, "POST", { stage, version: row.admissionVersion, ...extra });
      for (const actor of [staff, agentUser]) assert.equal((await move(actor, "READY_TO_SUBMIT", { reviewConfirmed: true })).status, 403);
      assert.equal((await move(admin, "READY_TO_SUBMIT")).status, 422);
      let result = await move(admin, "READY_TO_SUBMIT", { reviewConfirmed: true });
      assert.equal(result.status, 200, JSON.stringify(result)); row = result.data;
      assert.equal(row.status, "ACCEPTED");
      assert.equal(row.acceptedById, admin.id);
      assert.equal((await move(admin, "FULL_OFFER_ISSUED")).status, 409);
      const evidence = await prisma.document.create({ data: { tenantId: tenant.id, studentId: student.id, applicationId: row.id, type: "OFFER_LETTER", originalName: "lifecycle-offer.pdf", fileName: "lifecycle-offer.pdf", fileUrl: doc.fileUrl, mimeType: "application/pdf", uploadedById: admin.id } });
      assert.equal((await move(admin, "SUBMITTED_TO_UNIVERSITY", { evidenceDocumentId: doc.id })).status, 400, "Optional attachments still belong to this application");
      result = await move(admin, "SUBMITTED_TO_UNIVERSITY");
      assert.equal(result.status, 200, JSON.stringify(result)); row = result.data;
      assert.equal(row.status, "AWAITING_OFFER_LETTER");
      const sent = await prisma.submissionVersion.findFirst({ where: { applicationId: row.id } });
      assert.equal(sent.evidenceDocumentId, null);
      assert.equal(sent.reference, null);
      assert.equal(sent.recordedById, admin.id);
      assert.ok(sent.submittedAt);
      assert.equal((await move(admin, "FULL_OFFER_ISSUED")).status, 400, "The offer letter itself is still required");
      result = await move(admin, "FULL_OFFER_ISSUED", { evidenceDocumentId: evidence.id });
      assert.equal(result.status, 200, JSON.stringify(result)); row = result.data;
      const submission = {};
      assert.equal((await request(admin, `/workspace/applications/${row.id}/emgs-submission`, "POST", submission)).status, 422, "Uncleared EMGS payment blocks processing");
      await prisma.application.update({ where: { id: row.id }, data: { emgsPaymentStatus: "NOT_REQUIRED" } });
      result = await request(admin, `/workspace/applications/${row.id}/emgs-submission`, "POST", submission);
      assert.equal(result.status, 200, JSON.stringify(result));
      assert.equal(result.data.emgsSubmission.reference, null);
      assert.equal(result.data.emgsSubmission.evidenceDocumentId, null);
      assert.equal(result.data.emgsSubmission.recordedById, admin.id);
      assert.equal((await request(staff, `/applications/${row.id}/emgs`, "PATCH", { percentage: 35 })).status, 403);
      assert.equal((await request(admin, `/applications/${row.id}/emgs`, "PATCH", { percentage: 35, evidenceDocumentId: doc.id })).status, 400);
      const progress = percentage => request(admin, `/applications/${row.id}/emgs`, "PATCH", { percentage });
      assert.equal((await progress(80)).status, 200, "Admin can select any EMGS milestone");
      assert.equal((await progress(100)).status, 200, "Admin can mark EMGS complete");
      await prisma.application.update({ where: { id: row.id }, data: { emgsPercentage: 75 } });
      result = await progress(70); assert.equal(result.status, 200, "Legacy progress can be reconciled to an official milestone: " + JSON.stringify(result));
      assert.equal(result.data.postEvalStatus, "AWAITING_EVISA");
      const update = await prisma.activityLog.findFirst({ where: { entityId: row.id, action: "EMGS_PROGRESS_RECORDED" }, orderBy: { createdAt: "desc" } });
      assert.equal(update.userId, admin.id);
      assert.equal(update.newValue.evidenceDocumentId, null);
      assert.equal(update.newValue.percentage, 70);
      const arrival = status => request(admin, `/applications/${row.id}/post-eval`, "PATCH", { status });
      assert.equal((await arrival("EVISA_APPROVED")).status, 400, "Approval letters are required");
      await prisma.application.update({ where: { id: row.id }, data: { emgsApprovalUrl: evidence.fileUrl, evalApprovalUrl: evidence.fileUrl, evisaUrl: evidence.fileUrl, flightTicketUrl: evidence.fileUrl, tuitionVerificationStatus: "VERIFIED", arrivalDate: new Date() } });
      assert.equal((await arrival("ARRIVAL_COMPLETED")).status, 409, "Do not skip visa confirmation");
      assert.equal((await arrival("EVISA_APPROVED")).status, 200);
      assert.equal((await arrival("UNDER_ARRIVAL")).status, 200);
      assert.equal((await arrival("ARRIVAL_COMPLETED")).status, 200);
      const registered = await request(admin, `/workspace/applications/${row.id}/registration`, "POST", {});
      assert.equal(registered.status, 200, JSON.stringify(registered));
      assert.equal(registered.data.registrationRecord.evidenceDocumentId, null);
      assert.equal((await progress(80)).status, 200);
      assert.equal((await progress(35)).status, 200, "Admin can correct progress backwards with history");
      result = await progress(100); assert.equal(result.status, 200, JSON.stringify(result));
      assert.equal(result.data.status, "COMPLETED");
      assert.equal(result.data.postEvalStatus, "ARRIVAL_COMPLETED");
      assert.ok(await prisma.statusHistory.count({ where: { applicationId: row.id, toStatus: "ACCEPTED" } }));
    });
    await t.test("admins can jump to every workflow step and reopen without changing saved financial or document records", async () => {
      let row = await createApp();
      row = await prisma.application.update({ where: { id: row.id }, data: { offerLetterUrl: '/saved-offer.pdf', paymentProofUrl: '/saved-payment.pdf', emgsPaymentStatus: 'FULLY_PAID', paymentVerifiedAt: new Date(), emgsPercentage: 35, invoiceIssuedAt: new Date(), emgsSubmission: { reference: 'KEEP-EMGS', recordedById: admin.id }, registrationRecord: { reference: 'KEEP-REGISTRATION' } } });
      const saved = { offerLetterUrl: row.offerLetterUrl, paymentProofUrl: row.paymentProofUrl, emgsPaymentStatus: row.emgsPaymentStatus, paymentVerifiedAt: row.paymentVerifiedAt.toISOString(), invoiceIssuedAt: row.invoiceIssuedAt.toISOString(), emgsSubmission: row.emgsSubmission, registrationRecord: row.registrationRecord };
      const path = `/workspace/applications/${row.id}/workflow-stage`;
      for (const actor of [staff, agentUser]) assert.equal((await request(actor, path, 'POST', { stage: 'COMPLETED', version: row.admissionVersion })).status, 403);
      assert.equal((await request(foreign, path, 'POST', { stage: 'COMPLETED', version: row.admissionVersion })).status, 404);
      assert.equal((await request(admin, path, 'POST', { stage: '__proto__', version: row.admissionVersion })).status, 400);
      const stages = Object.keys(require('../src/modules/workspace/workflowStage').stages);
      for (const stage of ['COMPLETED', 'INTERNAL_REVIEW', ...stages, 'EMGS_PROCESSING']) {
        const previousVersion = row.admissionVersion;
        const result = await request(admin, path, 'POST', { stage, version: previousVersion });
        assert.equal(result.status, 200, JSON.stringify(result)); row = result.data;
        assert.equal(row.workflowStage, stage);
        for (const [key, value] of Object.entries(saved)) assert.deepEqual(row[key], value, `${stage} preserves ${key}`);
        assert.equal(row.completedAt !== null, stage === 'COMPLETED');
        assert.equal((await request(admin, path, 'POST', { stage: 'DRAFT', version: previousVersion })).status, 409, 'Stale updates cannot overwrite a newer step');
      }
      const changes = await prisma.activityLog.findMany({ where: { entityId: row.id, action: 'WORKFLOW_STAGE_CHANGED' } });
      assert.equal(changes.length, stages.length + 3);
      assert.ok(changes.every(change => change.userId === admin.id && change.oldValue.stage && change.newValue.stage));
      const progress = await request(admin, `/applications/${row.id}/emgs`, 'PATCH', { percentage: 5 });
      assert.equal(progress.status, 200, JSON.stringify(progress));
      assert.equal(progress.data.workflowStage, 'EMGS_PROCESSING');
      assert.equal(progress.data.completedAt, null);
      const correction = await prisma.activityLog.findFirst({ where: { entityId: row.id, action: 'EMGS_PROGRESS_RECORDED' }, orderBy: { createdAt: 'desc' } });
      assert.equal(correction.newValue.previousPercentage, 100);
      assert.equal(correction.newValue.percentage, 5);
      // A direct jump starts a fresh EMGS record without manufacturing payment verification.
      const fresh = await createApp();
      const jump = await request(admin, `/workspace/applications/${fresh.id}/workflow-stage`, 'POST', { stage: 'UNDER_ARRIVAL', version: fresh.admissionVersion });
      assert.equal(jump.status, 200, JSON.stringify(jump));
      assert.equal(jump.data.emgsSubmission.recordedById, admin.id);
      assert.equal(jump.data.emgsPaymentStatus, 'NOT_CONFIGURED');
      assert.equal(jump.data.paymentVerifiedAt, null);
      assert.equal(jump.data.offerLetterUrl, null);
      assert.equal(jump.data.postEvalStatus, 'UNDER_ARRIVAL');
    });
    await t.test(
      "university offer queues the approved attachment template and rechecks sharing",
      async () => {
        offer = await prisma.document.create({
          data: {
            tenantId: tenant.id,
            studentId: student.id,
            applicationId: first.id,
            type: "OFFER_LETTER",
            status: "UPLOADED",
            originalName: "synthetic-offer.pdf",
            fileName: "synthetic-offer.pdf",
            fileUrl: doc.fileUrl,
            mimeType: "application/pdf",
            uploadedById: admin.id,
          },
        });
        let current = await prisma.application.findUnique({
          where: { id: first.id },
        });
        const result = await request(
          admin,
          `/workspace/applications/${first.id}/stage`,
          "POST",
          {
            version: current.admissionVersion,
            stage: "FULL_OFFER_ISSUED",
            reference: "TEST-OFFER",
            evidenceDocumentId: offer.id,
          },
        );
        assert.equal(result.status, 200, JSON.stringify(result));
        const event = await prisma.notificationEvent.findFirst({
          where: {
            applicationId: first.id,
            eventType: "OFFER_LETTER_RECEIVED",
          },
        });
        assert.ok(event);
        await prisma.communicationConsent.create({
          data: {
            tenantId: tenant.id,
            recipientId: student.id,
            recipientType: "STUDENT",
            channel: "EMAIL",
            address: student.email,
            categories: ["APPLICATION_UPDATES"],
            source: "SYNTHETIC_SIGNED_FORM",
            consentAt: new Date(),
            recordedById: admin.id,
          },
        });
        const events = require("../src/modules/communications/events");
        for (let i = 0; i < 100; i++) {
          await events.processEvents();
          if (
            (
              await prisma.notificationEvent.findUnique({
                where: { id: event.id },
              })
            ).status === "COMPLETED"
          )
            break;
        }
        const delivered = [];
        const send = async (payload) => {
          if (payload.subject.startsWith("Notification: Offer Letter Received"))
            delivered.push(payload);
          return { id: `test-mail-${randomUUID()}` };
        };
        for (let i = 0; i < 100; i++) {
          await events.processDeliveries(prisma, { email: send });
          if (
            !(await prisma.notificationDelivery.count({
              where: { eventId: event.id, status: "QUEUED" },
            }))
          )
            break;
        }
        assert.equal(delivered.length, 1);
        assert.equal(delivered[0].to, student.email);
        assert.match(
          delivered[0].text,
          /The official Offer Letter is also attached to this email\./,
        );
        assert.match(delivered[0].html, /Dear <strong>Synthetic Revised/);
        assert.equal(
          delivered[0].attachments[0].content.subarray(0, 5).toString(),
          "%PDF-",
        );
        const delivery = await prisma.notificationDelivery.findFirst({
          where: {
            eventId: event.id,
            recipientId: student.id,
            channel: "EMAIL",
          },
        });
        assert.equal(delivery.status, "ACCEPTED");
        await prisma.notificationDelivery.update({
          where: { id: delivery.id },
          data: { status: "QUEUED" },
        });
        await prisma.tenant.update({
          where: { id: tenant.id },
          data: { settings: { notificationMode: "PORTAL" } },
        });
        await events.processDeliveries(prisma, { email: send });
        assert.equal(delivered.length, 1);
        assert.equal(
          (
            await prisma.notificationDelivery.findUnique({
              where: { id: delivery.id },
            })
          ).status,
          "SUPPRESSED",
        );
      },
    );
    await t.test(
      "EMGS submission policy, evidence, duplicate progress and historical export work independently",
      async () => {
        const payload = {
          reference: "TEST-EMGS",
          source: "Official EMGS portal",
          submittedAt: new Date().toISOString(),
          evidenceDocumentId: offer.id,
        };
        assert.equal(
          (
            await request(
              staff,
              `/workspace/applications/${first.id}/emgs-submission`,
              "POST",
              payload,
            )
          ).status,
          403,
        );
        assert.equal(
          (
            await request(
              admin,
              `/workspace/applications/${first.id}/emgs-submission`,
              "POST",
              payload,
            )
          ).status,
          422,
        );
        await prisma.tenant.update({
          where: { id: tenant.id },
          data: {
            settings: {
              notificationMode: "PORTAL",
              emgsPaymentTiming: "BEFORE_ARRIVAL",
            },
          },
        });
        const result = await request(
          admin,
          `/workspace/applications/${first.id}/emgs-submission`,
          "POST",
          payload,
        );
        assert.equal(result.status, 200, JSON.stringify(result));
        assert.equal(result.data.emgsSubmission.reference, "TEST-EMGS");
        assert.equal(
          (
            await request(
              admin,
              `/workspace/applications/${first.id}/emgs-submission`,
              "POST",
              payload,
            )
          ).status,
          409,
        );
        const progress = {
          percentage: 70,
          source: "Official portal check",
          evidenceDocumentId: offer.id,
        };
        assert.equal(
          (
            await request(
              admin,
              `/applications/${first.id}/emgs`,
              "PATCH",
              progress,
            )
          ).status,
          200,
        );
        const count = await prisma.notificationEvent.count({
          where: { applicationId: first.id },
        });
        assert.equal(
          (
            await request(
              admin,
              `/applications/${first.id}/emgs`,
              "PATCH",
              progress,
            )
          ).status,
          200,
        );
        assert.equal(
          await prisma.notificationEvent.count({
            where: { applicationId: first.id },
          }),
          count,
        );
        assert.equal(
          (
            await request(
              admin,
              `/workspace/applications/${first.id}/registration`,
              "POST",
              { reference: "TEST-REGISTRATION", evidenceDocumentId: offer.id },
            )
          ).status,
          422,
        );
        await prisma.application.update({
          where: { id: first.id },
          data: {
            evisaUrl: offer.fileUrl,
            flightTicketUrl: offer.fileUrl,
            tuitionVerificationStatus: "VERIFIED",
          },
        });
        assert.equal(
          (
            await request(
              admin,
              `/applications/${first.id}/post-eval`,
              "PATCH",
              { status: "ARRIVAL_COMPLETED" },
            )
          ).status,
          422,
        );
        const pack = await fetch(
          base + `/workspace/applications/${first.id}/versions/1/pack`,
          {
            headers: {
              Authorization: `Bearer ${generateAccessToken({ id: admin.id })}`,
            },
          },
        );
        assert.equal(pack.status, 200);
        const bytes = Buffer.from(await pack.arrayBuffer());
        assert.equal(bytes.subarray(0, 2).toString(), "PK");
        assert.ok(bytes.includes(Buffer.from("Synthetic Student")));
        assert.ok(
          bytes.includes(Buffer.from("%PDF-")),
          "Historic export still includes superseded bytes",
        );
      },
    );
    await t.test(
      "malformed outbox events retry with a bound without blocking healthy events",
      async () => {
        const events = require("../src/modules/communications/events");
        const poison = await prisma.notificationEvent.create({
          data: {
            tenantId: tenant.id,
            applicationId: first.id,
            eventKey: `${tag}:poison`,
            eventType: "APPLICATION_UPDATED",
            payload: require("@prisma/client").Prisma.JsonNull,
          },
        });
        const good = await prisma.notificationEvent.create({
          data: {
            tenantId: tenant.id,
            applicationId: first.id,
            eventKey: `${tag}:healthy`,
            eventType: "APPLICATION_UPDATED",
            payload: { status: "EMGS_PROCESSING" },
          },
        });
        await events.processEvents();
        assert.equal(
          (
            await prisma.notificationEvent.findUnique({
              where: { id: poison.id },
            })
          ).attempts,
          1,
        );
        assert.equal(
          (
            await prisma.notificationEvent.findUnique({
              where: { id: good.id },
            })
          ).status,
          "COMPLETED",
        );
        await prisma.notificationEvent.update({
          where: { id: poison.id },
          data: { attempts: 4, availableAt: new Date(0) },
        });
        await events.processEvents();
        assert.equal(
          (
            await prisma.notificationEvent.findUnique({
              where: { id: poison.id },
            })
          ).status,
          "FAILED",
        );
      },
    );
    await t.test('personal earnings totals include later pages without exposing case data',async()=>{
      await prisma.staffIncentive.createMany({data:Array.from({length:25},()=>({tenantId:tenant.id,studentId:student.id,applicationId:first.id,staffUserId:staff.id,incentiveAmount:'2',currency:'MYR',eligibilityMilestone:'FULL_OFFER_ISSUED',status:'PENDING',createdByUserId:admin.id}))});
      const firstPage=await request(staff,'/finance/mine?page=1');const secondPage=await request(staff,'/finance/mine?page=2');
      assert.equal(firstPage.data.rows.length,20);assert.equal(secondPage.data.rows.length,5);assert.deepEqual(firstPage.data.currencies,secondPage.data.currencies);assert.equal(secondPage.data.currencies[0].pending,'50.00');assert.equal(secondPage.data.total,25);
      assert.ok(secondPage.data.rows.every(r=>!('studentId' in r)&&!('applicationId' in r)));assert.equal((await request(stranger,'/finance/mine')).data.total,0);
    });
    await t.test(
      "outbox retries do not duplicate notifications and attribution survives reassignment",
      async () => {
        const events = require("../src/modules/communications/events");
        await events.processEvents();
        const count = await prisma.notification.count({
          where: { tenantId: tenant.id },
        });
        await events.processEvents();
        assert.equal(
          await prisma.notification.count({ where: { tenantId: tenant.id } }),
          count,
        );
        const commission = await prisma.agentCommission.create({
          data: {
            tenantId: tenant.id,
            studentId: student.id,
            applicationId: first.id,
            agentId: agent.id,
            commissionType: "CLAIMABLE",
            agentCommission: "50",
            currency: "MYR",
            status: "APPROVED",
            createdByUserId: admin.id,
          },
        });
        await prisma.student.update({
          where: { id: student.id },
          data: { sourceAgentId: null, sourceType: "DIRECT_STUDENT" },
        });
        const mine =
          await require("../src/modules/finance/finance.service").earnings(
            agentUser,
            tenant.id,
          );
        assert.equal(mine.currencies[0].pending, "50.00");
        assert.ok(mine.rows.some((r) => r.id === commission.id));
        assert.ok(!("studentId" in mine.rows[0]));
        assert.equal(
          (await request(agentUser, `/students/${student.id}`)).status,
          404,
        );
      },
    );
  },
);
