import { lazyPage } from './components/common/LazyPage';
import RequestActivity from './components/common/RequestActivity';
const Finance = lazyPage(() => import('./pages/shared/Finance'));
const Communications = lazyPage(() => import('./pages/shared/Communications'));
const Tasks = lazyPage(() => import('./pages/shared/Tasks'));
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { useAuthStore } from './store/authStore';

// Layouts
import AuthLayout from './layouts/AuthLayout';
import AppLayout from './layouts/AppLayout';

// Public pages
const Landing = lazyPage(() => import('./pages/public/Landing'));
const CompanySignup = lazyPage(() => import('./pages/public/CompanySignup'));
const PendingApproval = lazyPage(() => import('./pages/public/PendingApproval'));
const RejectedAccount = lazyPage(() => import('./pages/public/RejectedAccount'));

// Auth pages
const Login = lazyPage(() => import('./pages/auth/Login'));
const ForgotPassword = lazyPage(() => import('./pages/auth/ForgotPassword'));
const ResetPassword = lazyPage(() => import('./pages/auth/ResetPassword'));

// Dashboards
const Dashboard = lazyPage(() => import('./pages/tenant-admin/Dashboard'));
const SuperDashboard = lazyPage(() => import('./pages/super-admin/SuperDashboard'));

// Shared pages
const Students = lazyPage(() => import('./pages/shared/Students'));
const StudentDetail = lazyPage(() => import('./pages/shared/StudentDetail'));
const StudentForm = lazyPage(() => import('./pages/shared/StudentForm'));
const Applications = lazyPage(() => import('./pages/shared/Applications'));
const ApplicationDetail = lazyPage(() => import('./pages/shared/ApplicationDetail'));
const ApplicationForm = lazyPage(() => import('./pages/shared/ApplicationForm'));
const Users = lazyPage(() => import('./pages/shared/Users'));
const Universities = lazyPage(() => import('./pages/shared/Universities'));
const UniversityDetail = lazyPage(() => import('./pages/shared/UniversityDetail'));
const Analytics = lazyPage(() => import('./pages/shared/Analytics'));
const Settings = lazyPage(() => import('./pages/shared/Settings'));
const Agents = lazyPage(() => import('./pages/shared/Agents'));
const AgentCommissionDashboard = lazyPage(() => import('./pages/agent/AgentCommissionDashboard'));
const Restore = lazyPage(() => import('./pages/shared/Restore'));
const IntakeManagement = lazyPage(() => import('./pages/shared/IntakeManagement'));

// Super admin pages
const Tenants = lazyPage(() => import('./pages/super-admin/Tenants'));
const TenantDetail = lazyPage(() => import('./pages/super-admin/TenantDetail'));
const TenantForm = lazyPage(() => import('./pages/super-admin/TenantForm'));
const ActivityLog = lazyPage(() => import('./pages/super-admin/ActivityLog'));
const CompanyApprovals = lazyPage(() => import('./pages/super-admin/CompanyApprovals'));

// Where a pending/rejected company user should be sent (null = full access)
function statusRedirect(user) {
  const status = user?.tenant?.status;
  if (status === 'PENDING') return '/pending';
  if (status === 'REJECTED') return '/rejected';
  return null;
}

// Protected route wrapper
function ProtectedRoute({ children, roles }) {
  const { isAuthenticated, user } = useAuthStore();
  if (!isAuthenticated || !user) return <Navigate to="/login" replace />;
  // Gate pending/rejected company users out of the dashboard.
  const gated = statusRedirect(user);
  if (gated) return <Navigate to={gated} replace />;
  if (roles && !roles.includes(user.role)) return <Navigate to="/unauthorized" replace />;
  return children;
}

// Redirect to role-appropriate dashboard (or pending/rejected screen)
function RoleRedirect() {
  const { user } = useAuthStore();
  if (!user) return <Navigate to="/login" replace />;
  const gated = statusRedirect(user);
  if (gated) return <Navigate to={gated} replace />;
  if (user.role === 'SUPER_ADMIN') return <Navigate to="/super-admin" replace />;
  if (user.role === 'REGISTERED_AGENT') return <Navigate to="/agent/commissions" replace />;
  return <Navigate to="/dashboard" replace />;
}

// Standalone screen accessible only to authenticated users with a given tenant status.
function StatusOnlyRoute({ status, children }) {
  const { isAuthenticated, user } = useAuthStore();
  if (!isAuthenticated || !user) return <Navigate to="/login" replace />;
  if (user.tenant?.status !== status) return <RoleRedirect />;
  return children;
}

// Root: show public landing for guests, redirect authenticated users to their dashboard
function Home() {
  const { isAuthenticated } = useAuthStore();
  return isAuthenticated ? <RoleRedirect /> : <Landing />;
}

function WorkDashboard() { const role = useAuthStore(s => s.user?.role); return role === 'TENANT_ADMIN' ? <Dashboard /> : <Tasks />; }

export default function App() {
  return (
    <BrowserRouter>
      <RequestActivity />
      <Routes>
        {/* Public auth routes */}
        <Route element={<AuthLayout />}>
          <Route path="/login" element={<Login />} />
          <Route path="/forgot-password" element={<ForgotPassword />} />
          <Route path="/reset-password" element={<ResetPassword />} />
        </Route>

        {/* Public landing & company signup */}
        <Route path="/" element={<Home />} />
        <Route path="/signup" element={<CompanySignup />} />

        {/* Pending / rejected company screens (authenticated, status-gated) */}
        <Route
          path="/pending"
          element={
            <StatusOnlyRoute status="PENDING">
              <PendingApproval />
            </StatusOnlyRoute>
          }
        />
        <Route
          path="/rejected"
          element={
            <StatusOnlyRoute status="REJECTED">
              <RejectedAccount />
            </StatusOnlyRoute>
          }
        />

        {/* Tenant Admin + Staff app routes */}
        <Route
          element={
            <ProtectedRoute roles={['TENANT_ADMIN', 'STAFF', 'REGISTERED_AGENT']}>
              <AppLayout />
            </ProtectedRoute>
          }
        >
          <Route path="/finance" element={<Finance />} />
          <Route path="/communications" element={<Communications />} />
          <Route path="/tasks" element={<Tasks />} />
          <Route path="/dashboard" element={<WorkDashboard />} />

          {/* Students — order matters: /students/new must come before /students/:id */}
          <Route path="/students" element={<Students />} />
          <Route path="/students/new" element={<StudentForm />} />
          <Route path="/students/:id" element={<StudentDetail />} />
          <Route path="/students/:id/edit" element={<StudentForm />} />

          {/* Applications — /applications/new before /applications/:id */}
          <Route path="/applications" element={<Applications />} />
          <Route path="/applications/new" element={<ApplicationForm />} />
          <Route path="/applications/:id" element={<ApplicationDetail />} />
          <Route path="/applications/:id/edit" element={<ApplicationForm />} />

          {/* Other modules */}
          <Route path="/payments" element={<Navigate to="/finance" replace />} />
          <Route path="/commission" element={<Navigate to="/finance" replace />} />
          <Route path="/agents" element={<Agents />} />
          <Route path="/users" element={<Users />} />
          <Route path="/universities" element={<Universities />} />
          <Route path="/universities/:id" element={<UniversityDetail />} />
          <Route path="/analytics" element={<Analytics />} />
          <Route path="/intakes" element={<IntakeManagement />} />

          {/* Documents — served from StudentDetail tabs */}
          <Route path="/documents" element={<Navigate to="/students" replace />} />
        </Route>

        <Route element={<ProtectedRoute roles={['REGISTERED_AGENT']}><AppLayout /></ProtectedRoute>}>
          <Route path="/agent/commissions" element={<AgentCommissionDashboard />} />
        </Route>

        {/* Shared URLs have one route declaration so role groups cannot shadow them. */}
        <Route element={<ProtectedRoute roles={['SUPER_ADMIN', 'TENANT_ADMIN', 'STAFF', 'REGISTERED_AGENT']}><AppLayout /></ProtectedRoute>}>
          <Route path="/settings" element={<Settings />} />
          <Route path="/restore" element={<ProtectedRoute roles={['SUPER_ADMIN', 'TENANT_ADMIN']}><Restore /></ProtectedRoute>} />
        </Route>

        {/* Super Admin routes */}
        <Route
          element={
            <ProtectedRoute roles={['SUPER_ADMIN']}>
              <AppLayout />
            </ProtectedRoute>
          }
        >
          <Route path="/super-admin" element={<SuperDashboard />} />
          <Route path="/super-admin/tenants" element={<Tenants />} />
          <Route path="/super-admin/tenants/new" element={<TenantForm />} />
          <Route path="/super-admin/tenants/:id" element={<TenantDetail />} />
          <Route path="/super-admin/tenants/:id/edit" element={<TenantForm />} />
          <Route path="/super-admin/approvals" element={<CompanyApprovals />} />
          <Route path="/super-admin/universities" element={<Universities />} />
          <Route path="/super-admin/universities/:id" element={<UniversityDetail />} />
          <Route path="/super-admin/analytics" element={<Analytics />} />
          <Route path="/super-admin/activity" element={<ActivityLog />} />
        </Route>

        {/* Fallback routes */}
        <Route
          path="/unauthorized"
          element={
            <div className="flex h-screen items-center justify-center">
              <div className="text-center">
                <h1 className="text-2xl font-bold">403 — Unauthorized</h1>
                <p className="mt-2 text-muted-foreground">You don't have permission to access this page.</p>
              </div>
            </div>
          }
        />
        <Route
          path="*"
          element={
            <div className="flex h-screen items-center justify-center">
              <div className="text-center">
                <h1 className="text-2xl font-bold">404 — Not Found</h1>
                <p className="mt-2 text-muted-foreground">This page doesn't exist.</p>
              </div>
            </div>
          }
        />
      </Routes>
    </BrowserRouter>
  );
}
