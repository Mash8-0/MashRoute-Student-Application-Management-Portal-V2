const test = require("node:test");
const assert = require("node:assert/strict");
const { randomUUID } = require("crypto");
test(
  "six-step student profile HTTP and persistence",
  { skip: process.env.MASHROUTE_PROFILE_INTEGRATION !== "1", timeout: 120000 },
  async (t) => {
    assert.match(
      process.env.DATABASE_URL,
      /127\.0\.0\.1:55439\/mashroute_test/,
    );
    process.env.JWT_SECRET = "profile-integration-only";
    process.env.NODE_ENV = "test";
    process.env.USE_LOCAL_STORAGE = "true";
    const db = require("../src/config/database"),
      express = require("express"),
      app = express();
    app.use(express.json());
    app.use("/api/v1", require("../src/routes"));
    app.use(require("../src/middleware/error.middleware"));
    const server = app.listen(0, "127.0.0.1");
    await new Promise((r) => server.once("listening", r));
    const base = `http://127.0.0.1:${server.address().port}/api/v1`;
    t.after(async () => {
      server.closeAllConnections();
      await new Promise((r) => server.close(r));
      await db.$disconnect();
    });
    const { generateAccessToken } = require("../src/utils/tokenUtils");
    const tenant = await db.tenant.create({
      data: {
        name: "Six Step Test",
        slug: "profile-" + randomUUID(),
        email: randomUUID() + "@example.invalid",
        status: "ACTIVE",
        maxStudents: 500,
      },
    });
    async function makeUser(role) {
      return db.user.create({
        data: {
          tenantId: tenant.id,
          role,
          email: randomUUID() + "@example.invalid",
          password: "unused",
          firstName: "Profile",
          lastName: "Test",
          isActive: true,
        },
      });
    }
    const admin = await makeUser("TENANT_ADMIN"),
      staff = await makeUser("STAFF"),
      stranger = await makeUser("STAFF"),
      agentUser = await makeUser("REGISTERED_AGENT");
    const agency = await db.agent.create({
      data: {
        tenantId: tenant.id,
        type: "REGISTERED_AGENT",
        displayName: "Profile agency",
        linkedUserId: agentUser.id,
        createdByUserId: admin.id,
      },
    });
    async function req(actor, path, method = "GET", body) {
      const res = await fetch(base + path, {
        method,
        headers: {
          Authorization: `Bearer ${generateAccessToken({ id: actor.id })}`,
          ...(!(body instanceof FormData)
            ? { "Content-Type": "application/json" }
            : {}),
        },
        ...(body
          ? { body: body instanceof FormData ? body : JSON.stringify(body) }
          : {}),
      });
      return { status: res.status, ...(await res.json()) };
    }
    let s, q1, q2, english;
    const studentPath = () => `/students/${s.id}`;
    const education = (kind) => `/workspace/students/${s.id}/${kind}`;
    await t.test(
      "create retries return one student and historical fields survive patches",
      async () => {
        const payload = {
          fullName: "Synthetic Profile Student",
          sourceType: "REGISTERED_AGENT",
          sourceAgentId: agency.id,
          assignedStaffId: staff.id,
          creationKey: randomUUID(),
          email: "profile@example.invalid",
          phone: "+60123456789",
        };
        const [a, b] = await Promise.all([
          req(admin, "/students", "POST", payload),
          req(admin, "/students", "POST", payload),
        ]);
        assert.equal(a.status, 201, JSON.stringify(a));
        assert.equal(a.data.id, b.data.id);
        s = a.data;
        const replay = await req(admin, "/students", "POST", payload);
        assert.equal(replay.status, 201, JSON.stringify(replay));
        assert.equal(replay.data.id, s.id);
        await db.student.update({
          where: { id: s.id },
          data: {
            profile: {
              fundingSource: "Historical funding",
              guardianName: "Guardian",
              passportExpiresAt: "2020-01-01",
            },
            sponsorName: "Historic Sponsor",
          },
        });
        const saved = await req(staff, studentPath(), "PATCH", {
          revision: s.revision,
          givenName: "Single",
          surname: "",
          profile: { formStep: 1 },
        });
        assert.equal(saved.status, 200, JSON.stringify(saved));
        s = saved.data;
        assert.equal(s.fullName, payload.fullName);
        assert.equal(s.profile.fundingSource, "Historical funding");
        assert.equal(s.sponsorName, "Historic Sponsor");
      },
    );
    await t.test(
      "all company relationships persist without role or case access changes",
      async () => {
        for (const relation of [
          "STAFF",
          "AGENT",
          "REFERRAL_PARTNER",
          "PARTNER",
        ]) {
          const r = await req(staff, studentPath(), "PATCH", {
            revision: s.revision,
            companyRelationship: relation,
          });
          assert.equal(r.status, 200, JSON.stringify(r));
          s = r.data;
          assert.equal(
            (await req(staff, studentPath())).data.companyRelationship,
            relation,
          );
          assert.equal((await req(stranger, studentPath())).status, 404);
          assert.equal((await req(agentUser, studentPath())).status, 200);
        }
        assert.equal(
          (await db.user.findUnique({ where: { id: staff.id } })).role,
          "STAFF",
        );
        assert.equal(
          (
            await req(staff, studentPath(), "PATCH", {
              revision: s.revision,
              companyRelationship: "OWNER",
            })
          ).status,
          400,
        );
      },
    );
    await t.test(
      "dates, canonical contacts, normalized passports and single names validate",
      async () => {
        const r = await req(staff, studentPath(), "PATCH", {
          revision: s.revision,
          email: "new@example.invalid",
          phone: "+60 12-345 6789",
          whatsapp: "+60198765432",
          dateOfBirth: "2000-02-29",
          givenName: "Single",
          surname: "",
          passportNumber: "AB-123 45",
          profile: {
            passportIssuedAt: "2020-01-01",
            passportExpiresAt: "2030-01-02",
          },
        });
        assert.equal(r.status, 200, JSON.stringify(r));
        s = r.data;
        assert.equal(s.phone, "+60123456789");
        assert.equal(s.passportNumber, "AB-123 45");
        assert.equal(s.passportNumberNormalized, "AB12345");
        assert.equal(s.dateOfBirth.slice(0, 10), "2000-02-29");
        assert.equal(s.fullName, "Synthetic Profile Student");
        for (const body of [
          { dateOfBirth: "2099-01-01" },
          { profile: { passportIssuedAt: "2099-01-01" } },
          {
            profile: {
              passportIssuedAt: "2020-02-02",
              passportExpiresAt: "2020-01-01",
            },
          },
          { guardianContact: { email: "invalid" } },
          { guardianContact: { whatsapp: "123" } },
        ])
          assert.equal(
            (
              await req(staff, studentPath(), "PATCH", {
                revision: s.revision,
                ...body,
              })
            ).status,
            400,
          );
        const duplicate = await req(admin, "/students", "POST", {
          fullName: "Other name",
          sourceType: "DIRECT_STUDENT",
          passportNumber: "ab12345",
        });
        assert.equal(duplicate.status, 409);
        const renewed = await req(staff, studentPath(), "PATCH", {
          revision: s.revision,
          passportNumber: "NEW-123",
        });
        assert.equal(renewed.status, 200);
        s = renewed.data;
        assert.equal(s.passportHistory[0].number, "AB-123 45");
      },
    );
    await t.test(
      "cascades, manual fallback, inherited chains and unlinking persist",
      async () => {
        const countries = await req(staff, "/students/locations");
        assert.ok(countries.data.items.some((c) => c.value === "MY"));
        const regions = await req(
          staff,
          "/students/locations?kind=regions&country=MY",
        );
        const region = regions.data.items[0];
        const cityRes = await req(
          staff,
          `/students/locations?kind=cities&country=MY&region=${region.value}`,
        );
        const city = cityRes.data.items[0];
        let r = await req(staff, studentPath(), "PATCH", {
          revision: s.revision,
          addresses: {
            studentCurrent: {
              countryCode: "MY",
              regionCode: region.value,
              cityId: city?.value,
              line1: "First line",
              postcode: "50000",
            },
          },
          addressLinks: {
            studentPermanent: true,
            guardianCurrent: true,
            guardianPermanent: true,
          },
          guardianContact: {
            email: "guardian@example.invalid",
            phone: "+601112345678",
          },
        });
        assert.equal(r.status, 200, JSON.stringify(r));
        s = r.data;
        assert.equal(s.addresses.guardianPermanent.line1, "First line");
        assert.equal(s.address, "First line");
        assert.equal(s.country, "Malaysia");
        assert.equal(s.guardianContact.email, "guardian@example.invalid");
        r = await req(staff, studentPath(), "PATCH", {
          revision: s.revision,
          addresses: {
            studentCurrent: {
              ...s.addresses.studentCurrent,
              countryCode: "BD",
              line1: "Second line",
            },
          },
        });
        assert.equal(r.status, 200, JSON.stringify(r));
        s = r.data;
        assert.equal(s.addresses.studentCurrent.regionCode, null);
        assert.equal(s.addresses.studentCurrent.cityId, null);
        assert.equal(s.addresses.guardianPermanent.line1, "Second line");
        assert.equal(s.phone, "+60123456789");
        r = await req(staff, studentPath(), "PATCH", {
          revision: s.revision,
          addressLinks: { studentPermanent: false },
          addresses: {
            studentCurrent: {
              countryCode: "BD",
              manualRegion: true,
              regionName: "Original unmapped region",
              manualCity: true,
              cityName: "Original unmapped city",
              line1: "Third line",
            },
          },
        });
        assert.equal(r.status, 200, JSON.stringify(r));
        s = r.data;
        assert.equal(s.addresses.studentPermanent.line1, "Second line");
        assert.equal(s.addresses.guardianPermanent.line1, "Third line");
        assert.equal(
          s.addresses.studentCurrent.regionName,
          "Original unmapped region",
        );
        assert.equal(
          (
            await req(staff, studentPath(), "PATCH", {
              revision: s.revision,
              addressLinks: { studentCurrent: "guardianPermanent" },
            })
          ).status,
          400,
        );
      },
    );
    await t.test(
      "repeatable academic records validate, retry safely, edit independently and archive with references",
      async () => {
        const body = {
          requestKey: randomUUID(),
          level: "BACHELOR",
          institution: "Synthetic University",
          countryCode: "MY",
          result: "3.875",
          gradingScale: "CGPA_4",
          completionYear: 2020,
        };
        const [a, b] = await Promise.all([
          req(staff, education("qualifications"), "POST", body),
          req(staff, education("qualifications"), "POST", body),
        ]);
        assert.equal(a.status, 200, JSON.stringify(a));
        assert.equal(a.data.id, b.data.id);
        q1 = a.data;
        let r = await req(staff, education("qualifications"), "POST", {
          ...body,
          requestKey: randomUUID(),
          level: "A_LEVEL",
          institution: "Synthetic School",
          result: "A* A B",
          gradingScale: "",
          completionYear: 2016,
        });
        assert.equal(r.status, 200, JSON.stringify(r));
        q2 = r.data;
        r = await req(staff, education("qualifications"), "POST", {
          ...q1,
          institution: "Updated University",
        });
        assert.equal(r.status, 200);
        q1 = r.data;
        assert.equal(
          (await db.qualification.findUnique({ where: { id: q2.id } }))
            .institution,
          "Synthetic School",
        );
        for (const invalid of [
          { result: "4.01" },
          { result: "-1" },
          { completionYear: 2099 },
        ])
          assert.equal(
            (
              await req(staff, education("qualifications"), "POST", {
                ...body,
                ...invalid,
                requestKey: randomUUID(),
              })
            ).status,
            400,
          );
        const dup = await req(staff, education("qualifications"), "POST", {
          ...body,
          institution: "Updated University",
          requestKey: randomUUID(),
        });
        assert.equal(dup.status, 200);
        assert.ok(dup.data.duplicateWarning);
        assert.equal(
          (await req(stranger, education("qualifications"), "POST", body))
            .status,
          404,
        );
        assert.equal(
          (
            await req(
              staff,
              education("qualifications") + "/" + q2.id,
              "DELETE",
              { version: q2.version },
            )
          ).status,
          200,
        );
        assert.ok(
          (await db.qualification.findUnique({ where: { id: q2.id } }))
            .archivedAt,
        );
        assert.equal(
          (
            await req(staff, `/workspace/students/${s.id}`)
          ).data.qualifications.some((q) => q.id === q2.id),
          false,
        );
      },
    );
    const pdf = Buffer.from("%PDF-1.4\n1 0 obj\n<<>>\nendobj\n%%EOF");
    const png = Buffer.from(
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/a9sAAAAASUVORK5CYII=",
      "base64",
    );
    async function upload(
      type,
      extra = {},
      actor = staff,
      bytes = pdf,
      mime = "application/pdf",
    ) {
      const fd = new FormData();
      fd.append("studentId", s.id);
      fd.append("type", type);
      fd.append("uploadKey", extra.uploadKey || randomUUID());
      for (const [k, v] of Object.entries(extra))
        if (k !== "uploadKey") fd.append(k, v);
      fd.append(
        "file",
        new Blob([bytes], { type: mime }),
        mime === "image/png" ? "profile.png" : "evidence.pdf",
      );
      return req(actor, "/documents/upload", "POST", fd);
    }
    await t.test(
      "profile gate, file formats, private upload history and repeated relevant documents",
      async () => {
        assert.equal(
          (
            await req(staff, studentPath() + "/complete", "POST", {
              revision: s.revision,
            })
          ).status,
          422,
        );
        assert.equal((await upload("PHOTO")).status, 400);
        assert.equal(
          (
            await upload(
              "ACADEMIC_DOCUMENTS",
              {},
              staff,
              Buffer.from("unsupported"),
              "text/plain",
            )
          ).status,
          400,
        );
        assert.equal(
          (await upload("PASSPORT_FULL_SCAN", {}, staff, png, "image/png"))
            .status,
          400,
        );
        for (const type of [
          "PASSPORT",
          "PASSPORT_FULL_SCAN",
          "ACADEMIC_DOCUMENTS",
        ]) {
          const r = await upload(
            type,
            type === "ACADEMIC_DOCUMENTS" ? { qualificationId: q1.id } : {},
          );
          assert.equal(r.status, 201, JSON.stringify(r));
          assert.equal(r.data.verificationStatus, "NONE");
        }
        assert.equal(
          (await upload("PHOTO", {}, staff, png, "image/png")).status,
          201,
        );
        const key = randomUUID();
        const first = await upload("HEALTH_DECLARATION", {
            uploadKey: key,
            title: "Health one",
          }),
          retry = await upload("HEALTH_DECLARATION", { uploadKey: key });
        assert.equal(first.data.id, retry.data.id);
        assert.match(first.data.fileUrl, /\/uploads\/private\//);
        const download = await fetch(
          base + `/documents/${first.data.id}/download`,
          {
            headers: {
              Authorization: `Bearer ${generateAccessToken({ id: staff.id })}`,
            },
          },
        );
        assert.equal(download.status, 200);
        assert.deepEqual(Buffer.from(await download.arrayBuffer()), pdf);
        assert.equal(
          (
            await req(admin, `/documents/${first.data.id}/reject`, "PATCH", {
              reason: "Original correction request",
            })
          ).status,
          200,
        );
        assert.equal(
          (await req(admin, `/documents/${first.data.id}/verify`, "PATCH", {}))
            .status,
          200,
        );
        const reviewHistory = await db.applicationDocumentReview.findMany({
          where: { documentId: first.data.id, applicationId: null },
          orderBy: { createdAt: "asc" },
        });
        assert.deepEqual(
          reviewHistory.map((r) => r.status),
          ["REJECTED", "ACCEPTED"],
        );
        assert.equal(reviewHistory[0].reason, "Original correction request");
        const second = await upload("HEALTH_DECLARATION", {
          title: "Health two",
        });
        assert.notEqual(first.data.id, second.data.id);
        for (const type of [
          "STATEMENT_OF_PURPOSE",
          "UNIVERSITY_APPLICATION_FORM",
          "SIGNED_OFFER_LETTER",
          "UNIVERSITY_RELEVANT_FORM",
        ])
          assert.equal((await upload(type)).status, 201);
        assert.equal(
          (await req(stranger, `/documents/${first.data.id}`)).status,
          404,
        );
        assert.equal(
          (
            await req(staff, `/documents/${first.data.id}/status`, "PATCH", {
              status: "VERIFIED",
            })
          ).status,
          403,
        );
        const fd = new FormData();
        fd.append(
          "file",
          new Blob([pdf], { type: "application/pdf" }),
          "replacement.pdf",
        );
        const replacement = await req(
          staff,
          `/documents/${first.data.id}/replace`,
          "PUT",
          fd,
        );
        assert.equal(replacement.status, 200, JSON.stringify(replacement));
        assert.equal(replacement.data.previousDocumentId, first.data.id);
        assert.equal(replacement.data.title, "Health one");
        assert.equal(
          (await db.document.findUnique({ where: { id: first.data.id } }))
            .isActive,
          false,
        );
        assert.equal(
          (await req(staff, `/documents/${second.data.id}`, "DELETE")).status,
          200,
        );
        assert.ok(
          (await db.document.findUnique({ where: { id: second.data.id } }))
            .deletedAt,
        );
        const complete = await req(staff, studentPath() + "/complete", "POST", {
          revision: s.revision,
        });
        assert.equal(complete.status, 200, JSON.stringify(complete));
        s = complete.data;
        assert.ok(s.profileCompletedAt);
      },
    );
    await t.test(
      "English conditionals and selected evidence do not reuse or delete historical files",
      async () => {
        let r = await req(staff, education("english"), "POST", {
          testType: "IELTS",
          status: "PENDING",
          requestKey: randomUUID(),
        });
        assert.equal(r.status, 200, JSON.stringify(r));
        english = r.data;
        r = await req(staff, studentPath(), "PATCH", {
          revision: s.revision,
          selectedEnglishAttemptId: english.id,
        });
        assert.equal(r.status, 200);
        s = r.data;
        assert.equal(
          (await req(staff, studentPath() + "/profile-review")).data.completion
            .isComplete,
          true,
        );
        r = await req(staff, education("english"), "POST", {
          ...english,
          status: "COMPLETED",
          testMode: "PHYSICAL",
          publishedAt: "2024-01-01",
          expiresAt: "2025-01-01",
          overallScore: "7.5",
        });
        assert.equal(r.status, 200, JSON.stringify(r));
        english = r.data;
        assert.equal(
          (await req(staff, studentPath() + "/profile-review")).data.completion
            .isComplete,
          false,
        );
        const cert = await upload("IELTS_CERTIFICATE", {
          englishAttemptId: english.id,
        });
        assert.equal(cert.status, 201, JSON.stringify(cert));
        assert.equal(
          (await req(staff, studentPath() + "/profile-review")).data.completion
            .isComplete,
          true,
        );
        r = await req(staff, education("english"), "POST", {
          testType: "MOI",
          status: "BAD",
          testMode: "BAD",
          overallScore: "invalid",
          publishedAt: "invalid",
          requestKey: randomUUID(),
        });
        assert.equal(r.status, 200, JSON.stringify(r));
        assert.equal(r.data.testMode, null);
        const moi = r.data;
        r = await req(staff, studentPath(), "PATCH", {
          revision: s.revision,
          selectedEnglishAttemptId: moi.id,
        });
        s = r.data;
        assert.equal(
          (await req(staff, studentPath() + "/profile-review")).data.completion
            .isComplete,
          false,
        );
        assert.equal(
          (await upload("IELTS_CERTIFICATE", { englishAttemptId: moi.id }))
            .status,
          400,
        );
        assert.equal(
          (await upload("MOI_CERTIFICATE", { englishAttemptId: moi.id }))
            .status,
          201,
        );
        const none = await req(staff, education("english"), "POST", {
          testType: "NONE",
          overallScore: "bad",
          requestKey: randomUUID(),
        });
        assert.equal(none.status, 200);
        r = await req(staff, studentPath(), "PATCH", {
          revision: s.revision,
          selectedEnglishAttemptId: none.data.id,
        });
        s = r.data;
        assert.equal(
          (await req(staff, studentPath() + "/profile-review")).data.completion
            .isComplete,
          true,
        );
        assert.equal(
          (await db.document.findUnique({ where: { id: cert.data.id } }))
            .isActive,
          true,
        );
      },
    );
    await t.test(
      "cross-student IDs cannot be used for records or document associations",
      async () => {
        const other = await db.student.create({
          data: {
            tenantId: tenant.id,
            fullName: "Other student",
            assignedStaffId: stranger.id,
          },
        });
        const foreign = await db.qualification.create({
          data: {
            tenantId: tenant.id,
            studentId: other.id,
            level: "SSC",
            name: "Other",
          },
        });
        assert.equal(
          (
            await req(staff, education("qualifications"), "POST", {
              ...q1,
              id: foreign.id,
            })
          ).status,
          404,
        );
        assert.equal(
          (await upload("ACADEMIC_DOCUMENTS", { qualificationId: foreign.id }))
            .status,
          400,
        );
        assert.equal(
          (await req(stranger, studentPath() + "/profile-review")).status,
          404,
        );
        assert.equal(
          (
            await req(stranger, studentPath() + "/complete", "POST", {
              revision: s.revision,
            })
          ).status,
          404,
        );
      },
    );
  },
);
