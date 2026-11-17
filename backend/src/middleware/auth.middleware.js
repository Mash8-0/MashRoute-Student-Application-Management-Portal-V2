const { verifyAccessToken } = require('../utils/tokenUtils');
const ApiResponse = require('../utils/apiResponse');
const prisma = require('../config/database');
const { Prisma } = require('@prisma/client');

// A company that is still awaiting approval (or was not approved) can sign in, but may only reach the two routes that let it
// see its own status and sign out. Everything else keeps requiring an ACTIVE company.
const GATED_MESSAGE = {
  PENDING: 'Your company is awaiting approval',
  REJECTED: 'Your company request was not approved',
};

const build = ({ allowGated }) => async (req, res, next) => {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return ApiResponse.unauthorized(res, 'No token provided');
    }

    const token = authHeader.split(' ')[1];
    const decoded = verifyAccessToken(token);

    const user = await prisma.user.findUnique({
      where: { id: decoded.id, deletedAt: null },
      select: {
        id: true,
        email: true,
        firstName: true,
        lastName: true,
        role: true,
        tenantId: true,
        isActive: true,
        avatar: true,
        tenant: {
          select: { id: true, name: true, slug: true, status: true, plan: true },
        },
      },
    });

    if (!user) return ApiResponse.unauthorized(res, 'User not found');
    const isGated = allowGated && (user.tenant?.status === 'PENDING' || user.tenant?.status === 'REJECTED');
    if (!user.isActive && !isGated) return ApiResponse.unauthorized(res, 'Account deactivated');
    if (user.tenantId && user.tenant?.status !== 'ACTIVE') {
      const gated = GATED_MESSAGE[user.tenant?.status];
      if (!(allowGated && gated)) return ApiResponse.forbidden(res, gated || 'Tenant account is suspended');
    }

    req.user = user;
    const originalJson = res.json.bind(res);
    res.json = (body) => {
      const filter = (value) => {
        if (Array.isArray(value)) return value.filter(v => !v?.isPrivate || ['TENANT_ADMIN', 'SUPER_ADMIN'].includes(user.role) || v.authorId === user.id).map(filter);
        if (!value || typeof value !== 'object' || value instanceof Date || Prisma.Decimal.isDecimal(value)) return value;
        return Object.fromEntries(Object.entries(value).map(([key, val]) => [key, filter(val)]));
      };
      return originalJson(filter(body));
    };
    next();
  } catch (err) {
    if (err.name === 'TokenExpiredError') {
      return ApiResponse.unauthorized(res, 'Token expired');
    }
    return ApiResponse.unauthorized(res, 'Invalid token');
  }
};

const authenticate = build({ allowGated: false });
const authenticateAllowGated = build({ allowGated: true });

const authorize = (...roles) => {
  return (req, res, next) => {
    if (!req.user) return ApiResponse.unauthorized(res);
    if (!roles.includes(req.user.role)) {
      return ApiResponse.forbidden(res, 'Insufficient permissions');
    }
    next();
  };
};

module.exports = { authenticate, authenticateAllowGated, authorize };
