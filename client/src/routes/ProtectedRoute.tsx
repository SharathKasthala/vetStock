import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '@/features/auth/AuthProvider';
import type { UserRole } from '@/api/auth';

type Props = {
  /** Roles allowed on these pages. Leave empty to allow any logged-in user. */
  roles?: UserRole[];
};

export function ProtectedRoute({ roles }: Props) {
  const { user, isLoading } = useAuth();
  const location = useLocation();

  if (isLoading) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center text-sm text-ink-muted">
        Loading…
      </div>
    );
  }

  if (!user) {
    // Remember where they were going, so login can send them back there.
    return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  }

  if (roles && roles.length > 0 && !roles.includes(user.role)) {
    return (
      <div className="max-w-md">
        <h1 className="text-2xl font-bold">No access</h1>
        <p className="mt-2 text-sm text-ink-muted">
          Your role doesn’t allow this page. Ask the owner if you need access.
        </p>
      </div>
    );
  }

  return <Outlet />;
}