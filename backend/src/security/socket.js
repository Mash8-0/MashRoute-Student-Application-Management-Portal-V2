const { verifyAccessToken } = require("../utils/tokenUtils");
const prisma = require("../config/database");
function installSocketAuth(io, db = prisma, verify = verifyAccessToken) {
  io.use(async (socket, next) => {
    try {
      const token = socket.handshake.auth?.token;
      if (!token) throw new Error();
      const decoded = verify(token);
      const user = await db.user.findFirst({
        where: { id: decoded.id, isActive: true, deletedAt: null },
        include: { tenant: { select: { status: true } } },
      });
      if (
        !user ||
        (user.role !== "SUPER_ADMIN" && user.tenant?.status !== "ACTIVE")
      )
        throw new Error();
      socket.data.user = {
        id: user.id,
        role: user.role,
        tenantId: user.tenantId,
      };
      // A socket may not outlive its access token.
      const remaining = decoded.exp * 1000 - Date.now();
      if (!(remaining > 0)) throw new Error();
      const timer = setTimeout(
        () => socket.disconnect(true),
        Math.min(remaining, 2147483647),
      );
      timer.unref?.();
      socket.once("disconnect", () => clearTimeout(timer));
      next();
    } catch {
      next(new Error("Authentication required"));
    }
  });
  io.on("connection", (socket) => {
    const user = socket.data.user;
    socket.join(`user:${user.id}`);
    // Tenant-wide payloads contain administrative data. Other users receive personal events.
    if (user.role === "TENANT_ADMIN" && user.tenantId)
      socket.join(`tenant:${user.tenantId}`);
    // Client room-selection events are deliberately unsupported.
  });
}
module.exports = { installSocketAuth };
