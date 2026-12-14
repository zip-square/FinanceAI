import { Link } from 'react-router-dom';
import { Lock, LogIn } from 'lucide-react';

export default function Unauthorized() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-[#F8FAFC] dark:bg-[#0B1220] px-4">
      <div className="enterprise-card max-w-md w-full p-8 text-center">
        <div className="mx-auto h-14 w-14 rounded-full bg-[#2563EB]/15 text-[#2563EB] flex items-center justify-center mb-5">
          <Lock className="h-7 w-7" />
        </div>
        <span className="text-xs font-semibold uppercase tracking-widest text-[#2563EB]">
          401 — Unauthorized
        </span>
        <h1 className="mt-2 text-2xl font-bold text-slate-900 dark:text-white">
          Authentication Required
        </h1>
        <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
          Your session is not active. Please sign in with a demonstration account to access the
          FinTechPulse Intelligence Platform.
        </p>
        <p className="mt-3 text-xs text-slate-500 dark:text-slate-500 bg-slate-100 dark:bg-[#111D32] rounded-lg p-2.5">
          Frontend Demo Gate: Real JWT verification will be connected by the backend team.
        </p>
        <div className="mt-6 flex justify-center">
          <Link to="/login" className="btn-primary">
            <LogIn className="h-4 w-4" />
            Go to Login
          </Link>
        </div>
      </div>
    </div>
  );
}
