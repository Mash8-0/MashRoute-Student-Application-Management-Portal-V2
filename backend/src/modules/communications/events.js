const prisma = require("../../config/database");
async function withLease(name, action, db = prisma, now = new Date()) {
  return db.$transaction(
    async (tx) => {
      // The transaction-level lock is held until processing ends, including across worker instances.
      const lock =
        await tx.$queryRaw`SELECT pg_try_advisory_xact_lock(hashtext(${name})) AS acquired`;
      if (!lock[0]?.acquired) return { skipped: true };
      return action(tx);
    },
    { timeout: 60000, maxWait: 5000 },
  );
}
async function atomicApplicationUpdate(args) {
  const { auditContext, ...updateArgs } = args;
  return prisma.$transaction(
    async (tx) => {
      const before = await tx.application.findUnique({
        where: { id: args.where.id },
      });
      const entries = Object.entries(args.data);
      const businessFields = entries.filter(([key]) => !key.endsWith("At") && !key.endsWith("ById"));
      // Timestamp-only actions (such as issuing an invoice) still need saving.
      // Repeated status updates ignore incidental recording timestamps.
      const changed = (businessFields.length ? businessFields : entries).some(
        ([key, value]) => JSON.stringify(before?.[key]) !== JSON.stringify(value),
      );
      if (!changed)
        return tx.application.findUnique({
          where: args.where,
          include: args.include,
        });
      const row = await tx.application.update(updateArgs);
      if (auditContext)
        await tx.activityLog.create({
          data: {
            tenantId: row.tenantId,
            userId: auditContext.actorId,
            entity: "Application",
            entityId: row.id,
            action: auditContext.action,
            newValue: auditContext,
          },
        });
      const eventKey = `${row.id}:${row.updatedAt.toISOString()}:APPLICATION_UPDATED`;
      const milestone =
        row.postEvalStatus ||
        (row.emgsPercentage > 0 ? `EMGS_${row.emgsPercentage}` : null);
      if (
        milestone &&
        milestone !==
          (before.postEvalStatus ||
            (before.emgsPercentage > 0
              ? `EMGS_${before.emgsPercentage}`
              : null))
      ) {
        await tx.paymentWorkflowTask.upsert({
          where: { id: `milestone:${row.id}:${milestone}` },
          create: {
            id: `milestone:${row.id}:${milestone}`,
            tenantId: row.tenantId,
            studentId: row.studentId,
            applicationId: row.id,
            ownerId: row.agentId,
            taskType: milestone,
            title: `Follow up: ${milestone.replaceAll("_", " ")}`,
            dueAt: new Date(Date.now() + 3 * 86400000),
            createdById: row.createdById || row.agentId,
          },
          update: {},
        });
      }
      await tx.notificationEvent.upsert({
        where: { eventKey },
        create: {
          tenantId: row.tenantId,
          applicationId: row.id,
          eventKey,
          eventType: "APPLICATION_UPDATED",
          payload: {
            status: row.status,
            emgsPercentage: row.emgsPercentage,
            postEvalStatus: row.postEvalStatus,
          },
        },
        update: {},
      });
      return row;
    },
    { isolationLevel: "Serializable" },
  );
}
function consentAllows(consent, category, address) {
  return !!(
    consent &&
    !consent.optedOutAt &&
    consent.consentAt &&
    consent.source &&
    consent.address === address &&
    Array.isArray(consent.categories) &&
    (consent.categories.includes(category) ||
      consent.categories.includes("APPLICATION_UPDATES"))
  );
}
async function processEvents(db = prisma) {
  return withLease(
    "mashroute:notification-events",
    async (tx) => {
      const events = await tx.notificationEvent.findMany({
        where: {
          status: "PENDING",
          availableAt: { lte: new Date() },
          attempts: { lt: 5 },
        },
        take: 25,
        orderBy: { createdAt: "asc" },
      });
      const refresh = [];
      for (const event of events) {
        const refreshStart = refresh.length;
        await tx.$executeRawUnsafe("SAVEPOINT notification_event");
        try {
          const app = event.applicationId
            ? await tx.application.findFirst({
                where: {
                  id: event.applicationId,
                  tenantId: event.tenantId,
                  deletedAt: null,
                },
                include: {
                  student: { include: { sourceAgent: true } },
                  tenant: true,
                },
              })
            : null;
          if (!app || app.tenant.status !== "ACTIVE") {
            await tx.notificationEvent.update({
              where: { id: event.id },
              data: { status: "SKIPPED", processedAt: new Date() },
            });
            continue;
          }
          const ids = [
            app.agentId,
            app.student.assignedStaffId,
            app.student.sourceAgent?.linkedUserId,
          ].filter(Boolean);
          const users = await tx.user.findMany({
            where: {
              tenantId: event.tenantId,
              isActive: true,
              deletedAt: null,
              OR: [{ role: "TENANT_ADMIN" }, { id: { in: ids } }],
            },
          });
          for (const user of users) {
            const access = require("../../security/access");
            try {
              await access.application(user, event.tenantId, app.id, tx);
            } catch {
              continue;
            }
            refresh.push({ userId: user.id, applicationId: app.id });
            const key = {
              eventId: event.id,
              recipientId: user.id,
              channel: "PORTAL",
            };
            const existing = await tx.notificationDelivery.findUnique({
              where: { eventId_recipientId_channel: key },
            });
            if (!existing) {
              await tx.notification.create({
                data: {
                  tenantId: event.tenantId,
                  applicationId: app.id,
                  userId: user.id,
                  type: "SYSTEM",
                  title: "Application update",
                  message: `${app.referenceNo}: ${String(event.payload.stage || event.payload.postEvalStatus || event.payload.status || "Updated").replaceAll("_", " ")}`,
                  metadata: { eventId: event.id },
                },
              });
              await tx.notificationDelivery.create({
                data: { ...key, tenantId: event.tenantId, status: "DELIVERED" },
              });
            }
            const mode = app.tenant.settings?.notificationMode || "PORTAL";
            const channels =
              mode === "PORTAL_EMAIL"
                ? ["EMAIL"]
                : ["PORTAL_WHATSAPP", "WHATSAPP_EMAIL_FALLBACK"].includes(mode)
                  ? ["WHATSAPP"]
                  : [];
            const offerPolicy =
              app.tenant.settings?.notifications?.offerLetterIssued || {};
            if (
              event.eventType === "OFFER_LETTER_RECEIVED" &&
              ((user.role === "REGISTERED_AGENT" &&
                !(
                  offerPolicy.agent === true &&
                  offerPolicy.shareDocumentWithAgent === true
                )) ||
                (user.role === "STAFF" && offerPolicy.staff === false) ||
                (user.role === "TENANT_ADMIN" &&
                  offerPolicy.tenantAdmin !== true))
            )
              continue;
            for (const channel of channels)
              await tx.notificationDelivery.upsert({
                where: {
                  eventId_recipientId_channel: {
                    eventId: event.id,
                    recipientId: user.id,
                    channel,
                  },
                },
                create: {
                  eventId: event.id,
                  recipientId: user.id,
                  channel,
                  tenantId: event.tenantId,
                },
                update: {},
              });
          }
          const mode = app.tenant.settings?.notificationMode || "PORTAL";
          const channels =
            mode === "PORTAL_EMAIL"
              ? ["EMAIL"]
              : ["PORTAL_WHATSAPP", "WHATSAPP_EMAIL_FALLBACK"].includes(mode)
                ? ["WHATSAPP"]
                : [];
          // Student identity comes from the authorized application relationship, never a phone match.
          for (const channel of channels.filter(
            () =>
              event.eventType !== "OFFER_LETTER_RECEIVED" ||
              app.tenant.settings?.notifications?.offerLetterIssued?.student !==
                false,
          ))
            await tx.notificationDelivery.upsert({
              where: {
                eventId_recipientId_channel: {
                  eventId: event.id,
                  recipientId: app.studentId,
                  channel,
                },
              },
              create: {
                eventId: event.id,
                recipientId: app.studentId,
                channel,
                tenantId: event.tenantId,
              },
              update: {},
            });
          await tx.notificationEvent.update({
            where: { id: event.id },
            data: { status: "COMPLETED", processedAt: new Date() },
          });
        } catch {
          await tx.$executeRawUnsafe(
            "ROLLBACK TO SAVEPOINT notification_event",
          );
          refresh.splice(refreshStart);
          await tx.notificationEvent.update({
            where: { id: event.id },
            data: {
              attempts: { increment: 1 },
              status: event.attempts + 1 >= 5 ? "FAILED" : "PENDING",
              availableAt: new Date(Date.now() + 60000 * 2 ** event.attempts),
            },
          });
        } finally {
          await tx.$executeRawUnsafe("RELEASE SAVEPOINT notification_event");
        }
      }
      return { processed: events.length, refresh };
    },
    db,
  );
}
async function processDeliveries(db = prisma, providers = {}) {
  if (
    !providers.email &&
    !providers.whatsapp &&
    process.env.OUTBOUND_MESSAGING_ENABLED !== "true"
  )
    return { disabled: true };
  const unapplied = await db.emailProviderEvent.findMany({where:{appliedAt:null},select:{providerId:true},distinct:['providerId'],take:50});
  for(const event of unapplied){try{await require('../integrations/resendWebhook').applyEvents(event.providerId,db);}catch{/* Keep the stored callback for the next cycle. */}}
  // Claim before external I/O. SENDING left by a crash is ambiguous and is never automatically resent.
  // Definitive WhatsApp failure or a missing WhatsApp consent can use a separately consented email.
  const fallbacks = await db.notificationDelivery.findMany({
    where: { channel: "WHATSAPP", status: { in: ["FAILED", "SUPPRESSED"] } },
    take: 100,
  });
  for (const row of fallbacks) {
    const tenant = await db.tenant.findUnique({ where: { id: row.tenantId } });
    if (tenant?.settings?.notificationMode === "WHATSAPP_EMAIL_FALLBACK")
      await db.notificationDelivery.upsert({
        where: {
          eventId_recipientId_channel: {
            eventId: row.eventId,
            recipientId: row.recipientId,
            channel: "EMAIL",
          },
        },
        create: {
          tenantId: row.tenantId,
          eventId: row.eventId,
          recipientId: row.recipientId,
          channel: "EMAIL",
        },
        update: {},
      });
  }
  const rows = await db.notificationDelivery.findMany({
    where: {
      status: "QUEUED",
      attempts: { lt: 3 },
      nextAttemptAt: { lte: new Date() },
    },
    take: 20,
    orderBy: { createdAt: "asc" },
  });
  for (const row of rows) {
    const claimed = await db.notificationDelivery.updateMany({
      where: { id: row.id, status: "QUEUED" },
      data: { status: "SENDING", attempts: { increment: 1 }, firstAttemptAt: row.firstAttemptAt || new Date() },
    });
    if (!claimed.count) continue;
    try {
      const event = await db.notificationEvent.findUnique({
        where: { id: row.eventId },
      });
      const app = await db.application.findFirst({
        where: {
          id: event.applicationId,
          tenantId: row.tenantId,
          deletedAt: null,
        },
      });
      const user = await db.user.findFirst({
        where: {
          id: row.recipientId,
          tenantId: row.tenantId,
          isActive: true,
          deletedAt: null,
        },
      });
      const tenant = await db.tenant.findUnique({
        where: { id: row.tenantId },
      });
      if (!app || tenant?.status !== "ACTIVE")
        throw { safe: "RECIPIENT_UNAVAILABLE" };
      const student =
        !user && row.recipientId === app.studentId
          ? await db.student.findFirst({
              where: {
                id: app.studentId,
                tenantId: row.tenantId,
                deletedAt: null,
              },
            })
          : null;
      if (!user && !student) throw { safe: "RECIPIENT_UNAVAILABLE" };
      if (user)
        await require("../../security/access").application(
          user,
          row.tenantId,
          app.id,
          db,
        );
      const mode = tenant.settings?.notificationMode || "PORTAL";
      const channelAllowed =
        row.channel === "EMAIL"
          ? ["PORTAL_EMAIL", "WHATSAPP_EMAIL_FALLBACK"].includes(mode)
          : ["PORTAL_WHATSAPP", "WHATSAPP_EMAIL_FALLBACK"].includes(mode);
      const policy = tenant.settings?.notifications?.offerLetterIssued || {};
      const sharingAllowed =
        event.eventType !== "OFFER_LETTER_RECEIVED" ||
        (student
          ? policy.student !== false
          : user.role === "REGISTERED_AGENT"
            ? policy.agent === true && policy.shareDocumentWithAgent === true
            : user.role === "STAFF"
              ? policy.staff !== false
              : policy.tenantAdmin === true);
      if (!channelAllowed || !sharingAllowed) {
        await db.notificationDelivery.update({
          where: { id: row.id },
          data: {
            status: "SUPPRESSED",
            lastError: "CHANNEL_OR_SHARING_DISABLED",
          },
        });
        continue;
      }
      const consent = await db.communicationConsent.findUnique({
        where: {
          tenantId_recipientId_channel: {
            tenantId: row.tenantId,
            recipientId: row.recipientId,
            channel: row.channel,
          },
        },
      });
      const address =
        row.channel === "WHATSAPP"
          ? user?.phone || student?.whatsapp || student?.phone
          : user?.email || student?.email;
      if (!consentAllows(consent, event.eventType, address)) {
        await db.notificationDelivery.update({
          where: { id: row.id },
          data: {
            status: "SUPPRESSED",
            lastError: "CONSENT_REQUIRED_OR_OPTED_OUT",
          },
        });
        continue;
      }
      let providerId;
      if (row.channel === "EMAIL") {
        const send =
          providers.email ||
          require("../../services/emailService").sendNotificationEmail;
        const sender = row.senderSnapshot || await require('../../services/emailService').resolveStudentCommunicationSender(app.studentId, row.tenantId, db);
        if (!row.senderSnapshot) await db.notificationDelivery.update({ where: { id: row.id }, data: { senderSnapshot: sender } });
        const template = require('../../services/communicationTemplate').render({ companyName: sender.companyName, logo:!!sender.logoBytes, reference: app.referenceNo, url: `${process.env.PUBLIC_APP_URL || ''}/applications/${app.id}` });
        let payload = { ...template, from: sender.from, replyTo: sender.replyTo, to: address, idempotencyKey: row.id };
        if (event.eventType === "OFFER_LETTER_RECEIVED") {
          const document = await db.document.findFirst({
            where: {
              id: event.payload.evidenceDocumentId,
              tenantId: row.tenantId,
              applicationId: app.id,
              studentId: app.studentId,
              type: "OFFER_LETTER",
              isActive: true,
              deletedAt: null,
            },
          });
          if (!document) throw { safe: "OFFER_ATTACHMENT_UNAVAILABLE" };
          const bytes =
            await require("../../security/privateFiles").readStoredFile(
              document,
            );
          const template = require("../../services/offerLetterIssuedEmail");
          template.validateAttachment(document, {
            buffer: bytes,
            mimetype: document.mimeType,
            originalname: document.originalName,
          });
          const studentInfo =
            student ||
            (await db.student.findUnique({ where: { id: app.studentId } }));
          const initiator = await db.user.findFirst({
            where: {
              id: event.payload.actorId,
              tenantId: row.tenantId,
              isActive: true,
              deletedAt: null,
              role: { in: ["TENANT_ADMIN", "SUPER_ADMIN"] },
            },
          });
          if (!initiator) throw { safe: "RECIPIENT_UNAVAILABLE" };
          const props = {
            recipientSalutation: user
              ? `${user.firstName} ${user.lastName}`
              : studentInfo.fullName,
            studentName: studentInfo.fullName,
            passportNumber: studentInfo.passportNumber,
            programmeName: app.program,
            campusName: app.campus,
            senderName: `${initiator.firstName} ${initiator.lastName}`,
            senderDesignation: "Tenant Administrator",
            tenantName: tenant.name,
            logoUrl: sender.logoBytes ? "cid:tenant-logo" : undefined,
          };
          payload = {
            ...payload,
            subject: template.buildSubject(props),
            html: template.renderHtml(props),
            text: template.renderText(props),
            attachments: [
              {
                filename: template.offerLetterFilename({
                  studentName: studentInfo.fullName,
                  passportNumber: studentInfo.passportNumber,
                  studentId: studentInfo.id,
                }),
                content: bytes,
                contentType: "application/pdf",
              },
            ],
          };
        }
        if(event.eventType==='INVOICE_DELIVERY') {
          const invoice=await db.invoice.findFirst({where:{id:event.payload.invoiceId,tenantId:row.tenantId,applicationId:app.id,studentId:app.studentId,claimId:null,status:{notIn:['DRAFT','CANCELLED','AMENDED']}}});
          if(!student||!invoice?.pdfUrl||tenant.settings?.notifications?.invoiceDelivery?.student===false) throw {safe:'RECIPIENT_UNAVAILABLE'};
          const content=await require('../../security/privateFiles').readStoredFile({fileUrl:invoice.pdfUrl,tenantId:row.tenantId});
          const template=require('../../services/communicationTemplate').render({companyName:sender.companyName,logo:!!sender.logoBytes,reference:invoice.invoiceNo,message:'Your issued invoice is attached. Review the payment instructions and contact your application team if you need help.',action:'Open application',url:`${process.env.PUBLIC_APP_URL||''}/applications/${app.id}`});
          payload={...payload,...template,attachments:[{filename:`${invoice.invoiceNo}.pdf`,content,contentType:'application/pdf'}]};
        }
        if(sender.logoBytes)payload.attachments=[...(payload.attachments||[]),{filename:sender.logoMime==='image/png'?'logo.png':'logo.jpg',content:Buffer.from(sender.logoBytes,'base64'),contentType:sender.logoMime,contentId:'tenant-logo'}];
        const result = await send(payload);
        providerId = result?.id;
      } else {
        const send =
          providers.whatsapp ||
          require("../../services/whatsapp").sendWhatsAppTemplate;
        const template = process.env.WHATSAPP_APPLICATION_UPDATE_TEMPLATE;
        if (!template && !providers.whatsapp)
          throw { safe: "TEMPLATE_NOT_CONFIGURED" };
        const result = await send(address, template || "test_template", [
          app.referenceNo,
        ]);
        providerId = result.response?.messages?.[0]?.id;
      }
      if (!providerId) throw { safe: "PROVIDER_RESULT_UNCONFIRMED" };
      await db.notificationDelivery.update({
        where: { id: row.id },
        data: { status: "ACCEPTED", providerId, lastError: null },
      });
      if (row.channel === 'EMAIL') {
        try { await require('../integrations/resendWebhook').applyEvents(providerId, db); }
        catch { require('../../config/logger').warn('Accepted email retained; stored callback reconciliation will retry.'); }
      }
    } catch (err) {
      // Only a definite rate-limit rejection is safe to retry automatically.
      // A timeout/5xx can follow provider acceptance: preserve identity for reconciliation.
      const retryable = err.status === 429 && Date.now() - (row.firstAttemptAt || new Date()).getTime() < 23 * 3600000;
      const retry = retryable && row.attempts + 1 < 3;
      const definitive =
        err.safe === "TEMPLATE_NOT_CONFIGURED" ||
        err.safe === "RECIPIENT_UNAVAILABLE" ||
        err.status === 400 ||
        err.status === 401 ||
        err.status === 403 ||
        err.status === 429;
      await db.notificationDelivery.update({
        where: { id: row.id },
        data: {
          status: retry ? "QUEUED" : definitive ? "FAILED" : "NEEDS_REVIEW",
          nextAttemptAt: new Date(Date.now() + Math.max(Number(err.retryAfterMs) || 0, 60000 * 2 ** row.attempts)),
          lastError: err.safe || "PROVIDER_DELIVERY_UNCONFIRMED",
        },
      });
    }
  }
}
let timer;
function startWorkers(io) {
  if (
    process.env.NODE_ENV === "test" ||
    process.env.NOTIFICATION_WORKER_ENABLED !== "true" ||
    timer
  )
    return;
  let running = false;
  const tick = async () => {
    if (running) return;
    running = true;
    try {
      const events = await processEvents();
      for (const item of events.refresh || []) {
        io?.to(`user:${item.userId}`).emit("notification:refresh");
        io?.to(`user:${item.userId}`).emit("application:refresh", {
          id: item.applicationId,
        });
      }
      await processDeliveries();
      await withLease("mashroute:intakes", () =>
        require("../intakes/intake.scheduler").processIntakes(),
      );
      await withLease("mashroute:mdac", () =>
        require("../mdac/mdac.service").runDailyReminders(),
      );
    } catch {
      require("../../config/logger").error(
        "Worker cycle failed; pending records retained",
      );
    } finally {
      running = false;
    }
  };
  timer = setInterval(tick, 60000);
  timer.unref?.();
  tick();
}
module.exports = {
  atomicApplicationUpdate,
  withLease,
  consentAllows,
  processEvents,
  processDeliveries,
  startWorkers,
};
