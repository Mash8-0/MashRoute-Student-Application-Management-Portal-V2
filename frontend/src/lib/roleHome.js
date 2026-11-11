// One definition of where each person starts. Login, Home (for signed-in visitors) and the router all use it, so a role
// never lands on a different screen depending on how it arrived.
export function roleHome(user) {
  if (!user) return '/login';
  const status = user.tenant?.status;
  if (status === 'PENDING') return '/pending';
  if (status === 'REJECTED') return '/rejected';
  if (user.role === 'SUPER_ADMIN') return '/super-admin';
  if (user.role === 'REGISTERED_AGENT') return '/agent/commissions';
  return '/dashboard'; // tenant admins see the work queue; staff see their task workspace (WorkDashboard in App.jsx)
}

export const ROLE_LABEL = {
  SUPER_ADMIN: 'Platform administrator',
  TENANT_ADMIN: 'Tenant administrator',
  STAFF: 'Staff',
  REGISTERED_AGENT: 'Registered agent',
};
