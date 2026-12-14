import { Link, useLocation } from 'react-router-dom';
import { ShieldAlert, ArrowLeft } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';

export default function AccessDenied() {
  const { user } = useAuth();
  const location = useLocation();
  const requiredRoles = location.state?.requiredRoles || ['Admin', 'Manager'];

  return (
    <div className="min-h-screen flex items-center justify-center bg-[#F8FAFC] dark:bg-[#0B1220] px-4">
      <div className="enterprise-card max-w-md w-full p-8 text-center">
        <div className="mx-auto h-14 w-14 rounded-full bg-[#DC4545]/15 text-[#DC4545] flex items-center justify-center mb-5">
          <ShieldAlert className="h-7 w-7" />
        </div>
        <span className="text-xs font-semibold uppercase tracking-widest text-[#DC4545]">
          403 — Access Denied
        </span>
        <h1 className="mt-2 text-2xl font-bold text-slate-900 dark:text-white">
          Insufficient Role Permissions
        </h1>
        <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
          Your current demonstration role (
          <span className="font-semibold text-slate-900 dark:text-white">{user?.role || 'Guest'}</span>
          ) does not have permission to view this section. Required:{' '}
          <span className="font-medium">{requiredRoles.join(' or ')}</span>.
        </p>
        <p className="mt-3 text-xs text-slate-500 bg-slate-100 dark:bg-[#111D32] rounded-lg p-2.5">
          Note: Role checks shown here are UI-only demonstration controls, not server-enforced authorization.
        </p>
        <div className="mt-6 flex items-center justify-center gap-3">
          <Link to="/dashboard" className="btn-primary">
            <ArrowLeft className="h-4 w-4" />
            Return to Dashboard
          </Link>
        </div>
      </div>
    </div>
  );
}
