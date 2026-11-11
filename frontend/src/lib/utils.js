import { clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';
import { format, formatDistanceToNow, parseISO } from 'date-fns';

export function cn(...inputs) {
  return twMerge(clsx(inputs));
}

export const formatDate = (date, fmt = 'MMM d, yyyy') => {
  if (!date) return '—';
  try {
    return format(typeof date === 'string' ? parseISO(date) : date, fmt);
  } catch {
    return '—';
  }
};

export const timeAgo = (date) => {
  if (!date) return '—';
  try {
    return formatDistanceToNow(typeof date === 'string' ? parseISO(date) : date, { addSuffix: true });
  } catch {
    return '—';
  }
};

export const formatCurrency = (amount, currency = 'USD') => {
  if (amount === null || amount === undefined) return '—';
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency,
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format(Number(amount));
};

export const formatFileSize = (bytes) => {
  if (!bytes) return '—';
  const units = ['B', 'KB', 'MB', 'GB'];
  let size = bytes;
  let i = 0;
  while (size >= 1024 && i < units.length - 1) {
    size /= 1024;
    i++;
  }
  return `${size.toFixed(1)} ${units[i]}`;
};

// Portal-wide unique student identity: "MRSM-{PASSPORT} {NAME}".
// Also the name of the student's Google Drive folder.
export const studentUniqueId = (student) => {
  if (!student) return '—';
  const passport = (student.passportNumber || 'NOPASS').trim().toUpperCase();
  const name = (student.fullName || 'STUDENT').trim().toUpperCase();
  return `MRSM-${passport} ${name}`;
};

export const getInitials = (name) => {
  if (!name) return '?';
  return name
    .split(' ')
    .map((n) => n[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();
};

export const getStatusColor = (status) => {
  if (['COMPLETED', 'ACCEPTED', 'PAID', 'VERIFIED', 'ACTIVE', 'SETTLED', 'LOE_APPROVED', 'EMGS_APPROVED', 'EVAL_APPROVED', 'VISA_APPROVED'].includes(status)) return 'bg-success/10 text-success';
  if (['REJECTED', 'OVERDUE', 'FAILED', 'EXPIRED', 'SUSPENDED'].includes(status)) return 'bg-destructive/10 text-destructive';
  if (['PENDING', 'AWAITING_VERIFICATION', 'AWAITING_OFFER_LETTER', 'PAYMENT_PENDING', 'LOE_PROCESSING', 'PARTIAL', 'PROOF_UPLOADED', 'UNDER_REVIEW', 'UNDER_VERIFICATION', 'PARTIALLY_PAID'].includes(status)) return 'bg-warning/10 text-warning';
  if (['DRAFT', 'CANCELLED', 'NOT_CONFIGURED'].includes(status)) return 'bg-muted text-muted-foreground';
  return 'bg-primary/10 text-primary';
};

export const getPriorityColor = (priority) => ({
  LOW: 'text-muted-foreground',
  MEDIUM: 'text-primary',
  HIGH: 'text-warning',
  URGENT: 'text-destructive',
}[priority] || 'text-muted-foreground');

export const formatStatusLabel = (status) => {
  if (!status) return '—';
  return STATUS_LABEL_MAP[status] || status
    .split('_')
    .map((w) => w.charAt(0) + w.slice(1).toLowerCase())
    .join(' ');
};

// Active workflow statuses (shown in dropdowns)
export const APPLICATION_STATUSES = [
  'SUBMITTED', 'ACCEPTED', 'AWAITING_VERIFICATION',
  'SENT_TO_UNIVERSITY', 'AWAITING_OFFER_LETTER', 'OFFER_LETTER_ISSUED',
  'EMGS_PROCESSING', 'COMPLETED', 'REJECTED',
];

// Status labels for display (overrides the generic split/capitalize)
const STATUS_LABEL_MAP = {
  SUBMITTED: 'Submitted',
  ACCEPTED: 'Accepted',
  AWAITING_VERIFICATION: 'Awaiting Verification',
  SENT_TO_UNIVERSITY: 'Sent to University',
  AWAITING_OFFER_LETTER: 'Awaiting Offer Letter',
  OFFER_LETTER_ISSUED: 'Offer Letter Issued',
  EMGS_PROCESSING: 'EMGS Processing',
  COMPLETED: 'Completed',
  REJECTED: 'Rejected',
  // Legacy
  DRAFT: 'Draft',
  LOE_PROCESSING: 'LOE Processing',
  LOE_APPROVED: 'LOE Approved',
  PAYMENT_PENDING: 'Payment Pending',
  EMGS_SUBMITTED: 'EMGS Submitted',
  EMGS_APPROVED: 'EMGS Approved',
  EVAL_APPROVED: 'Eval Approved',
  VISA_APPROVED: 'Visa Approved',
  AIRPORT_CLEARANCE: 'Airport Clearance',
};

// Pre-EMGS workflow stages for text timeline
export const WORKFLOW_STAGES = [
  { status: 'SUBMITTED', label: 'Application Submitted' },
  { status: 'ACCEPTED', label: 'Application Accepted' },
  { status: 'AWAITING_VERIFICATION', label: 'Awaiting Verification' },
  { status: 'SENT_TO_UNIVERSITY', label: 'Sent to University' },
  { status: 'AWAITING_OFFER_LETTER', label: 'Awaiting Offer Letter' },
  { status: 'OFFER_LETTER_ISSUED', label: 'Offer Letter Issued' },
];

// EMGS percentage stages (shown after invoice is issued)
export const EMGS_STAGES = [
  { pct: 0, label: 'Application Created' },
  { pct: 5, label: 'Pending Submission of Payment Proof' },
  { pct: 10, label: 'Documents in Process' },
  { pct: 15, label: 'Documents Processing in EMGS' },
  { pct: 32, label: 'Documents Processing in EMGS' },
  { pct: 35, label: 'EMGS Approved' },
  { pct: 70, label: 'eVAL Approved' },
  { pct: 80, label: 'Medical Passed' },
  { pct: 90, label: 'Endorsement in Progress' },
  { pct: 100, label: 'Application Successful' },
];

// ── Post-eVAL workflow (NOT percentage-based) ──
// A separate action/checklist section that unlocks once 70% eVAL Approved is
// reached. It does not change the EMGS percentage number.
export const POST_EVAL_UNLOCK_PCT = 70;

export const POST_EVAL_STAGES = [
  { value: 'AWAITING_EVISA', label: 'Awaiting eVisa' },
  { value: 'EVISA_APPROVED', label: 'eVisa Approved' },
  { value: 'UNDER_ARRIVAL', label: 'Preparing arrival' },
  { value: 'ARRIVAL_COMPLETED', label: 'Arrival Completed' },
];

// Order index helper — for "is this stage reached?" comparisons.
export const postEvalIndex = (status) =>
  POST_EVAL_STAGES.findIndex((s) => s.value === status);

export const DOCUMENT_TYPES = [
  { value: 'PASSPORT', label: 'Passport' },
  { value: 'SSC_CERTIFICATE', label: 'SSC Certificate' },
  { value: 'HSC_CERTIFICATE', label: 'HSC Certificate' },
  { value: 'DIPLOMA', label: 'Diploma' },
  { value: 'BACHELOR_DEGREE', label: "Bachelor's Degree" },
  { value: 'MASTERS_DEGREE', label: "Master's Degree" },
  { value: 'TRANSCRIPT', label: 'Transcript' },
  { value: 'BANK_STATEMENT', label: 'Bank Statement' },
  { value: 'IELTS_CERTIFICATE', label: 'IELTS Certificate' },
  { value: 'PTE_CERTIFICATE', label: 'PTE Certificate' },
  { value: 'MOI_CERTIFICATE', label: 'MOI Certificate' },
  { value: 'PHOTO', label: 'Photo' },
  { value: 'OFFER_LETTER', label: 'Offer Letter' },
  { value: 'EMGS_DOCUMENT', label: 'EMGS Document' },
  { value: 'EVAL_DOCUMENT', label: 'EVAL Document' },
  { value: 'VISA_DOCUMENT', label: 'Visa Document' },
  { value: 'MEDICAL_CERTIFICATE', label: 'Medical Certificate' },
  { value: 'ADDITIONAL', label: 'Additional' },
  { value: 'PASSPORT_FULL_SCAN', label: 'Full Scanned Copy of Passport' },
  { value: 'ACADEMIC_DOCUMENTS', label: 'Academic Documents' },
  { value: 'ENGLISH_PROFICIENCY', label: 'English Proficiency Certificate' },
];
