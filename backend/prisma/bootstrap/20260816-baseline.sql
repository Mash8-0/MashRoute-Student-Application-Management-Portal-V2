-- CreateEnum
CREATE TYPE "Role" AS ENUM ('SUPER_ADMIN', 'TENANT_ADMIN', 'STAFF', 'REGISTERED_AGENT');

-- CreateEnum
CREATE TYPE "AgentType" AS ENUM ('REGISTERED_AGENT', 'MANAGED_AGENT', 'REFERRAL_PARTNER');

-- CreateEnum
CREATE TYPE "AgentStatus" AS ENUM ('ACTIVE', 'INACTIVE', 'ARCHIVED');

-- CreateEnum
CREATE TYPE "StudentSourceType" AS ENUM ('DIRECT_STUDENT', 'REGISTERED_AGENT', 'MANAGED_AGENT', 'REFERRAL_PARTNER');

-- CreateEnum
CREATE TYPE "AgentCommissionType" AS ENUM ('UPFRONT', 'CLAIMABLE');

-- CreateEnum
CREATE TYPE "AgentCommissionStatus" AS ENUM ('NOT_ELIGIBLE', 'PENDING', 'ELIGIBLE', 'CLAIM_SUBMITTED', 'APPROVED', 'SCHEDULED', 'PAID', 'REJECTED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "TenantStatus" AS ENUM ('ACTIVE', 'SUSPENDED', 'PENDING', 'CANCELLED', 'REJECTED');

-- CreateEnum
CREATE TYPE "ApplicationStatus" AS ENUM ('DRAFT', 'SUBMITTED', 'LOE_PROCESSING', 'LOE_APPROVED', 'PAYMENT_PENDING', 'EMGS_SUBMITTED', 'EMGS_APPROVED', 'EVAL_APPROVED', 'VISA_APPROVED', 'AIRPORT_CLEARANCE', 'COMPLETED', 'REJECTED', 'ACCEPTED', 'AWAITING_VERIFICATION', 'SENT_TO_UNIVERSITY', 'AWAITING_OFFER_LETTER', 'OFFER_LETTER_ISSUED', 'EMGS_PROCESSING');

-- CreateEnum
CREATE TYPE "DocumentType" AS ENUM ('PASSPORT', 'SSC_CERTIFICATE', 'HSC_CERTIFICATE', 'DIPLOMA', 'BACHELOR_DEGREE', 'MASTERS_DEGREE', 'TRANSCRIPT', 'BANK_STATEMENT', 'IELTS_CERTIFICATE', 'PTE_CERTIFICATE', 'MOI_CERTIFICATE', 'PHOTO', 'OFFER_LETTER', 'EMGS_DOCUMENT', 'EVAL_DOCUMENT', 'VISA_DOCUMENT', 'MEDICAL_CERTIFICATE', 'ADDITIONAL', 'PASSPORT_FULL_SCAN', 'ACADEMIC_DOCUMENTS', 'ENGLISH_PROFICIENCY', 'FLIGHT_TICKET', 'PAYMENT_PROOF', 'TUITION_PROOF', 'INVOICE', 'TUITION_INVOICE', 'MDAC_CONFIRMATION');

-- CreateEnum
CREATE TYPE "DocumentStatus" AS ENUM ('PENDING', 'UPLOADED', 'VERIFIED', 'REJECTED', 'EXPIRED');

-- CreateEnum
CREATE TYPE "PaymentFeeSectionType" AS ENUM ('INITIAL_UNIVERSITY', 'OTHER');

-- CreateEnum
CREATE TYPE "FeeSectionStatus" AS ENUM ('NOT_CONFIGURED', 'PAYMENT_PENDING', 'PROOF_UPLOADED', 'UNDER_VERIFICATION', 'PARTIALLY_PAID', 'FULLY_PAID', 'OVERPAID', 'CANCELLED', 'NOT_REQUIRED');

-- CreateEnum
CREATE TYPE "PaymentTransactionStatus" AS ENUM ('PROOF_UPLOADED', 'UNDER_REVIEW', 'VERIFIED', 'REJECTED', 'REVERSED', 'REFUNDED');

-- CreateEnum
CREATE TYPE "SstTreatment" AS ENUM ('NO_SST', 'SST_INCLUDED', 'ADD_SST', 'CUSTOM_SST_RATE');

-- CreateEnum
CREATE TYPE "ReceiptStatus" AS ENUM ('ISSUED', 'REVERSED', 'REFUNDED');

-- CreateEnum
CREATE TYPE "PaymentStatus" AS ENUM ('PENDING', 'PARTIAL', 'PAID', 'OVERDUE', 'CANCELLED', 'REFUNDED', 'VERIFIED', 'REJECTED', 'PAYMENT_PROOF_UPLOADED', 'INVOICE_REQUESTED', 'PAYMENT_PENDING_VERIFICATION', 'PAYMENT_VERIFIED', 'INVOICE_DRAFT', 'INVOICE_ISSUED', 'PAYMENT_DUE', 'PAYMENT_PAID', 'PAYMENT_UNPAID', 'PAYMENT_REJECTED', 'INVOICE_CANCELLED', 'INVOICE_AMENDED');

-- CreateEnum
CREATE TYPE "PaymentDestinationType" AS ENUM ('TENANT_ACCOUNT', 'UNIVERSITY_ACCOUNT', 'EMGS_ACCOUNT', 'OTHER_APPROVED_ACCOUNT');

-- CreateEnum
CREATE TYPE "EmgsPaymentStatus" AS ENUM ('NOT_CONFIGURED', 'PAYMENT_PENDING', 'PROOF_UPLOADED', 'UNDER_VERIFICATION', 'PARTIALLY_PAID', 'FULLY_PAID', 'OVERPAID', 'REJECTED', 'REFUNDED', 'CANCELLED', 'NOT_REQUIRED');

-- CreateEnum
CREATE TYPE "EmgsFeeStatus" AS ENUM ('PAYMENT_PENDING', 'PARTIALLY_PAID', 'FULLY_PAID', 'OVERPAID', 'CANCELLED', 'NOT_REQUIRED');

-- CreateEnum
CREATE TYPE "EmgsTransactionStatus" AS ENUM ('PROOF_UPLOADED', 'UNDER_VERIFICATION', 'VERIFIED', 'REJECTED', 'REFUNDED');

-- CreateEnum
CREATE TYPE "RevenueSourceType" AS ENUM ('PAYMENT', 'EMGS_TRANSACTION', 'SECTION_TRANSACTION');

-- CreateEnum
CREATE TYPE "RevenuePaymentCategory" AS ENUM ('EMGS', 'REGISTRATION', 'ADMINISTRATION', 'SECURITY_BOND', 'TUITION', 'SST', 'ACCOMMODATION', 'AIRPORT_PICKUP', 'VISA_PROCESSING', 'SERVICE_CHARGE', 'OTHER');

-- CreateEnum
CREATE TYPE "CompanyRevenueCategory" AS ENUM ('UNIVERSITY_COMMISSION', 'SERVICE_CHARGE', 'PROCESSING_FEE', 'APPLICATION_FEE', 'CONSULTATION_FEE', 'ACCOMMODATION_MARGIN', 'AIRPORT_PICKUP_MARGIN', 'OTHER_INCOME');

-- CreateEnum
CREATE TYPE "RevenueStatus" AS ENUM ('PENDING', 'CONFIRMED', 'PARTIALLY_RECEIVED', 'RECEIVED', 'ADJUSTED', 'REFUNDED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "EarningStatus" AS ENUM ('PENDING', 'ELIGIBLE', 'APPROVED', 'PAID', 'CANCELLED');

-- CreateEnum
CREATE TYPE "NotificationType" AS ENUM ('STATUS_CHANGED', 'DOCUMENT_MISSING', 'PAYMENT_PENDING', 'ASSIGNMENT', 'APPROVAL', 'REJECTION', 'SYSTEM');

-- CreateEnum
CREATE TYPE "SubscriptionPlan" AS ENUM ('STARTER', 'PROFESSIONAL', 'ENTERPRISE');

-- CreateEnum
CREATE TYPE "Gender" AS ENUM ('MALE', 'FEMALE', 'OTHER');

-- CreateEnum
CREATE TYPE "Priority" AS ENUM ('LOW', 'MEDIUM', 'HIGH', 'URGENT');

-- CreateEnum
CREATE TYPE "EnglishProficiency" AS ENUM ('IELTS', 'PTE', 'MOI', 'NONE');

-- CreateEnum
CREATE TYPE "IntakeStatus" AS ENUM ('DRAFT', 'UPCOMING', 'OPEN', 'CLOSING_SOON', 'CLOSED', 'FULL', 'COMPLETED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "IntakeType" AS ENUM ('REGULAR', 'LATE_INTAKE', 'LATE_REGISTRATION', 'LATE_ARRIVAL', 'SPECIAL_INTAKE', 'MONTHLY', 'RESEARCH', 'ENGLISH', 'SHORT_COURSE');

-- CreateEnum
CREATE TYPE "InvoiceRequestStatus" AS ENUM ('REQUESTED', 'APPROVED', 'REJECTED', 'COMPLETED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "InvoiceStatus" AS ENUM ('PAID', 'CANCELLED', 'DRAFT', 'ISSUED', 'UNPAID', 'DUE', 'AMENDED');

-- CreateEnum
CREATE TYPE "LateIntakeApprovalStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED');

-- CreateEnum
CREATE TYPE "MdacStatus" AS ENUM ('NOT_REQUIRED', 'REQUIRED', 'SUBMITTED', 'VERIFIED', 'NEEDS_REVIEW');

-- CreateTable
CREATE TABLE "Tenant" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "domain" TEXT,
    "logo" TEXT,
    "email" TEXT NOT NULL,
    "phone" TEXT,
    "address" TEXT,
    "country" TEXT,
    "status" "TenantStatus" NOT NULL DEFAULT 'PENDING',
    "plan" "SubscriptionPlan" NOT NULL DEFAULT 'STARTER',
    "maxUsers" INTEGER NOT NULL DEFAULT 10,
    "maxStudents" INTEGER NOT NULL DEFAULT 100,
    "trialEndsAt" TIMESTAMP(3),
    "subscriptionEndsAt" TIMESTAMP(3),
    "settings" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "deletedAt" TIMESTAMP(3),
    "approvedAt" TIMESTAMP(3),
    "approvedById" TEXT,
    "contactPersonEmail" TEXT,
    "contactPersonName" TEXT,
    "contactPersonPhone" TEXT,
    "createdSource" TEXT DEFAULT 'self_signup',
    "rejectionReason" TEXT,
    "submittedAt" TIMESTAMP(3),
    "website" TEXT,
    "verificationDocName" TEXT,
    "verificationDocUrl" TEXT,
    "verificationType" TEXT,
    "whatsappConfig" JSONB,
    "whatsappEnabled" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "Tenant_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "User" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT,
    "email" TEXT NOT NULL,
    "password" TEXT NOT NULL,
    "firstName" TEXT NOT NULL,
    "lastName" TEXT NOT NULL,
    "phone" TEXT,
    "avatar" TEXT,
    "role" "Role" NOT NULL DEFAULT 'STAFF',
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "isEmailVerified" BOOLEAN NOT NULL DEFAULT false,
    "emailVerifyToken" TEXT,
    "emailVerifyExpiry" TIMESTAMP(3),
    "resetToken" TEXT,
    "resetTokenExpiry" TIMESTAMP(3),
    "refreshToken" TEXT,
    "lastLoginAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "deletedAt" TIMESTAMP(3),
    "agentCategory" TEXT DEFAULT 'STANDARD',

    CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Student" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "fullName" TEXT NOT NULL,
    "passportNumber" TEXT,
    "dateOfBirth" TIMESTAMP(3),
    "gender" "Gender",
    "nationality" TEXT,
    "phone" TEXT,
    "email" TEXT,
    "address" TEXT,
    "city" TEXT,
    "country" TEXT,
    "sponsorName" TEXT,
    "sponsorContact" TEXT,
    "emergencyContact" TEXT,
    "emergencyPhone" TEXT,
    "sscGrade" TEXT,
    "sscYear" INTEGER,
    "sscInstitution" TEXT,
    "hscGrade" TEXT,
    "hscYear" INTEGER,
    "hscInstitution" TEXT,
    "diplomaGrade" TEXT,
    "diplomaYear" INTEGER,
    "diplomaInstitution" TEXT,
    "bachelorGrade" TEXT,
    "bachelorYear" INTEGER,
    "bachelorInstitution" TEXT,
    "mastersGrade" TEXT,
    "mastersYear" INTEGER,
    "mastersInstitution" TEXT,
    "gpa" DECIMAL(4,2),
    "hasIELTS" BOOLEAN NOT NULL DEFAULT false,
    "ieltsScore" DECIMAL(3,1),
    "ieltsExpiry" TIMESTAMP(3),
    "hasPTE" BOOLEAN NOT NULL DEFAULT false,
    "pteScore" INTEGER,
    "pteExpiry" TIMESTAMP(3),
    "hasMOI" BOOLEAN NOT NULL DEFAULT false,
    "photo" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "deletedAt" TIMESTAMP(3),
    "driveFolderId" TEXT,
    "driveFolderName" TEXT,
    "whatsapp" TEXT,
    "passportNumberNormalized" TEXT,
    "createdById" TEXT,
    "sourceType" "StudentSourceType",
    "sourceAgentId" TEXT,
    "assignedStaffId" TEXT,
    "sourceUpdatedByUserId" TEXT,
    "sourceUpdatedAt" TIMESTAMP(3),

    CONSTRAINT "Student_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Agent" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "type" "AgentType" NOT NULL,
    "displayName" TEXT NOT NULL,
    "agencyName" TEXT,
    "contactPerson" TEXT,
    "email" TEXT,
    "phone" TEXT,
    "whatsapp" TEXT,
    "address" TEXT,
    "notes" TEXT,
    "status" "AgentStatus" NOT NULL DEFAULT 'ACTIVE',
    "agentCategory" TEXT NOT NULL DEFAULT 'STANDARD',
    "linkedUserId" TEXT,
    "assignedInternalStaffId" TEXT,
    "createdByUserId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "archivedAt" TIMESTAMP(3),

    CONSTRAINT "Agent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AgentCommission" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "agentId" TEXT NOT NULL,
    "universityId" TEXT,
    "applicationId" TEXT,
    "commissionType" "AgentCommissionType" NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'MYR',
    "grossCommission" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "agentCommission" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "tenantCommission" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "bonusAmount" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "eligibilityMilestone" TEXT,
    "status" "AgentCommissionStatus" NOT NULL DEFAULT 'NOT_ELIGIBLE',
    "expectedPayoutDate" TIMESTAMP(3),
    "paidAt" TIMESTAMP(3),
    "paymentReference" TEXT,
    "paymentProofUrl" TEXT,
    "agentInvoiceUrl" TEXT,
    "internalNotes" TEXT,
    "createdByUserId" TEXT NOT NULL,
    "approvedByUserId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AgentCommission_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "University" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT,
    "name" TEXT NOT NULL,
    "country" TEXT NOT NULL,
    "city" TEXT,
    "website" TEXT,
    "logo" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "code" TEXT,
    "courses" JSONB,
    "email" TEXT,
    "phone" TEXT,
    "intakes" JSONB,

    CONSTRAINT "University_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "UniversityCommissionPolicy" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "universityId" TEXT NOT NULL,
    "releaseTiming" TEXT NOT NULL DEFAULT 'AFTER_REGISTRATION',
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "commissionType" TEXT,
    "payoutMethod" TEXT,
    "payoutTime" TEXT,
    "specialBonus" TEXT,

    CONSTRAINT "UniversityCommissionPolicy_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "UniversityCommission" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "universityId" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "amount" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "type" TEXT NOT NULL DEFAULT 'FIXED',
    "currency" TEXT NOT NULL DEFAULT 'MYR',
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "course" TEXT NOT NULL DEFAULT '',

    CONSTRAINT "UniversityCommission_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Application" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "universityId" TEXT,
    "agentId" TEXT,
    "createdById" TEXT,
    "referenceNo" TEXT NOT NULL,
    "program" TEXT,
    "intake" TEXT,
    "intakeYear" INTEGER,
    "country" TEXT,
    "status" "ApplicationStatus" NOT NULL DEFAULT 'DRAFT',
    "priority" "Priority" NOT NULL DEFAULT 'MEDIUM',
    "progressPct" INTEGER NOT NULL DEFAULT 0,
    "rejectionReason" TEXT,
    "submittedAt" TIMESTAMP(3),
    "completedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "deletedAt" TIMESTAMP(3),
    "acceptedAt" TIMESTAMP(3),
    "acceptedById" TEXT,
    "emgsPercentage" INTEGER NOT NULL DEFAULT 0,
    "invoiceIssuedAt" TIMESTAMP(3),
    "invoiceIssuedById" TEXT,
    "isAccepted" BOOLEAN NOT NULL DEFAULT false,
    "offerLetterUploadedAt" TIMESTAMP(3),
    "offerLetterUploadedById" TEXT,
    "offerLetterUrl" TEXT,
    "paymentProofUploadedAt" TIMESTAMP(3),
    "paymentProofUploadedById" TEXT,
    "paymentProofUrl" TEXT,
    "paymentVerifiedAt" TIMESTAMP(3),
    "paymentVerifiedById" TEXT,
    "emgsPaymentStatus" "EmgsPaymentStatus" NOT NULL DEFAULT 'NOT_CONFIGURED',
    "emgsSetupDecision" TEXT,
    "emgsNotRequiredReason" TEXT,
    "emgsNotRequiredNote" TEXT,
    "emgsSetupDecidedAt" TIMESTAMP(3),
    "emgsSetupDecidedById" TEXT,
    "arrivalDate" TIMESTAMP(3),
    "arrivalStatus" TEXT,
    "flightTicketUrl" TEXT,
    "tuitionInvoiceIssuedAt" TIMESTAMP(3),
    "tuitionInvoiceIssuedById" TEXT,
    "tuitionProofUploadedAt" TIMESTAMP(3),
    "tuitionProofUploadedById" TEXT,
    "tuitionProofUrl" TEXT,
    "tuitionVerifiedAt" TIMESTAMP(3),
    "tuitionVerifiedById" TEXT,
    "evisaUploadedAt" TIMESTAMP(3),
    "evisaUploadedById" TEXT,
    "evisaUrl" TEXT,
    "tuitionVerificationRemarks" TEXT,
    "tuitionVerificationStatus" TEXT DEFAULT 'NONE',
    "flightDate" TIMESTAMP(3),
    "postEvalStatus" TEXT,
    "emgsApprovalUploadedAt" TIMESTAMP(3),
    "emgsApprovalUploadedById" TEXT,
    "emgsApprovalUrl" TEXT,
    "evalApprovalUploadedAt" TIMESTAMP(3),
    "evalApprovalUploadedById" TEXT,
    "evalApprovalUrl" TEXT,
    "commissionStatus" TEXT DEFAULT 'PENDING',
    "commissionStatusAt" TIMESTAMP(3),
    "commissionAmount" DOUBLE PRECISION,
    "commissionCategory" TEXT,
    "commissionCourse" TEXT,
    "commissionCurrency" TEXT DEFAULT 'MYR',
    "commissionType" TEXT,
    "englishProficiency" "EnglishProficiency" NOT NULL DEFAULT 'NONE',
    "campus" TEXT,
    "campusId" TEXT,
    "campusCode" TEXT,
    "programmeId" TEXT,
    "airline" TEXT,
    "arrivalTimezone" TEXT DEFAULT 'Asia/Kuala_Lumpur',
    "flightNumber" TEXT,
    "lastPortOfEmbarkation" TEXT,
    "malaysiaAccommodationAddress" TEXT,
    "malaysiaAccommodationCity" TEXT,
    "malaysiaAccommodationName" TEXT,
    "malaysiaAccommodationPostcode" TEXT,
    "malaysiaAccommodationState" TEXT,
    "malaysiaAccommodationType" TEXT,
    "mdacPreviousArrivalDate" TIMESTAMP(3),
    "mdacProofDocumentId" TEXT,
    "mdacProofUrl" TEXT,
    "mdacRequired" BOOLEAN NOT NULL DEFAULT true,
    "mdacReviewNotes" TEXT,
    "mdacStatus" "MdacStatus" NOT NULL DEFAULT 'REQUIRED',
    "mdacSubmittedAt" TIMESTAMP(3),
    "mdacVerifiedAt" TIMESTAMP(3),
    "mdacVerifiedById" TEXT,
    "modeOfTravel" TEXT,
    "intakeId" TEXT,
    "legacyIntake" TEXT,

    CONSTRAINT "Application_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Document" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "applicationId" TEXT,
    "uploadedById" TEXT,
    "type" "DocumentType" NOT NULL,
    "status" "DocumentStatus" NOT NULL DEFAULT 'PENDING',
    "originalName" TEXT NOT NULL,
    "fileName" TEXT NOT NULL,
    "fileUrl" TEXT NOT NULL,
    "fileSize" INTEGER,
    "mimeType" TEXT,
    "publicId" TEXT,
    "expiryDate" TIMESTAMP(3),
    "notes" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "deletedAt" TIMESTAMP(3),
    "driveFolderId" TEXT,
    "driveViewLink" TEXT,
    "fileSource" TEXT DEFAULT 'local',
    "documentStage" TEXT,
    "rejectedReason" TEXT,
    "verificationStatus" TEXT DEFAULT 'NONE',
    "verifiedAt" TIMESTAMP(3),
    "verifiedById" TEXT,

    CONSTRAINT "Document_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Payment" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "applicationId" TEXT,
    "invoiceNo" TEXT,
    "amount" DECIMAL(12,2) NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'MYR',
    "status" "PaymentStatus" NOT NULL DEFAULT 'PENDING',
    "dueDate" TIMESTAMP(3),
    "paidAt" TIMESTAMP(3),
    "receiptUrl" TEXT,
    "notes" TEXT,
    "description" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "paymentDate" TIMESTAMP(3),
    "paymentMethod" TEXT,
    "paymentMode" TEXT,
    "paymentType" TEXT,
    "rejectedAt" TIMESTAMP(3),
    "rejectedByUserId" TEXT,
    "rejectionReason" TEXT,
    "slipDocumentId" TEXT,
    "slipFileUrl" TEXT,
    "submittedByRole" TEXT,
    "submittedByUserId" TEXT,
    "transactionReference" TEXT,
    "verifiedAt" TIMESTAMP(3),
    "verifiedByUserId" TEXT,

    CONSTRAINT "Payment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PaymentDestinationAccount" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "accountType" "PaymentDestinationType" NOT NULL,
    "universityId" TEXT,
    "label" TEXT NOT NULL,
    "accountHolderName" TEXT NOT NULL,
    "bankName" TEXT NOT NULL,
    "accountNumber" TEXT NOT NULL,
    "maskedAccountNumber" TEXT NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'MYR',
    "branchName" TEXT,
    "swiftBic" TEXT,
    "iban" TEXT,
    "routingNumber" TEXT,
    "paymentInstructions" TEXT,
    "qrCodeDocumentId" TEXT,
    "isDefault" BOOLEAN NOT NULL DEFAULT false,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdByUserId" TEXT NOT NULL,
    "updatedByUserId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "archivedAt" TIMESTAMP(3),

    CONSTRAINT "PaymentDestinationAccount_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ApplicationPaymentAccount" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "applicationId" TEXT NOT NULL,
    "status" "EmgsPaymentStatus" NOT NULL DEFAULT 'NOT_CONFIGURED',
    "currency" TEXT NOT NULL DEFAULT 'MYR',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ApplicationPaymentAccount_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EmgsFeeItem" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "applicationId" TEXT NOT NULL,
    "paymentAccountId" TEXT NOT NULL,
    "feeType" TEXT NOT NULL DEFAULT 'EMGS',
    "description" TEXT NOT NULL,
    "amount" DECIMAL(12,2) NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'MYR',
    "dueDate" TIMESTAMP(3) NOT NULL,
    "destinationType" "PaymentDestinationType" NOT NULL,
    "destinationAccountId" TEXT NOT NULL,
    "destinationSnapshot" JSONB NOT NULL,
    "allowPartialPayment" BOOLEAN NOT NULL DEFAULT false,
    "minimumPartialAmount" DECIMAL(12,2),
    "status" "EmgsFeeStatus" NOT NULL DEFAULT 'PAYMENT_PENDING',
    "activeApplicationKey" TEXT,
    "studentVisibleNote" TEXT,
    "internalNote" TEXT,
    "legacyPaymentId" TEXT,
    "invoiceId" TEXT,
    "createdByUserId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "cancelledAt" TIMESTAMP(3),

    CONSTRAINT "EmgsFeeItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EmgsPaymentTransaction" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "applicationId" TEXT NOT NULL,
    "feeItemId" TEXT NOT NULL,
    "amount" DECIMAL(12,2) NOT NULL,
    "currency" TEXT NOT NULL,
    "paymentDate" TIMESTAMP(3) NOT NULL,
    "paymentMethod" TEXT NOT NULL,
    "paidBy" TEXT NOT NULL,
    "destinationType" "PaymentDestinationType" NOT NULL,
    "destinationAccountId" TEXT NOT NULL,
    "destinationSnapshot" JSONB NOT NULL,
    "transactionReference" TEXT,
    "note" TEXT,
    "proofDocumentId" TEXT,
    "proofFileUrl" TEXT,
    "proofHash" TEXT,
    "status" "EmgsTransactionStatus" NOT NULL DEFAULT 'PROOF_UPLOADED',
    "submittedByUserId" TEXT NOT NULL,
    "verifiedByUserId" TEXT,
    "verifiedAt" TIMESTAMP(3),
    "rejectedByUserId" TEXT,
    "rejectedAt" TIMESTAMP(3),
    "rejectionReason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "EmgsPaymentTransaction_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EmgsPaymentAllocation" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "transactionId" TEXT NOT NULL,
    "feeItemId" TEXT NOT NULL,
    "amount" DECIMAL(12,2) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "EmgsPaymentAllocation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EmgsPaymentReceipt" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "applicationId" TEXT NOT NULL,
    "transactionId" TEXT NOT NULL,
    "receiptNo" TEXT NOT NULL,
    "amount" DECIMAL(12,2) NOT NULL,
    "currency" TEXT NOT NULL,
    "destinationType" "PaymentDestinationType" NOT NULL,
    "destinationSnapshot" JSONB NOT NULL,
    "remainingBalance" DECIMAL(12,2) NOT NULL,
    "verifiedByUserId" TEXT NOT NULL,
    "verifiedAt" TIMESTAMP(3) NOT NULL,
    "documentUrl" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "EmgsPaymentReceipt_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EmgsPaymentReversal" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "applicationId" TEXT NOT NULL,
    "transactionId" TEXT NOT NULL,
    "amount" DECIMAL(12,2) NOT NULL,
    "currency" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'COMPLETED',
    "createdByUserId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "EmgsPaymentReversal_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PaymentWorkflowTask" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "applicationId" TEXT NOT NULL,
    "taskType" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "createdById" TEXT NOT NULL,
    "completedById" TEXT,
    "completedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PaymentWorkflowTask_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FinancialAuditLog" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "actorId" TEXT,
    "entityType" TEXT NOT NULL,
    "entityId" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "oldValue" JSONB,
    "newValue" JSONB,
    "reason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "FinancialAuditLog_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PaymentFeeSection" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "applicationId" TEXT NOT NULL,
    "sectionType" "PaymentFeeSectionType" NOT NULL,
    "category" TEXT,
    "customLabel" TEXT,
    "description" TEXT,
    "currency" TEXT NOT NULL,
    "dueDate" TIMESTAMP(3) NOT NULL,
    "destinationType" "PaymentDestinationType" NOT NULL,
    "destinationAccountId" TEXT NOT NULL,
    "destinationSnapshot" JSONB NOT NULL,
    "allowPartialPayment" BOOLEAN NOT NULL DEFAULT false,
    "minimumPartialAmount" DECIMAL(12,2),
    "studentNote" TEXT,
    "internalNote" TEXT,
    "status" "FeeSectionStatus" NOT NULL DEFAULT 'PAYMENT_PENDING',
    "activeSectionKey" TEXT,
    "createdByUserId" TEXT NOT NULL,
    "updatedByUserId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "cancelledAt" TIMESTAMP(3),

    CONSTRAINT "PaymentFeeSection_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PaymentFeeLine" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "sectionId" TEXT NOT NULL,
    "feeCode" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "baseAmount" DECIMAL(12,2) NOT NULL,
    "sstTreatment" "SstTreatment" NOT NULL DEFAULT 'NO_SST',
    "sstRate" DECIMAL(5,2) NOT NULL DEFAULT 0,
    "preTaxAmount" DECIMAL(12,2) NOT NULL,
    "sstAmount" DECIMAL(12,2) NOT NULL,
    "finalAmount" DECIMAL(12,2) NOT NULL,
    "calculationSnapshot" JSONB NOT NULL,
    "notes" TEXT,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PaymentFeeLine_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PaymentSectionTransaction" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "applicationId" TEXT NOT NULL,
    "sectionId" TEXT NOT NULL,
    "amount" DECIMAL(12,2) NOT NULL,
    "currency" TEXT NOT NULL,
    "paymentDate" TIMESTAMP(3) NOT NULL,
    "paymentMethod" TEXT NOT NULL,
    "paidBy" TEXT NOT NULL,
    "destinationType" "PaymentDestinationType" NOT NULL,
    "destinationAccountId" TEXT NOT NULL,
    "destinationSnapshot" JSONB NOT NULL,
    "transactionReference" TEXT,
    "note" TEXT,
    "proofFileUrl" TEXT,
    "proofHash" TEXT,
    "status" "PaymentTransactionStatus" NOT NULL DEFAULT 'PROOF_UPLOADED',
    "submittedByUserId" TEXT NOT NULL,
    "verifiedByUserId" TEXT,
    "verifiedAt" TIMESTAMP(3),
    "rejectedByUserId" TEXT,
    "rejectedAt" TIMESTAMP(3),
    "rejectionReason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PaymentSectionTransaction_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PaymentSectionAllocation" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "transactionId" TEXT NOT NULL,
    "feeLineId" TEXT NOT NULL,
    "amount" DECIMAL(12,2) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PaymentSectionAllocation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PaymentSectionReceipt" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "applicationId" TEXT NOT NULL,
    "sectionId" TEXT NOT NULL,
    "transactionId" TEXT NOT NULL,
    "receiptNo" TEXT NOT NULL,
    "amount" DECIMAL(12,2) NOT NULL,
    "currency" TEXT NOT NULL,
    "destinationType" "PaymentDestinationType" NOT NULL,
    "destinationSnapshot" JSONB NOT NULL,
    "remainingBalance" DECIMAL(12,2) NOT NULL,
    "status" "ReceiptStatus" NOT NULL DEFAULT 'ISSUED',
    "verifiedByUserId" TEXT NOT NULL,
    "verifiedAt" TIMESTAMP(3) NOT NULL,
    "documentUrl" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PaymentSectionReceipt_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "StudentPaymentCredit" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "applicationId" TEXT NOT NULL,
    "sectionId" TEXT NOT NULL,
    "transactionId" TEXT NOT NULL,
    "amount" DECIMAL(12,2) NOT NULL,
    "currency" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'AVAILABLE',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "StudentPaymentCredit_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RevenueEntry" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "applicationId" TEXT,
    "universityId" TEXT,
    "sourceType" "RevenueSourceType" NOT NULL,
    "sourceId" TEXT NOT NULL,
    "paymentCategory" "RevenuePaymentCategory" NOT NULL DEFAULT 'OTHER',
    "companyRevenueCategory" "CompanyRevenueCategory" NOT NULL DEFAULT 'OTHER_INCOME',
    "description" TEXT,
    "currency" TEXT NOT NULL DEFAULT 'MYR',
    "amountReceived" DECIMAL(12,2) NOT NULL,
    "universityPayable" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "directCost" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "grossRevenue" DECIMAL(12,2) NOT NULL,
    "agentId" TEXT,
    "agentCommission" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "agentCommissionId" TEXT,
    "staffId" TEXT,
    "staffIncentive" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "staffIncentiveId" TEXT,
    "otherExpense" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "refundAmount" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "netRevenue" DECIMAL(12,2) NOT NULL,
    "status" "RevenueStatus" NOT NULL DEFAULT 'CONFIRMED',
    "paymentDate" TIMESTAMP(3) NOT NULL,
    "revenueDate" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdByUserId" TEXT NOT NULL,
    "updatedByUserId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "RevenueEntry_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "StaffIncentive" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "staffUserId" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "applicationId" TEXT,
    "universityId" TEXT,
    "revenueEntryId" TEXT,
    "currency" TEXT NOT NULL DEFAULT 'MYR',
    "incentiveAmount" DECIMAL(12,2) NOT NULL,
    "status" "EarningStatus" NOT NULL DEFAULT 'PENDING',
    "eligibilityMilestone" TEXT,
    "approvedByUserId" TEXT,
    "paidAt" TIMESTAMP(3),
    "paymentReference" TEXT,
    "internalNotes" TEXT,
    "createdByUserId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "StaffIncentive_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FinancialDocumentSequence" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "documentType" TEXT NOT NULL,
    "year" INTEGER NOT NULL,
    "lastSequence" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "FinancialDocumentSequence_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "StatusHistory" (
    "id" TEXT NOT NULL,
    "applicationId" TEXT NOT NULL,
    "changedById" TEXT,
    "fromStatus" "ApplicationStatus",
    "toStatus" "ApplicationStatus" NOT NULL,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "emgsPercentage" INTEGER,

    CONSTRAINT "StatusHistory_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ApplicationNote" (
    "id" TEXT NOT NULL,
    "applicationId" TEXT NOT NULL,
    "authorId" TEXT,
    "content" TEXT NOT NULL,
    "isPrivate" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ApplicationNote_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Notification" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT,
    "userId" TEXT NOT NULL,
    "applicationId" TEXT,
    "type" "NotificationType" NOT NULL,
    "title" TEXT NOT NULL,
    "message" TEXT NOT NULL,
    "isRead" BOOLEAN NOT NULL DEFAULT false,
    "readAt" TIMESTAMP(3),
    "metadata" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Notification_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ActivityLog" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT,
    "userId" TEXT,
    "action" TEXT NOT NULL,
    "entity" TEXT NOT NULL,
    "entityId" TEXT,
    "oldValue" JSONB,
    "newValue" JSONB,
    "ipAddress" TEXT,
    "userAgent" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ActivityLog_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ExtractionLog" (
    "id" TEXT NOT NULL,
    "documentId" TEXT NOT NULL,
    "userId" TEXT,
    "provider" TEXT NOT NULL DEFAULT 'tesseract',
    "status" TEXT NOT NULL DEFAULT 'pending',
    "extractedData" JSONB,
    "rawText" TEXT,
    "confidence" DECIMAL(5,2),
    "errorMessage" TEXT,
    "processingMs" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ExtractionLog_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Subscription" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "plan" "SubscriptionPlan" NOT NULL,
    "price" DECIMAL(10,2) NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'USD',
    "startsAt" TIMESTAMP(3) NOT NULL,
    "endsAt" TIMESTAMP(3),
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Subscription_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LOE" (
    "id" TEXT NOT NULL,
    "applicationId" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "loeNumber" TEXT NOT NULL,
    "templateName" TEXT NOT NULL DEFAULT 'IIMAT_LOE',
    "status" TEXT NOT NULL DEFAULT 'DRAFT',
    "generatedAt" TIMESTAMP(3),
    "generatedById" TEXT,
    "fileUrl" TEXT,
    "uploadedFileUrl" TEXT,
    "scholarshipPct" DOUBLE PRECISION NOT NULL DEFAULT 50,
    "tuitionPerYear" DOUBLE PRECISION NOT NULL DEFAULT 18020,
    "programDuration" TEXT NOT NULL DEFAULT '2.5 Years',
    "facultyName" TEXT NOT NULL DEFAULT 'School of Social Science',
    "englishRequirement" TEXT NOT NULL DEFAULT 'English Placement Test required',
    "additionalNotes" TEXT,
    "version" INTEGER NOT NULL DEFAULT 1,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "LOE_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WhatsAppLog" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "applicationId" TEXT,
    "recipientName" TEXT,
    "recipientPhone" TEXT NOT NULL,
    "recipientRole" TEXT,
    "templateName" TEXT NOT NULL,
    "messageStatus" TEXT NOT NULL DEFAULT 'PENDING',
    "providerResponse" JSONB,
    "sentAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "WhatsAppLog_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EmailLog" (
    "id" TEXT NOT NULL,
    "applicationId" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "sentByUserId" TEXT,
    "sentByName" TEXT,
    "emailType" TEXT NOT NULL,
    "subject" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "toEmailHidden" TEXT,
    "toUniversityId" TEXT,
    "attachmentNames" JSONB,
    "status" TEXT NOT NULL DEFAULT 'SENT',
    "errorMessage" TEXT,
    "providerResponse" JSONB,
    "sentAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "attachmentDocumentIds" JSONB,
    "notificationType" TEXT,
    "recipientEmail" TEXT,
    "recipientType" TEXT,
    "safeErrorMessage" TEXT,
    "fallbackUsed" BOOLEAN DEFAULT false,
    "fromEmail" TEXT,
    "replyToEmail" TEXT,
    "senderSource" TEXT,
    "offerLetterDocumentId" TEXT,
    "recipientRecordId" TEXT,
    "idempotencyKey" TEXT,
    "provider" TEXT DEFAULT 'RESEND',
    "providerMessageId" TEXT,
    "attemptCount" INTEGER NOT NULL DEFAULT 0,
    "failureCode" TEXT,
    "initiatedByUserId" TEXT,
    "attachmentIncluded" BOOLEAN,
    "tokenCreatedAt" TIMESTAMP(3),
    "tokenExpiresAt" TIMESTAMP(3),

    CONSTRAINT "EmailLog_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "OfferLetterAccessToken" (
    "id" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "tokenVersion" INTEGER NOT NULL DEFAULT 1,
    "usedForDocumentVersion" INTEGER NOT NULL DEFAULT 1,
    "tenantId" TEXT NOT NULL,
    "applicationId" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "documentId" TEXT NOT NULL,
    "recipientType" TEXT NOT NULL,
    "recipientRecordId" TEXT NOT NULL,
    "recipientEmail" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "allowDownload" BOOLEAN NOT NULL DEFAULT false,
    "emailLogId" TEXT,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "revokedAt" TIMESTAMP(3),
    "openedAt" TIMESTAMP(3),
    "lastAccessedAt" TIMESTAMP(3),
    "accessCount" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "OfferLetterAccessToken_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Intake" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "universityId" TEXT NOT NULL,
    "campusId" TEXT NOT NULL,
    "campusCode" TEXT,
    "campusName" TEXT,
    "programmeId" TEXT NOT NULL,
    "programmeName" TEXT NOT NULL,
    "studyLevel" TEXT,
    "intakeMonth" INTEGER NOT NULL,
    "intakeYear" INTEGER NOT NULL,
    "intakeDate" TIMESTAMP(3) NOT NULL,
    "applicationOpenDate" TIMESTAMP(3),
    "applicationDeadline" TIMESTAMP(3),
    "lateApplicationDeadline" TIMESTAMP(3),
    "internationalApplicationDeadline" TIMESTAMP(3),
    "arrivalDeadline" TIMESTAMP(3),
    "intakeType" "IntakeType" NOT NULL DEFAULT 'REGULAR',
    "status" "IntakeStatus" NOT NULL DEFAULT 'DRAFT',
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "isAvailableForInternationalStudents" BOOLEAN NOT NULL DEFAULT true,
    "maximumSeats" INTEGER,
    "availableSeats" INTEGER,
    "notes" TEXT,
    "parentIntakeId" TEXT,
    "createdById" TEXT,
    "updatedById" TEXT,
    "archivedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Intake_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "IntakeAuditLog" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "intakeId" TEXT NOT NULL,
    "userId" TEXT,
    "action" TEXT NOT NULL,
    "oldValue" JSONB,
    "newValue" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "IntakeAuditLog_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "IntakeSetting" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "minimumInternationalLeadTimeDays" INTEGER NOT NULL DEFAULT 75,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "IntakeSetting_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Invoice" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "applicationId" TEXT,
    "studentId" TEXT NOT NULL,
    "paymentId" TEXT NOT NULL,
    "invoiceNo" TEXT,
    "invoiceType" TEXT NOT NULL,
    "amount" DECIMAL(12,2) NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'MYR',
    "subtotal" DECIMAL(12,2) NOT NULL,
    "sstAmount" DECIMAL(12,2),
    "grandTotal" DECIMAL(12,2) NOT NULL,
    "status" "InvoiceStatus" NOT NULL DEFAULT 'DRAFT',
    "issueDate" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "paymentDate" TIMESTAMP(3),
    "pdfUrl" TEXT,
    "pdfFilePath" TEXT,
    "generatedByUserId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "amendedAt" TIMESTAMP(3),
    "amendedById" TEXT,
    "cancelledAt" TIMESTAMP(3),
    "cancelledById" TEXT,
    "createdById" TEXT,
    "displayInvoiceNo" TEXT,
    "dueDate" TIMESTAMP(3),
    "footerNote" TEXT,
    "intake" TEXT,
    "issuedAt" TIMESTAMP(3),
    "issuedById" TEXT,
    "notes" TEXT,
    "originalInvoiceId" TEXT,
    "passportNo" TEXT,
    "paymentType" TEXT,
    "programmeName" TEXT,
    "referenceNo" TEXT,
    "revisionNo" INTEGER NOT NULL DEFAULT 0,
    "sstRate" DECIMAL(5,2),
    "studentEmail" TEXT,
    "studentName" TEXT,
    "studentPhone" TEXT,
    "tenantAddress" TEXT,
    "tenantEmail" TEXT,
    "tenantName" TEXT,
    "tenantPhone" TEXT,
    "tenantShortCode" TEXT,
    "universityName" TEXT,
    "updatedById" TEXT,
    "watermarkStatus" TEXT,
    "paymentAccountSnapshot" JSONB,
    "paymentDestinationType" "PaymentDestinationType",
    "destinationAccountId" TEXT,
    "emgsFeeItemId" TEXT,

    CONSTRAINT "Invoice_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "InvoiceAuditLog" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "userId" TEXT,
    "entityType" TEXT NOT NULL,
    "entityId" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "oldValue" JSONB,
    "newValue" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "InvoiceAuditLog_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "InvoiceItem" (
    "id" TEXT NOT NULL,
    "invoiceId" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "quantity" DECIMAL(10,2) NOT NULL DEFAULT 1,
    "unitPrice" DECIMAL(12,2) NOT NULL,
    "amount" DECIMAL(12,2) NOT NULL,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "InvoiceItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "InvoiceRequest" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "applicationId" TEXT NOT NULL,
    "paymentId" TEXT NOT NULL,
    "requestedBy" TEXT,
    "requestStatus" "InvoiceRequestStatus" NOT NULL DEFAULT 'REQUESTED',
    "note" TEXT,
    "reviewedBy" TEXT,
    "reviewedAt" TIMESTAMP(3),
    "rejectionReason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "studentId" TEXT,

    CONSTRAINT "InvoiceRequest_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "InvoiceSequence" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "year" INTEGER NOT NULL,
    "lastSequence" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "InvoiceSequence_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LateIntakeApproval" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "intakeId" TEXT NOT NULL,
    "applicationId" TEXT,
    "requestedById" TEXT NOT NULL,
    "reviewedById" TEXT,
    "status" "LateIntakeApprovalStatus" NOT NULL DEFAULT 'PENDING',
    "internalReason" TEXT NOT NULL,
    "universityAcceptanceConfirmed" BOOLEAN NOT NULL,
    "visaRiskExplained" BOOLEAN NOT NULL,
    "reviewNotes" TEXT,
    "reviewedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "LateIntakeApproval_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "_UniversityAssignments" (
    "A" TEXT NOT NULL,
    "B" TEXT NOT NULL
);

-- CreateIndex
CREATE UNIQUE INDEX "Tenant_slug_key" ON "Tenant"("slug");

-- CreateIndex
CREATE UNIQUE INDEX "Tenant_domain_key" ON "Tenant"("domain");

-- CreateIndex
CREATE UNIQUE INDEX "Tenant_email_key" ON "Tenant"("email");

-- CreateIndex
CREATE INDEX "Tenant_slug_idx" ON "Tenant"("slug");

-- CreateIndex
CREATE INDEX "Tenant_status_idx" ON "Tenant"("status");

-- CreateIndex
CREATE UNIQUE INDEX "User_email_key" ON "User"("email");

-- CreateIndex
CREATE INDEX "User_tenantId_idx" ON "User"("tenantId");

-- CreateIndex
CREATE INDEX "User_email_idx" ON "User"("email");

-- CreateIndex
CREATE INDEX "User_role_idx" ON "User"("role");

-- CreateIndex
CREATE INDEX "Student_tenantId_idx" ON "Student"("tenantId");

-- CreateIndex
CREATE INDEX "Student_passportNumber_idx" ON "Student"("passportNumber");

-- CreateIndex
CREATE INDEX "Student_tenantId_email_idx" ON "Student"("tenantId", "email");

-- CreateIndex
CREATE INDEX "Student_tenantId_phone_idx" ON "Student"("tenantId", "phone");

-- CreateIndex
CREATE INDEX "Student_tenantId_createdById_idx" ON "Student"("tenantId", "createdById");

-- CreateIndex
CREATE INDEX "Student_tenantId_sourceType_idx" ON "Student"("tenantId", "sourceType");

-- CreateIndex
CREATE INDEX "Student_tenantId_sourceAgentId_idx" ON "Student"("tenantId", "sourceAgentId");

-- CreateIndex
CREATE INDEX "Student_tenantId_assignedStaffId_idx" ON "Student"("tenantId", "assignedStaffId");

-- CreateIndex
CREATE INDEX "Student_fullName_idx" ON "Student"("fullName");

-- CreateIndex
CREATE UNIQUE INDEX "student_tenant_passport_normalized_unique" ON "Student"("tenantId", "passportNumberNormalized");

-- CreateIndex
CREATE UNIQUE INDEX "Agent_linkedUserId_key" ON "Agent"("linkedUserId");

-- CreateIndex
CREATE INDEX "Agent_tenantId_displayName_idx" ON "Agent"("tenantId", "displayName");

-- CreateIndex
CREATE INDEX "Agent_tenantId_type_status_idx" ON "Agent"("tenantId", "type", "status");

-- CreateIndex
CREATE INDEX "Agent_tenantId_email_idx" ON "Agent"("tenantId", "email");

-- CreateIndex
CREATE INDEX "Agent_tenantId_linkedUserId_idx" ON "Agent"("tenantId", "linkedUserId");

-- CreateIndex
CREATE INDEX "AgentCommission_tenantId_status_idx" ON "AgentCommission"("tenantId", "status");

-- CreateIndex
CREATE INDEX "AgentCommission_tenantId_agentId_idx" ON "AgentCommission"("tenantId", "agentId");

-- CreateIndex
CREATE INDEX "AgentCommission_studentId_idx" ON "AgentCommission"("studentId");

-- CreateIndex
CREATE INDEX "AgentCommission_applicationId_idx" ON "AgentCommission"("applicationId");

-- CreateIndex
CREATE INDEX "University_tenantId_idx" ON "University"("tenantId");

-- CreateIndex
CREATE INDEX "UniversityCommissionPolicy_universityId_idx" ON "UniversityCommissionPolicy"("universityId");

-- CreateIndex
CREATE UNIQUE INDEX "UniversityCommissionPolicy_tenantId_universityId_key" ON "UniversityCommissionPolicy"("tenantId", "universityId");

-- CreateIndex
CREATE INDEX "UniversityCommission_tenantId_idx" ON "UniversityCommission"("tenantId");

-- CreateIndex
CREATE INDEX "UniversityCommission_universityId_idx" ON "UniversityCommission"("universityId");

-- CreateIndex
CREATE UNIQUE INDEX "UniversityCommission_tenantId_universityId_course_category_key" ON "UniversityCommission"("tenantId", "universityId", "course", "category");

-- CreateIndex
CREATE UNIQUE INDEX "Application_referenceNo_key" ON "Application"("referenceNo");

-- CreateIndex
CREATE INDEX "Application_tenantId_idx" ON "Application"("tenantId");

-- CreateIndex
CREATE INDEX "Application_studentId_idx" ON "Application"("studentId");

-- CreateIndex
CREATE INDEX "Application_agentId_idx" ON "Application"("agentId");

-- CreateIndex
CREATE INDEX "Application_status_idx" ON "Application"("status");

-- CreateIndex
CREATE INDEX "Application_referenceNo_idx" ON "Application"("referenceNo");

-- CreateIndex
CREATE INDEX "Application_intakeId_idx" ON "Application"("intakeId");

-- CreateIndex
CREATE INDEX "Application_mdacVerifiedById_idx" ON "Application"("mdacVerifiedById");

-- CreateIndex
CREATE INDEX "Application_tenantId_arrivalDate_idx" ON "Application"("tenantId", "arrivalDate");

-- CreateIndex
CREATE INDEX "Application_tenantId_mdacRequired_idx" ON "Application"("tenantId", "mdacRequired");

-- CreateIndex
CREATE INDEX "Application_tenantId_mdacStatus_arrivalDate_idx" ON "Application"("tenantId", "mdacStatus", "arrivalDate");

-- CreateIndex
CREATE INDEX "Application_tenantId_mdacStatus_idx" ON "Application"("tenantId", "mdacStatus");

-- CreateIndex
CREATE INDEX "Document_tenantId_idx" ON "Document"("tenantId");

-- CreateIndex
CREATE INDEX "Document_studentId_idx" ON "Document"("studentId");

-- CreateIndex
CREATE INDEX "Document_applicationId_idx" ON "Document"("applicationId");

-- CreateIndex
CREATE INDEX "Document_type_idx" ON "Document"("type");

-- CreateIndex
CREATE UNIQUE INDEX "Payment_invoiceNo_key" ON "Payment"("invoiceNo");

-- CreateIndex
CREATE INDEX "Payment_tenantId_idx" ON "Payment"("tenantId");

-- CreateIndex
CREATE INDEX "Payment_studentId_idx" ON "Payment"("studentId");

-- CreateIndex
CREATE INDEX "Payment_status_idx" ON "Payment"("status");

-- CreateIndex
CREATE INDEX "Payment_invoiceNo_idx" ON "Payment"("invoiceNo");

-- CreateIndex
CREATE INDEX "Payment_applicationId_idx" ON "Payment"("applicationId");

-- CreateIndex
CREATE INDEX "Payment_paymentType_idx" ON "Payment"("paymentType");

-- CreateIndex
CREATE INDEX "Payment_submittedByUserId_idx" ON "Payment"("submittedByUserId");

-- CreateIndex
CREATE INDEX "PaymentDestinationAccount_tenantId_accountType_currency_isA_idx" ON "PaymentDestinationAccount"("tenantId", "accountType", "currency", "isActive");

-- CreateIndex
CREATE INDEX "PaymentDestinationAccount_tenantId_universityId_currency_is_idx" ON "PaymentDestinationAccount"("tenantId", "universityId", "currency", "isActive");

-- CreateIndex
CREATE UNIQUE INDEX "ApplicationPaymentAccount_applicationId_key" ON "ApplicationPaymentAccount"("applicationId");

-- CreateIndex
CREATE INDEX "ApplicationPaymentAccount_tenantId_studentId_idx" ON "ApplicationPaymentAccount"("tenantId", "studentId");

-- CreateIndex
CREATE INDEX "ApplicationPaymentAccount_tenantId_status_idx" ON "ApplicationPaymentAccount"("tenantId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "EmgsFeeItem_activeApplicationKey_key" ON "EmgsFeeItem"("activeApplicationKey");

-- CreateIndex
CREATE INDEX "EmgsFeeItem_tenantId_applicationId_status_idx" ON "EmgsFeeItem"("tenantId", "applicationId", "status");

-- CreateIndex
CREATE INDEX "EmgsFeeItem_paymentAccountId_idx" ON "EmgsFeeItem"("paymentAccountId");

-- CreateIndex
CREATE INDEX "EmgsPaymentTransaction_tenantId_applicationId_status_idx" ON "EmgsPaymentTransaction"("tenantId", "applicationId", "status");

-- CreateIndex
CREATE INDEX "EmgsPaymentTransaction_tenantId_transactionReference_idx" ON "EmgsPaymentTransaction"("tenantId", "transactionReference");

-- CreateIndex
CREATE INDEX "EmgsPaymentTransaction_tenantId_proofHash_idx" ON "EmgsPaymentTransaction"("tenantId", "proofHash");

-- CreateIndex
CREATE INDEX "EmgsPaymentTransaction_feeItemId_idx" ON "EmgsPaymentTransaction"("feeItemId");

-- CreateIndex
CREATE INDEX "EmgsPaymentAllocation_tenantId_feeItemId_idx" ON "EmgsPaymentAllocation"("tenantId", "feeItemId");

-- CreateIndex
CREATE UNIQUE INDEX "EmgsPaymentAllocation_transactionId_feeItemId_key" ON "EmgsPaymentAllocation"("transactionId", "feeItemId");

-- CreateIndex
CREATE UNIQUE INDEX "EmgsPaymentReceipt_transactionId_key" ON "EmgsPaymentReceipt"("transactionId");

-- CreateIndex
CREATE INDEX "EmgsPaymentReceipt_tenantId_applicationId_idx" ON "EmgsPaymentReceipt"("tenantId", "applicationId");

-- CreateIndex
CREATE UNIQUE INDEX "EmgsPaymentReceipt_tenantId_receiptNo_key" ON "EmgsPaymentReceipt"("tenantId", "receiptNo");

-- CreateIndex
CREATE INDEX "EmgsPaymentReversal_tenantId_applicationId_idx" ON "EmgsPaymentReversal"("tenantId", "applicationId");

-- CreateIndex
CREATE INDEX "EmgsPaymentReversal_tenantId_transactionId_idx" ON "EmgsPaymentReversal"("tenantId", "transactionId");

-- CreateIndex
CREATE INDEX "PaymentWorkflowTask_tenantId_applicationId_status_idx" ON "PaymentWorkflowTask"("tenantId", "applicationId", "status");

-- CreateIndex
CREATE INDEX "FinancialAuditLog_tenantId_entityType_entityId_idx" ON "FinancialAuditLog"("tenantId", "entityType", "entityId");

-- CreateIndex
CREATE INDEX "FinancialAuditLog_tenantId_action_createdAt_idx" ON "FinancialAuditLog"("tenantId", "action", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "PaymentFeeSection_activeSectionKey_key" ON "PaymentFeeSection"("activeSectionKey");

-- CreateIndex
CREATE INDEX "PaymentFeeSection_tenantId_applicationId_sectionType_status_idx" ON "PaymentFeeSection"("tenantId", "applicationId", "sectionType", "status");

-- CreateIndex
CREATE INDEX "PaymentFeeSection_tenantId_studentId_idx" ON "PaymentFeeSection"("tenantId", "studentId");

-- CreateIndex
CREATE INDEX "PaymentFeeSection_destinationAccountId_idx" ON "PaymentFeeSection"("destinationAccountId");

-- CreateIndex
CREATE INDEX "PaymentFeeLine_tenantId_sectionId_idx" ON "PaymentFeeLine"("tenantId", "sectionId");

-- CreateIndex
CREATE UNIQUE INDEX "PaymentFeeLine_sectionId_feeCode_key" ON "PaymentFeeLine"("sectionId", "feeCode");

-- CreateIndex
CREATE INDEX "PaymentSectionTransaction_tenantId_applicationId_status_idx" ON "PaymentSectionTransaction"("tenantId", "applicationId", "status");

-- CreateIndex
CREATE INDEX "PaymentSectionTransaction_tenantId_transactionReference_idx" ON "PaymentSectionTransaction"("tenantId", "transactionReference");

-- CreateIndex
CREATE INDEX "PaymentSectionTransaction_tenantId_proofHash_idx" ON "PaymentSectionTransaction"("tenantId", "proofHash");

-- CreateIndex
CREATE INDEX "PaymentSectionTransaction_sectionId_idx" ON "PaymentSectionTransaction"("sectionId");

-- CreateIndex
CREATE INDEX "PaymentSectionAllocation_tenantId_feeLineId_idx" ON "PaymentSectionAllocation"("tenantId", "feeLineId");

-- CreateIndex
CREATE UNIQUE INDEX "PaymentSectionAllocation_transactionId_feeLineId_key" ON "PaymentSectionAllocation"("transactionId", "feeLineId");

-- CreateIndex
CREATE UNIQUE INDEX "PaymentSectionReceipt_transactionId_key" ON "PaymentSectionReceipt"("transactionId");

-- CreateIndex
CREATE INDEX "PaymentSectionReceipt_tenantId_applicationId_idx" ON "PaymentSectionReceipt"("tenantId", "applicationId");

-- CreateIndex
CREATE INDEX "PaymentSectionReceipt_sectionId_idx" ON "PaymentSectionReceipt"("sectionId");

-- CreateIndex
CREATE UNIQUE INDEX "PaymentSectionReceipt_tenantId_receiptNo_key" ON "PaymentSectionReceipt"("tenantId", "receiptNo");

-- CreateIndex
CREATE INDEX "StudentPaymentCredit_tenantId_studentId_currency_status_idx" ON "StudentPaymentCredit"("tenantId", "studentId", "currency", "status");

-- CreateIndex
CREATE UNIQUE INDEX "StudentPaymentCredit_transactionId_key" ON "StudentPaymentCredit"("transactionId");

-- CreateIndex
CREATE UNIQUE INDEX "RevenueEntry_agentCommissionId_key" ON "RevenueEntry"("agentCommissionId");

-- CreateIndex
CREATE UNIQUE INDEX "RevenueEntry_staffIncentiveId_key" ON "RevenueEntry"("staffIncentiveId");

-- CreateIndex
CREATE INDEX "RevenueEntry_tenantId_revenueDate_idx" ON "RevenueEntry"("tenantId", "revenueDate");

-- CreateIndex
CREATE INDEX "RevenueEntry_tenantId_universityId_idx" ON "RevenueEntry"("tenantId", "universityId");

-- CreateIndex
CREATE INDEX "RevenueEntry_tenantId_agentId_idx" ON "RevenueEntry"("tenantId", "agentId");

-- CreateIndex
CREATE INDEX "RevenueEntry_tenantId_staffId_idx" ON "RevenueEntry"("tenantId", "staffId");

-- CreateIndex
CREATE INDEX "RevenueEntry_tenantId_status_idx" ON "RevenueEntry"("tenantId", "status");

-- CreateIndex
CREATE INDEX "RevenueEntry_tenantId_studentId_idx" ON "RevenueEntry"("tenantId", "studentId");

-- CreateIndex
CREATE INDEX "RevenueEntry_applicationId_idx" ON "RevenueEntry"("applicationId");

-- CreateIndex
CREATE UNIQUE INDEX "RevenueEntry_sourceType_sourceId_key" ON "RevenueEntry"("sourceType", "sourceId");

-- CreateIndex
CREATE UNIQUE INDEX "StaffIncentive_revenueEntryId_key" ON "StaffIncentive"("revenueEntryId");

-- CreateIndex
CREATE INDEX "StaffIncentive_tenantId_staffUserId_status_idx" ON "StaffIncentive"("tenantId", "staffUserId", "status");

-- CreateIndex
CREATE INDEX "StaffIncentive_tenantId_status_idx" ON "StaffIncentive"("tenantId", "status");

-- CreateIndex
CREATE INDEX "StaffIncentive_applicationId_idx" ON "StaffIncentive"("applicationId");

-- CreateIndex
CREATE INDEX "FinancialDocumentSequence_tenantId_documentType_idx" ON "FinancialDocumentSequence"("tenantId", "documentType");

-- CreateIndex
CREATE UNIQUE INDEX "FinancialDocumentSequence_tenantId_documentType_year_key" ON "FinancialDocumentSequence"("tenantId", "documentType", "year");

-- CreateIndex
CREATE INDEX "StatusHistory_applicationId_idx" ON "StatusHistory"("applicationId");

-- CreateIndex
CREATE INDEX "ApplicationNote_applicationId_idx" ON "ApplicationNote"("applicationId");

-- CreateIndex
CREATE INDEX "Notification_userId_idx" ON "Notification"("userId");

-- CreateIndex
CREATE INDEX "Notification_tenantId_idx" ON "Notification"("tenantId");

-- CreateIndex
CREATE INDEX "Notification_isRead_idx" ON "Notification"("isRead");

-- CreateIndex
CREATE INDEX "ActivityLog_tenantId_idx" ON "ActivityLog"("tenantId");

-- CreateIndex
CREATE INDEX "ActivityLog_userId_idx" ON "ActivityLog"("userId");

-- CreateIndex
CREATE INDEX "ActivityLog_entity_entityId_idx" ON "ActivityLog"("entity", "entityId");

-- CreateIndex
CREATE INDEX "ActivityLog_createdAt_idx" ON "ActivityLog"("createdAt");

-- CreateIndex
CREATE INDEX "ExtractionLog_documentId_idx" ON "ExtractionLog"("documentId");

-- CreateIndex
CREATE INDEX "Subscription_tenantId_idx" ON "Subscription"("tenantId");

-- CreateIndex
CREATE UNIQUE INDEX "LOE_applicationId_key" ON "LOE"("applicationId");

-- CreateIndex
CREATE UNIQUE INDEX "LOE_loeNumber_key" ON "LOE"("loeNumber");

-- CreateIndex
CREATE INDEX "WhatsAppLog_tenantId_idx" ON "WhatsAppLog"("tenantId");

-- CreateIndex
CREATE INDEX "WhatsAppLog_applicationId_idx" ON "WhatsAppLog"("applicationId");

-- CreateIndex
CREATE INDEX "WhatsAppLog_messageStatus_idx" ON "WhatsAppLog"("messageStatus");

-- CreateIndex
CREATE INDEX "EmailLog_applicationId_idx" ON "EmailLog"("applicationId");

-- CreateIndex
CREATE INDEX "EmailLog_emailType_idx" ON "EmailLog"("emailType");

-- CreateIndex
CREATE INDEX "EmailLog_notificationType_idx" ON "EmailLog"("notificationType");

-- CreateIndex
CREATE INDEX "EmailLog_recipientType_idx" ON "EmailLog"("recipientType");

-- CreateIndex
CREATE INDEX "EmailLog_status_idx" ON "EmailLog"("status");

-- CreateIndex
CREATE INDEX "EmailLog_tenantId_idx" ON "EmailLog"("tenantId");

-- CreateIndex
CREATE INDEX "EmailLog_offerLetterDocumentId_idx" ON "EmailLog"("offerLetterDocumentId");

-- CreateIndex
CREATE INDEX "EmailLog_idempotencyKey_idx" ON "EmailLog"("idempotencyKey");

-- CreateIndex
CREATE UNIQUE INDEX "EmailLog_idempotencyKey_recipientType_recipientRecordId_key" ON "EmailLog"("idempotencyKey", "recipientType", "recipientRecordId");

-- CreateIndex
CREATE UNIQUE INDEX "OfferLetterAccessToken_tokenHash_key" ON "OfferLetterAccessToken"("tokenHash");

-- CreateIndex
CREATE INDEX "OfferLetterAccessToken_tenantId_documentId_idx" ON "OfferLetterAccessToken"("tenantId", "documentId");

-- CreateIndex
CREATE INDEX "OfferLetterAccessToken_applicationId_idx" ON "OfferLetterAccessToken"("applicationId");

-- CreateIndex
CREATE INDEX "OfferLetterAccessToken_recipientType_recipientRecordId_idx" ON "OfferLetterAccessToken"("recipientType", "recipientRecordId");

-- CreateIndex
CREATE INDEX "OfferLetterAccessToken_expiresAt_idx" ON "OfferLetterAccessToken"("expiresAt");

-- CreateIndex
CREATE INDEX "Intake_intakeYear_intakeMonth_idx" ON "Intake"("intakeYear", "intakeMonth");

-- CreateIndex
CREATE INDEX "Intake_parentIntakeId_idx" ON "Intake"("parentIntakeId");

-- CreateIndex
CREATE INDEX "Intake_tenantId_status_isActive_idx" ON "Intake"("tenantId", "status", "isActive");

-- CreateIndex
CREATE INDEX "Intake_tenantId_universityId_campusId_programmeId_idx" ON "Intake"("tenantId", "universityId", "campusId", "programmeId");

-- CreateIndex
CREATE UNIQUE INDEX "Intake_tenantId_universityId_campusId_programmeId_intakeMon_key" ON "Intake"("tenantId", "universityId", "campusId", "programmeId", "intakeMonth", "intakeYear", "intakeType");

-- CreateIndex
CREATE INDEX "IntakeAuditLog_tenantId_intakeId_createdAt_idx" ON "IntakeAuditLog"("tenantId", "intakeId", "createdAt");

-- CreateIndex
CREATE INDEX "IntakeAuditLog_userId_idx" ON "IntakeAuditLog"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "IntakeSetting_tenantId_key" ON "IntakeSetting"("tenantId");

-- CreateIndex
CREATE UNIQUE INDEX "Invoice_invoiceNo_key" ON "Invoice"("invoiceNo");

-- CreateIndex
CREATE INDEX "Invoice_applicationId_idx" ON "Invoice"("applicationId");

-- CreateIndex
CREATE INDEX "Invoice_invoiceNo_idx" ON "Invoice"("invoiceNo");

-- CreateIndex
CREATE INDEX "Invoice_invoiceType_idx" ON "Invoice"("invoiceType");

-- CreateIndex
CREATE INDEX "Invoice_originalInvoiceId_idx" ON "Invoice"("originalInvoiceId");

-- CreateIndex
CREATE INDEX "Invoice_paymentId_idx" ON "Invoice"("paymentId");

-- CreateIndex
CREATE INDEX "Invoice_status_idx" ON "Invoice"("status");

-- CreateIndex
CREATE INDEX "Invoice_studentId_idx" ON "Invoice"("studentId");

-- CreateIndex
CREATE INDEX "Invoice_tenantId_idx" ON "Invoice"("tenantId");

-- CreateIndex
CREATE INDEX "InvoiceAuditLog_action_idx" ON "InvoiceAuditLog"("action");

-- CreateIndex
CREATE INDEX "InvoiceAuditLog_entityType_entityId_idx" ON "InvoiceAuditLog"("entityType", "entityId");

-- CreateIndex
CREATE INDEX "InvoiceAuditLog_tenantId_idx" ON "InvoiceAuditLog"("tenantId");

-- CreateIndex
CREATE INDEX "InvoiceItem_invoiceId_idx" ON "InvoiceItem"("invoiceId");

-- CreateIndex
CREATE INDEX "InvoiceRequest_applicationId_idx" ON "InvoiceRequest"("applicationId");

-- CreateIndex
CREATE INDEX "InvoiceRequest_paymentId_idx" ON "InvoiceRequest"("paymentId");

-- CreateIndex
CREATE INDEX "InvoiceRequest_requestStatus_idx" ON "InvoiceRequest"("requestStatus");

-- CreateIndex
CREATE INDEX "InvoiceRequest_tenantId_idx" ON "InvoiceRequest"("tenantId");

-- CreateIndex
CREATE INDEX "InvoiceSequence_tenantId_idx" ON "InvoiceSequence"("tenantId");

-- CreateIndex
CREATE UNIQUE INDEX "InvoiceSequence_tenantId_year_key" ON "InvoiceSequence"("tenantId", "year");

-- CreateIndex
CREATE INDEX "LateIntakeApproval_applicationId_idx" ON "LateIntakeApproval"("applicationId");

-- CreateIndex
CREATE INDEX "LateIntakeApproval_intakeId_idx" ON "LateIntakeApproval"("intakeId");

-- CreateIndex
CREATE INDEX "LateIntakeApproval_tenantId_status_idx" ON "LateIntakeApproval"("tenantId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "_UniversityAssignments_AB_unique" ON "_UniversityAssignments"("A", "B");

-- CreateIndex
CREATE INDEX "_UniversityAssignments_B_index" ON "_UniversityAssignments"("B");

-- AddForeignKey
ALTER TABLE "User" ADD CONSTRAINT "User_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Student" ADD CONSTRAINT "Student_assignedStaffId_fkey" FOREIGN KEY ("assignedStaffId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Student" ADD CONSTRAINT "Student_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Student" ADD CONSTRAINT "Student_sourceAgentId_fkey" FOREIGN KEY ("sourceAgentId") REFERENCES "Agent"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Student" ADD CONSTRAINT "Student_sourceUpdatedByUserId_fkey" FOREIGN KEY ("sourceUpdatedByUserId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Student" ADD CONSTRAINT "Student_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Agent" ADD CONSTRAINT "Agent_assignedInternalStaffId_fkey" FOREIGN KEY ("assignedInternalStaffId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Agent" ADD CONSTRAINT "Agent_createdByUserId_fkey" FOREIGN KEY ("createdByUserId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Agent" ADD CONSTRAINT "Agent_linkedUserId_fkey" FOREIGN KEY ("linkedUserId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Agent" ADD CONSTRAINT "Agent_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AgentCommission" ADD CONSTRAINT "AgentCommission_agentId_fkey" FOREIGN KEY ("agentId") REFERENCES "Agent"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AgentCommission" ADD CONSTRAINT "AgentCommission_applicationId_fkey" FOREIGN KEY ("applicationId") REFERENCES "Application"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AgentCommission" ADD CONSTRAINT "AgentCommission_approvedByUserId_fkey" FOREIGN KEY ("approvedByUserId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AgentCommission" ADD CONSTRAINT "AgentCommission_createdByUserId_fkey" FOREIGN KEY ("createdByUserId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AgentCommission" ADD CONSTRAINT "AgentCommission_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "Student"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AgentCommission" ADD CONSTRAINT "AgentCommission_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AgentCommission" ADD CONSTRAINT "AgentCommission_universityId_fkey" FOREIGN KEY ("universityId") REFERENCES "University"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "University" ADD CONSTRAINT "University_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UniversityCommissionPolicy" ADD CONSTRAINT "UniversityCommissionPolicy_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UniversityCommissionPolicy" ADD CONSTRAINT "UniversityCommissionPolicy_universityId_fkey" FOREIGN KEY ("universityId") REFERENCES "University"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UniversityCommission" ADD CONSTRAINT "UniversityCommission_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UniversityCommission" ADD CONSTRAINT "UniversityCommission_universityId_fkey" FOREIGN KEY ("universityId") REFERENCES "University"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Application" ADD CONSTRAINT "Application_acceptedById_fkey" FOREIGN KEY ("acceptedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Application" ADD CONSTRAINT "Application_agentId_fkey" FOREIGN KEY ("agentId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Application" ADD CONSTRAINT "Application_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Application" ADD CONSTRAINT "Application_evisaUploadedById_fkey" FOREIGN KEY ("evisaUploadedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Application" ADD CONSTRAINT "Application_intakeId_fkey" FOREIGN KEY ("intakeId") REFERENCES "Intake"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Application" ADD CONSTRAINT "Application_invoiceIssuedById_fkey" FOREIGN KEY ("invoiceIssuedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Application" ADD CONSTRAINT "Application_mdacVerifiedById_fkey" FOREIGN KEY ("mdacVerifiedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Application" ADD CONSTRAINT "Application_offerLetterUploadedById_fkey" FOREIGN KEY ("offerLetterUploadedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Application" ADD CONSTRAINT "Application_paymentProofUploadedById_fkey" FOREIGN KEY ("paymentProofUploadedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Application" ADD CONSTRAINT "Application_paymentVerifiedById_fkey" FOREIGN KEY ("paymentVerifiedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Application" ADD CONSTRAINT "Application_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "Student"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Application" ADD CONSTRAINT "Application_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Application" ADD CONSTRAINT "Application_tuitionProofUploadedById_fkey" FOREIGN KEY ("tuitionProofUploadedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Application" ADD CONSTRAINT "Application_tuitionVerifiedById_fkey" FOREIGN KEY ("tuitionVerifiedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Application" ADD CONSTRAINT "Application_universityId_fkey" FOREIGN KEY ("universityId") REFERENCES "University"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Document" ADD CONSTRAINT "Document_applicationId_fkey" FOREIGN KEY ("applicationId") REFERENCES "Application"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Document" ADD CONSTRAINT "Document_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "Student"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Document" ADD CONSTRAINT "Document_uploadedById_fkey" FOREIGN KEY ("uploadedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Payment" ADD CONSTRAINT "Payment_applicationId_fkey" FOREIGN KEY ("applicationId") REFERENCES "Application"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Payment" ADD CONSTRAINT "Payment_rejectedByUserId_fkey" FOREIGN KEY ("rejectedByUserId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Payment" ADD CONSTRAINT "Payment_slipDocumentId_fkey" FOREIGN KEY ("slipDocumentId") REFERENCES "Document"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Payment" ADD CONSTRAINT "Payment_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "Student"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Payment" ADD CONSTRAINT "Payment_submittedByUserId_fkey" FOREIGN KEY ("submittedByUserId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Payment" ADD CONSTRAINT "Payment_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Payment" ADD CONSTRAINT "Payment_verifiedByUserId_fkey" FOREIGN KEY ("verifiedByUserId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PaymentFeeLine" ADD CONSTRAINT "PaymentFeeLine_sectionId_fkey" FOREIGN KEY ("sectionId") REFERENCES "PaymentFeeSection"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PaymentSectionTransaction" ADD CONSTRAINT "PaymentSectionTransaction_sectionId_fkey" FOREIGN KEY ("sectionId") REFERENCES "PaymentFeeSection"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PaymentSectionAllocation" ADD CONSTRAINT "PaymentSectionAllocation_transactionId_fkey" FOREIGN KEY ("transactionId") REFERENCES "PaymentSectionTransaction"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PaymentSectionAllocation" ADD CONSTRAINT "PaymentSectionAllocation_feeLineId_fkey" FOREIGN KEY ("feeLineId") REFERENCES "PaymentFeeLine"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PaymentSectionReceipt" ADD CONSTRAINT "PaymentSectionReceipt_transactionId_fkey" FOREIGN KEY ("transactionId") REFERENCES "PaymentSectionTransaction"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StatusHistory" ADD CONSTRAINT "StatusHistory_applicationId_fkey" FOREIGN KEY ("applicationId") REFERENCES "Application"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StatusHistory" ADD CONSTRAINT "StatusHistory_changedById_fkey" FOREIGN KEY ("changedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ApplicationNote" ADD CONSTRAINT "ApplicationNote_applicationId_fkey" FOREIGN KEY ("applicationId") REFERENCES "Application"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ApplicationNote" ADD CONSTRAINT "ApplicationNote_authorId_fkey" FOREIGN KEY ("authorId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Notification" ADD CONSTRAINT "Notification_applicationId_fkey" FOREIGN KEY ("applicationId") REFERENCES "Application"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Notification" ADD CONSTRAINT "Notification_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Notification" ADD CONSTRAINT "Notification_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ActivityLog" ADD CONSTRAINT "ActivityLog_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ActivityLog" ADD CONSTRAINT "ActivityLog_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ExtractionLog" ADD CONSTRAINT "ExtractionLog_documentId_fkey" FOREIGN KEY ("documentId") REFERENCES "Document"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ExtractionLog" ADD CONSTRAINT "ExtractionLog_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Subscription" ADD CONSTRAINT "Subscription_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LOE" ADD CONSTRAINT "LOE_applicationId_fkey" FOREIGN KEY ("applicationId") REFERENCES "Application"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LOE" ADD CONSTRAINT "LOE_generatedById_fkey" FOREIGN KEY ("generatedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EmailLog" ADD CONSTRAINT "EmailLog_applicationId_fkey" FOREIGN KEY ("applicationId") REFERENCES "Application"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Intake" ADD CONSTRAINT "Intake_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Intake" ADD CONSTRAINT "Intake_parentIntakeId_fkey" FOREIGN KEY ("parentIntakeId") REFERENCES "Intake"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Intake" ADD CONSTRAINT "Intake_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Intake" ADD CONSTRAINT "Intake_universityId_fkey" FOREIGN KEY ("universityId") REFERENCES "University"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Intake" ADD CONSTRAINT "Intake_updatedById_fkey" FOREIGN KEY ("updatedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "IntakeAuditLog" ADD CONSTRAINT "IntakeAuditLog_intakeId_fkey" FOREIGN KEY ("intakeId") REFERENCES "Intake"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "IntakeAuditLog" ADD CONSTRAINT "IntakeAuditLog_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "IntakeAuditLog" ADD CONSTRAINT "IntakeAuditLog_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "IntakeSetting" ADD CONSTRAINT "IntakeSetting_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Invoice" ADD CONSTRAINT "Invoice_applicationId_fkey" FOREIGN KEY ("applicationId") REFERENCES "Application"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Invoice" ADD CONSTRAINT "Invoice_generatedByUserId_fkey" FOREIGN KEY ("generatedByUserId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Invoice" ADD CONSTRAINT "Invoice_originalInvoiceId_fkey" FOREIGN KEY ("originalInvoiceId") REFERENCES "Invoice"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Invoice" ADD CONSTRAINT "Invoice_paymentId_fkey" FOREIGN KEY ("paymentId") REFERENCES "Payment"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Invoice" ADD CONSTRAINT "Invoice_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "Student"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Invoice" ADD CONSTRAINT "Invoice_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InvoiceAuditLog" ADD CONSTRAINT "InvoiceAuditLog_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InvoiceItem" ADD CONSTRAINT "InvoiceItem_invoiceId_fkey" FOREIGN KEY ("invoiceId") REFERENCES "Invoice"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InvoiceRequest" ADD CONSTRAINT "InvoiceRequest_applicationId_fkey" FOREIGN KEY ("applicationId") REFERENCES "Application"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InvoiceRequest" ADD CONSTRAINT "InvoiceRequest_paymentId_fkey" FOREIGN KEY ("paymentId") REFERENCES "Payment"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InvoiceRequest" ADD CONSTRAINT "InvoiceRequest_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "Student"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InvoiceRequest" ADD CONSTRAINT "InvoiceRequest_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InvoiceSequence" ADD CONSTRAINT "InvoiceSequence_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LateIntakeApproval" ADD CONSTRAINT "LateIntakeApproval_applicationId_fkey" FOREIGN KEY ("applicationId") REFERENCES "Application"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LateIntakeApproval" ADD CONSTRAINT "LateIntakeApproval_intakeId_fkey" FOREIGN KEY ("intakeId") REFERENCES "Intake"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LateIntakeApproval" ADD CONSTRAINT "LateIntakeApproval_requestedById_fkey" FOREIGN KEY ("requestedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LateIntakeApproval" ADD CONSTRAINT "LateIntakeApproval_reviewedById_fkey" FOREIGN KEY ("reviewedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LateIntakeApproval" ADD CONSTRAINT "LateIntakeApproval_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_UniversityAssignments" ADD CONSTRAINT "_UniversityAssignments_A_fkey" FOREIGN KEY ("A") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_UniversityAssignments" ADD CONSTRAINT "_UniversityAssignments_B_fkey" FOREIGN KEY ("B") REFERENCES "University"("id") ON DELETE CASCADE ON UPDATE CASCADE;
