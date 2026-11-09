const path = require("path");
const fs = require("fs").promises;
const prisma = require("../../config/database");
const {
  uploadStudentDocument,
  deleteFromDrive,
} = require("../../services/driveUpload");

// Map DocumentType enum to human-readable title
const DOC_TITLES = {
  PASSPORT: "Passport Information Page",
  PASSPORT_FULL_SCAN: "Full Scanned Copy of Passport",
  PHOTO: "Student Photo",
  ACADEMIC_DOCUMENTS: "Academic Documents",
  ENGLISH_PROFICIENCY: "English Proficiency Certificate",
  SSC_CERTIFICATE: "SSC Certificate",
  HSC_CERTIFICATE: "HSC Certificate",
  DIPLOMA: "Diploma",
  BACHELOR_DEGREE: "Bachelor Degree",
  MASTERS_DEGREE: "Masters Degree",
  TRANSCRIPT: "Transcript",
  BANK_STATEMENT: "Bank Statement",
  IELTS_CERTIFICATE: "IELTS Certificate",
  PTE_CERTIFICATE: "PTE Certificate",
  MOI_CERTIFICATE: "MOI Certificate",
  OFFER_LETTER: "Offer Letter",
  EMGS_DOCUMENT: "EMGS Document",
  EVAL_DOCUMENT: "EVAL Document",
  VISA_DOCUMENT: "Visa Document",
  MEDICAL_CERTIFICATE: "Medical Certificate",
  INVOICE: "Invoice / Folio",
  TUITION_INVOICE: "Tuition Folio",
  ADDITIONAL: "Additional Document",
};

async function _deleteLocalFile(fileUrl) {
  if (!fileUrl || !fileUrl.startsWith("/uploads/")) return;
  try {
    const rel = fileUrl.replace(/^\/uploads\//, "");
    await fs.unlink(path.join(__dirname, "../../../uploads", rel));
  } catch {
    /* non-fatal */
  }
}

class DocumentService {
  async uploadDocument(tenantId, uploaderId, file, data) {
    const { studentId, applicationId, type, notes, expiryDate, documentStage } =
      data;

    const access = require("../../security/access");
    const rules = require("../students/profileRules");
    const actor = await prisma.user.findFirst({
      where: { id: uploaderId, isActive: true, deletedAt: null },
    });
    await access.student(actor, tenantId, studentId);
    if (applicationId) {
      const app = await access.application(actor, tenantId, applicationId);
      if (app.studentId !== studentId)
        rules.fail("applicationId", "Application must belong to this student");
    }
    if (!Object.keys(require("@prisma/client").DocumentType).includes(type))
      rules.fail("type", "Select a supported document type");
    if (
      type === "PHOTO" &&
      !["image/jpeg", "image/png", "image/webp"].includes(file.mimetype)
    )
      rules.fail("file", "Passport Photo accepts JPEG, PNG or WEBP images");
    if (type === "PASSPORT_FULL_SCAN" && file.mimetype !== "application/pdf")
      rules.fail("file", "Upload the full passport scan as a multipage PDF");
    require("../../security/fileValidation").validateFile(file);
    const uploadKey = data.uploadKey
      ? `${tenantId}:${studentId}:${String(data.uploadKey).slice(0, 100)}`
      : null;
    if (uploadKey) {
      const existing = await prisma.document.findUnique({
        where: { uploadKey },
      });
      if (existing) {
        await access.document(actor, tenantId, existing.id);
        return existing;
      }
    }
    for (const [key, model] of [
      ["qualificationId", "qualification"],
      ["englishAttemptId", "englishAttempt"],
    ])
      if (data[key]) {
        const row = await prisma[model].findFirst({
          where: { id: data[key], studentId, tenantId, archivedAt: null },
        });
        if (!row)
          rules.fail(key, "Evidence record must belong to this student");
        if (key === "qualificationId" && !rules.ACADEMIC_TYPES.includes(type))
          rules.fail(
            "type",
            "Qualification evidence must be an academic document",
          );
        if (
          key === "englishAttemptId" &&
          rules.ENGLISH_TYPES[row.testType] !== type
        )
          rules.fail(
            "type",
            "Document type must match the selected English qualification",
          );
      }
    if (data.qualificationId && data.englishAttemptId)
      rules.fail("type", "Select either academic or English evidence");

    // Load student to get name/passport and existing Drive folder
    const student = await prisma.student.findFirst({
      where: { id: studentId, tenantId, deletedAt: null },
      select: {
        id: true,
        fullName: true,
        passportNumber: true,
        driveFolderId: true,
        driveFolderName: true,
      },
    });
    if (!student) throw { statusCode: 404, message: "Student not found" };

    // Validate required student fields for Drive folder naming

    if (!student.fullName)
      throw {
        statusCode: 400,
        message: "Student name is required before uploading documents.",
      };

    const folderName = `MR-${student.id}`;
    const docTitle = DOC_TITLES[type] || type;

    let fileUrl, driveFileId, viewUrl, driveFolderId;

    try {
      const result = await uploadStudentDocument(
        file,
        docTitle,
        folderName,
        student.driveFolderId,
        { tenantId, studentId, applicationId: applicationId || null },
      );
      fileUrl = result.fileUrl;
      driveFileId = result.driveFileId;
      viewUrl = result.viewUrl;
      driveFolderId = result.driveFolderId;
    } catch (err) {
      throw {
        statusCode: 502,
        message: "The document could not be saved. Please try again.",
      };
    }

    // Persist student folder ID so future uploads reuse it
    if (driveFolderId && driveFolderId !== student.driveFolderId) {
      await prisma.student.update({
        where: { id: studentId },
        data: { driveFolderId, driveFolderName: folderName },
      });
    }

    const fileSource = driveFileId ? "google_drive" : "local";

    let document;
    try {
      document = await prisma.document.create({
        data: {
          tenantId,
          studentId,
          applicationId: applicationId || null,
          uploadedById: uploaderId,
          uploadKey,
          title: rules.str(data.title, 300),
          qualificationId: data.qualificationId || null,
          englishAttemptId: data.englishAttemptId || null,
          type,
          status: "UPLOADED",
          documentStage: documentStage || null,
          verificationStatus: "NONE",
          originalName: file.originalname,
          fileName: file.originalname,
          fileUrl,
          driveViewLink: viewUrl || null,
          fileSource,
          driveFolderId: driveFolderId || null,
          publicId: driveFileId || null,
          fileSize: file.size,
          mimeType: file.mimetype,
          notes,
          expiryDate: expiryDate ? new Date(expiryDate) : null,
        },
      });
    } catch (error) {
      if (uploadKey && error.code === "P2002") {
        const existing = await prisma.document.findUnique({
          where: { uploadKey },
        });
        if (existing) return existing;
      }
      throw error;
    }
    await prisma.activityLog.create({
      data: {
        tenantId,
        userId: uploaderId,
        entity: "Student",
        entityId: studentId,
        action: "DOCUMENT_UPLOADED",
        newValue: { documentId: document.id, type },
      },
    });
    return document;
  }

  async listDocuments(tenantId, studentId, query = {}, actor) {
    const { type, status, applicationId } = query;
    const where = {
      ...(tenantId && { tenantId }),
      studentId,
      deletedAt: null,
      ...(type && { type }),
      ...(status && { status }),
      ...(applicationId && { applicationId }),
      ...(actor && {
        AND: [
          {
            OR: [
              { applicationId: null },
              {
                application: require("../../security/access").applicationScope(
                  actor,
                ),
              },
            ],
          },
        ],
      }),
    };
    const documents = await prisma.document.findMany({
      where,
      orderBy: { createdAt: "desc" },
      include: {
        uploadedBy: { select: { firstName: true, lastName: true } },
        reviews: {
          where: { applicationId: null },
          orderBy: { createdAt: "desc" },
        },
      },
    });
    const assets=await prisma.storageAsset.findMany({where:{tenantId,originalUrl:{in:documents.map(d=>d.fileUrl).filter(Boolean)}},select:{originalUrl:true,provider:true,syncStatus:true,retryCount:true,lastError:true}});
    return documents.map(document=>{const asset=assets.find(a=>a.originalUrl===document.fileUrl);return asset?{...document,storage:{provider:asset.provider,syncStatus:asset.syncStatus,retryCount:asset.retryCount,lastError:asset.lastError}}:document;});
  }

  async getDocument(id, tenantId) {
    const doc = await prisma.document.findFirst({
      where: { id, ...(tenantId && { tenantId }), deletedAt: null },
    });
    if (!doc) throw { statusCode: 404, message: "Document not found" };
    return doc;
  }

  async updateDocumentStatus(id, tenantId, status, notes) {
    if (!["UPLOADED", "PENDING", "EXPIRED"].includes(status))
      throw {
        statusCode: 400,
        message:
          "Use the explicit review endpoint for verification or rejection",
      };
    await this.getDocument(id, tenantId);
    return prisma.document.update({
      where: { id },
      data: {
        status,
        notes,
        verificationStatus: "NONE",
        verifiedAt: null,
        verifiedById: null,
      },
    });
  }

  async reviewDocument(id, tenantId, userId, userRole, status, reason) {
    if (!["TENANT_ADMIN", "SUPER_ADMIN"].includes(userRole))
      throw {
        statusCode: 403,
        message: "Only an administrator can review documents.",
      };
    const current = await this.getDocument(id, tenantId);
    if (!current.isActive)
      throw { statusCode: 409, message: "Review the active document version" };
    if (status === "REJECTED" && !String(reason || "").trim())
      throw {
        statusCode: 400,
        message: "A useful rejection reason is required",
      };
    return prisma.$transaction(async (tx) => {
      const row = await tx.document.update({
        where: { id },
        data: {
          status,
          verificationStatus: status,
          verifiedById: userId,
          verifiedAt: new Date(),
          rejectedReason: status === "REJECTED" ? String(reason).trim() : null,
        },
      });
      await tx.applicationDocumentReview.create({
        data: {
          tenantId: current.tenantId,
          applicationId: null,
          documentId: id,
          status: status === "VERIFIED" ? "ACCEPTED" : "REJECTED",
          reason: status === "REJECTED" ? String(reason).trim() : null,
          reviewerId: userId,
        },
      });
      await tx.activityLog.create({
        data: {
          tenantId: current.tenantId,
          userId,
          entity: "Student",
          entityId: current.studentId,
          action: "DOCUMENT_REVIEW",
          newValue: {
            documentId: id,
            version: current.version,
            from: current.status,
            to: status,
          },
        },
      });
      return row;
    });
  }
  async verifyDocument(id, tenantId, userId, userRole) {
    return this.reviewDocument(id, tenantId, userId, userRole, "VERIFIED");
  }
  async rejectDocument(id, tenantId, userId, userRole, reason) {
    return this.reviewDocument(
      id,
      tenantId,
      userId,
      userRole,
      "REJECTED",
      reason,
    );
  }

  async deleteDocument(id, tenantId) {
    const doc = await this.getDocument(id, tenantId);
    // Keep stored bytes for submission and financial history.
    return prisma.document.update({
      where: { id },
      data: { deletedAt: new Date(), isActive: false },
    });
  }

  async listByApplication(tenantId, applicationId) {
    return prisma.document.findMany({
      where: { ...(tenantId && { tenantId }), applicationId, deletedAt: null },
      orderBy: { createdAt: "desc" },
    });
  }

  async replaceDocument(id, tenantId, uploaderId, file) {
    const existing = await this.getDocument(id, tenantId);

    if (!existing.isActive)
      throw { statusCode: 409, message: "This version was already replaced" };
    const result = await this.uploadDocument(tenantId, uploaderId, file, {
      studentId: existing.studentId,
      applicationId: existing.applicationId,
      type: existing.type,
      documentStage: existing.documentStage,
      title: existing.title,
      notes: existing.notes,
      qualificationId: existing.qualificationId,
      englishAttemptId: existing.englishAttemptId,
    });
    try {
      return await prisma.$transaction(async (tx) => {
        // The unique previousDocumentId prevents concurrent replacement forks.
        const replacement = await tx.document.update({
          where: { id: result.id },
          data: {
            previousDocumentId: existing.id,
            version: existing.version + 1,
            verificationStatus: "NONE",
            verifiedAt: null,
            verifiedById: null,
            rejectedReason: null,
          },
        });
        await tx.document.update({ where: { id }, data: { isActive: false } });
        return replacement;
      });
    } catch (error) {
      await prisma.document.update({
        where: { id: result.id },
        data: { isActive: false, deletedAt: new Date() },
      });
      throw error;
    }
  }
}

module.exports = new DocumentService();
