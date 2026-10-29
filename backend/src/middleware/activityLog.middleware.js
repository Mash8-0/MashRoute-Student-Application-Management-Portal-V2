const prisma = require('../config/database');
const logger = require('../config/logger');

const logActivity = (action, entity) => async (req, res, next) => {
  const originalJson = res.json.bind(res);

  res.json = function (data) {
    if (data?.success && req.user) {
      const entityId =
        req.params.id ||
        data?.data?.id ||
        data?.data?.application?.id ||
        data?.data?.student?.id;

      prisma.activityLog
        .create({
          data: {
            tenantId: req.tenantId || req.user.tenantId || null,
            userId: req.user.id,
            action,
            entity,
            entityId: entityId || null,
            newValue: req.body ? (entity === 'Student' ? {changedFields:Object.keys(req.body).filter(k=>!['revision','creationKey'].includes(k))} : sanitizeBody(req.body)) : null,
            ipAddress: req.ip,
            userAgent: req.headers['user-agent']?.substring(0, 255),
          },
        })
        .catch((err) => logger.error('Activity log write failed'));
    }
    return originalJson(data);
  };

  next();
};

const sanitizeBody = (body) => {
  const sensitive = /password|token|secret|passport|document|extracted|content|accountNumber/i;
  const clean = (value) => Array.isArray(value) ? value.map(clean) : value && typeof value === 'object'
    ? Object.fromEntries(Object.entries(value).map(([key, val]) => [key, sensitive.test(key) ? '[REDACTED]' : clean(val)])) : value;
  return clean(body);
};

module.exports = { logActivity };
