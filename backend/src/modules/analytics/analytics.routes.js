const express = require('express');
const router = express.Router();
const prisma = require('../../config/database');
const ApiResponse = require('../../utils/apiResponse');
const asyncHandler = require('../../utils/asyncHandler');
const { authenticate, authorize } = require('../../middleware/auth.middleware');
const { tenantContext } = require('../../middleware/tenant.middleware');
const workspaceService = require('../workspace/workspace.service');
const financeReports = require('../finance/ledger/reports');
const access = require('../../security/access');

router.use(authenticate, tenantContext);

// Tenant dashboard analytics
router.get('/dashboard', authorize('SUPER_ADMIN','TENANT_ADMIN'), asyncHandler(async (req, res) => {
  const tenantId = req.tenantId;
  // SUPER_ADMIN has tenantId null → omit tenant filter to aggregate across all tenants
  const t = tenantId ? { tenantId } : {};

  const [
    totalStudents,
    totalApplications,
    applicationsByStatus,
    recentApplications,
    paymentStats,
    agentPerformance,
    invoiceTotal,
    invoicePaid,
    invoicePending,
    invoiceOverdue,
    monthlyApplications,
  ] = await Promise.all([
    prisma.student.count({ where: { ...t, deletedAt: null } }),
    prisma.application.count({ where: { ...t, deletedAt: null } }),
    prisma.application.groupBy({
      by: ['status'],
      where: { ...t, deletedAt: null },
      _count: { status: true },
    }),
    prisma.application.findMany({
      where: { ...t, deletedAt: null },
      orderBy: { createdAt: 'desc' },
      take: 5,
      include: {
        student: { select: { fullName: true } },
        university: { select: { name: true } },
      },
    }),
    prisma.payment.aggregate({
      where: { ...t, status: 'PAID' },
      _count: { id: true },
    }),
    prisma.user.findMany({
      where: { ...t, role: 'STAFF', deletedAt: null },
      select: {
        id: true,
        firstName: true,
        lastName: true,
        // Workload is what is still open: removed and finished applications are not work.
        _count: { select: { assignedApplications: { where: { deletedAt: null, status: { notIn: ['COMPLETED', 'REJECTED'] } } } } },
      },
    }),
    prisma.invoice.count({ where: { ...t } }),
    prisma.invoice.count({ where: { ...t, status: 'PAID' } }),
    prisma.invoice.count({ where: { ...t, status: { in: ['DRAFT', 'ISSUED', 'UNPAID', 'DUE'] } } }),
    prisma.invoice.count({ where: { ...t, status: { in: ['ISSUED', 'UNPAID', 'DUE'] }, dueDate: { lt: new Date() } } }),
    // Last 6 months application volume (tenant-scoped when applicable)
    tenantId
      ? prisma.$queryRaw`
          SELECT
            TO_CHAR(DATE_TRUNC('month', "createdAt"), 'Mon YYYY') as month,
            CAST(COUNT(*) AS INTEGER) as count
          FROM "Application"
          WHERE "tenantId" = ${tenantId}
            AND "deletedAt" IS NULL
            AND "createdAt" >= NOW() - INTERVAL '6 months'
          GROUP BY DATE_TRUNC('month', "createdAt")
          ORDER BY DATE_TRUNC('month', "createdAt")
        `
      : prisma.$queryRaw`
          SELECT
            TO_CHAR(DATE_TRUNC('month', "createdAt"), 'Mon YYYY') as month,
            CAST(COUNT(*) AS INTEGER) as count
          FROM "Application"
          WHERE "deletedAt" IS NULL
            AND "createdAt" >= NOW() - INTERVAL '6 months'
          GROUP BY DATE_TRUNC('month', "createdAt")
          ORDER BY DATE_TRUNC('month', "createdAt")
        `,
  ]);

  const statusMap = applicationsByStatus.reduce((acc, item) => {
    acc[item.status] = item._count.status;
    return acc;
  }, {});

  return ApiResponse.success(res, {
    overview: {
      totalStudents,
      totalApplications,
      paidInvoices: paymentStats._count.id,
      pending: statusMap.DRAFT || 0,
      approved: statusMap.VISA_APPROVED || 0,
      completed: statusMap.COMPLETED || 0,
      rejected: statusMap.REJECTED || 0,
      arrival: (statusMap.AIRPORT_CLEARANCE || 0) + (statusMap.COMPLETED || 0),
      invoices: {
        total: invoiceTotal,
        paid: invoicePaid,
        pending: invoicePending,
        overdue: invoiceOverdue,
      },
    },
    applicationsByStatus,
    recentApplications,
    agentPerformance,
    monthlyApplications,
  });
}));

// Applications that need an administrator's attention, with the exact missing documents and sections
router.get('/attention', authorize('SUPER_ADMIN', 'TENANT_ADMIN'), asyncHandler(async (req, res) => {
  return ApiResponse.success(res, await require('./attention').attention(req.tenantId));
}));

// Super admin global stats
router.get('/global', authorize('SUPER_ADMIN'), asyncHandler(async (req, res) => {
  const [
    totalTenants,
    activeTenants,
    totalUsers,
    totalStudents,
    totalApplications,
    byPlan,
    recentTenants,
  ] = await Promise.all([
    prisma.tenant.count({ where: { deletedAt: null } }),
    prisma.tenant.count({ where: { status: 'ACTIVE', deletedAt: null } }),
    prisma.user.count({ where: { deletedAt: null } }),
    prisma.student.count({ where: { deletedAt: null } }),
    prisma.application.count({ where: { deletedAt: null } }),
    prisma.tenant.groupBy({
      by: ['plan'],
      where: { deletedAt: null },
      _count: { plan: true },
    }),
    prisma.tenant.findMany({
      where: { deletedAt: null },
      orderBy: { createdAt: 'desc' },
      take: 5,
      select: { id: true, name: true, status: true, plan: true, createdAt: true },
    }),
  ]);

  return ApiResponse.success(res, {
    overview: { totalTenants, activeTenants, totalUsers, totalStudents, totalApplications },
    byPlan,
    recentTenants,
  });
}));

// Notifications
router.get('/notifications', asyncHandler(async (req, res) => {
  const notifications = await prisma.notification.findMany({
    where: { userId: req.user.id },
    orderBy: { createdAt: 'desc' },
    take: 50,
  });
  return ApiResponse.success(res, notifications);
}));

router.patch('/notifications/:id/read', asyncHandler(async (req, res) => {
  await prisma.notification.updateMany({
    where: { id: req.params.id, userId: req.user.id },
    data: { isRead: true, readAt: new Date() },
  });
  return ApiResponse.success(res, null, 'Notification marked as read');
}));

router.patch('/notifications/read-all', asyncHandler(async (req, res) => {
  await prisma.notification.updateMany({
    where: { userId: req.user.id, isRead: false },
    data: { isRead: true, readAt: new Date() },
  });
  return ApiResponse.success(res, null, 'All notifications marked as read');
}));

// Activity log
router.get('/activity-logs', authorize('TENANT_ADMIN', 'SUPER_ADMIN'), asyncHandler(async (req, res) => {
  const { page = 1, limit = 20 } = req.query;
  const skip = (parseInt(page) - 1) * parseInt(limit);

  const where = req.user.role === 'SUPER_ADMIN'
    ? {}
    : { tenantId: req.tenantId };

  const logs = await prisma.activityLog.findMany({
    where,
    orderBy: { createdAt: 'desc' },
    skip,
    take: parseInt(limit),
    include: { user: { select: { firstName: true, lastName: true, role: true } } },
  });

  return ApiResponse.success(res, logs);
}));

// Upcoming deadlines for the signed-in user (tasks due soon, overdue, etc.)
router.get('/upcoming-deadlines', authorize('SUPER_ADMIN', 'TENANT_ADMIN', 'STAFF'), asyncHandler(async (req, res) => {
  const viewer = req.user;
  const tenantId = req.tenantId;
  const { view = 'deadlines', limit = 10 } = req.query;
  if (!['deadlines', 'soon', 'overdue'].includes(view)) access.fail('Choose a valid deadline view', 400);

  // Use the existing task list logic from workspace service
  const result = await workspaceService.listTasks(viewer, tenantId, {
    view,
    limit: parseInt(limit),
    page: 1,
  });

  // Resolve labels under the same ownership rules as the task list, including
  // legacy task records whose student/application references may disagree.
  const scope = access.tenantScope(viewer, tenantId);
  const [applications, students] = await Promise.all([
    prisma.application.findMany({ where: { ...scope, deletedAt: null,
      id: { in: result.rows.map(row => row.applicationId).filter(Boolean) }, AND: [access.applicationScope(viewer)] },
      select: { id: true, referenceNo: true } }),
    prisma.student.findMany({ where: { ...scope, deletedAt: null,
      id: { in: result.rows.map(row => row.studentId).filter(Boolean) }, AND: [access.studentScope(viewer)] },
      select: { id: true, fullName: true } }),
  ]);
  const applicationNames = new Map(applications.map(row => [row.id, row.referenceNo]));
  const studentNames = new Map(students.map(row => [row.id, row.fullName]));
  const items = result.rows.map(row => ({ ...row,
    applicationRef: applicationNames.get(row.applicationId) || null,
    studentRef: studentNames.get(row.studentId) || null,
  }));

  return ApiResponse.success(res, {
    asOf: new Date(),
    total: result.pagination.total,
    shown: items.length,
    items,
  });
}));

// Finance snapshot for dashboard (earned revenue + outstanding commissions)
router.get('/finance-snapshot', authorize('SUPER_ADMIN', 'TENANT_ADMIN'), asyncHandler(async (req, res) => {
  const tenantId = req.tenantId;
  const user = req.user;
  const { currency = 'MYR' } = req.query;

  // Reuse the canonical ledger: advances are not earned revenue, and university
  // receivables are distinct from amounts the company owes to its agents.
  const report = await financeReports.report(user, tenantId, { currency });
  const summary = report.currencies.find(row => row.currency === currency);
  return ApiResponse.success(res, {
    asOf: report.to,
    currency,
    companyRevenue: summary.companyRevenue,
    netOperatingProfit: summary.netOperatingProfit,
    commissionReceivable: summary.commissionReceivable,
    earnedUnbilled: summary.earnedUnbilled,
    overdueCommissionReceivable: summary.overdueCommissionReceivable,
    basis: report.basis,
  });
}));

module.exports = router;
