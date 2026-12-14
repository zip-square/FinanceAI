import { Sun, Moon, Shield, Server, UserCheck } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { ROLES, ROLE_PERMISSIONS } from '../../data/mockUsers';
import { API_BASE_URL, USE_MOCK_API } from '../../services/apiClient';

export default function Settings() {
  const { user, switchDemoRole } = useAuth();
  const { isDark, toggleTheme } = useTheme();

  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Platform Settings</h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Manage appearance, demonstration role preview, and backend API configuration status.
        </p>
      </div>

      {/* Appearance */}
      <div className="enterprise-card p-6 flex items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-semibold text-slate-900 dark:text-white">
            Interface Theme
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Switch between the dark navy enterprise theme (#0B1220) and light mode (#F8FAFC).
          </p>
        </div>
        <button onClick={toggleTheme} className="btn-secondary">
          {isDark ? <Sun className="h-4 w-4 text-amber-400" /> : <Moon className="h-4 w-4" />}
          {isDark ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
        </button>
      </div>

      {/* Demonstration Role Switcher */}
      <div className="enterprise-card p-6 space-y-4">
        <div className="flex items-start gap-3">
          <div className="h-10 w-10 rounded-lg bg-[#2563EB]/10 text-[#2563EB] flex items-center justify-center shrink-0">
            <Shield className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              Demonstration Role Switcher
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Preview role-based navigation visibility (e.g., User Management is visible only to
              Admin and Manager roles). This is a UI-only demonstration control.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {ROLES.map((role) => {
            const active = user?.role === role;
            return (
              <button
                key={role}
                onClick={() => switchDemoRole(role)}
                className={`rounded-xl border p-3.5 text-left transition-all ${
                  active
                    ? 'border-[#2563EB] bg-[#2563EB]/10 ring-1 ring-[#2563EB]'
                    : 'border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-[#111D32]'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-sm font-semibold text-slate-900 dark:text-white">
                    {role}
                  </span>
                  {active && <UserCheck className="h-4 w-4 text-[#2563EB]" />}
                </div>
                <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400 leading-snug">
                  {ROLE_PERMISSIONS[role].description}
                </p>
              </button>
            );
          })}
        </div>
      </div>

      {/* Platform Status Info */}
      <div className="enterprise-card p-6 space-y-3">
        <div className="flex items-center gap-2.5">
          <Server className="h-5 w-5 text-[#2563EB]" />
          <h2 className="text-base font-semibold text-slate-900 dark:text-white">
            Workspace Service Status
          </h2>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          <div className="rounded-lg bg-slate-50 dark:bg-[#111D32] p-3 border border-slate-200 dark:border-slate-700/60">
            <span className="text-slate-400">Connection</span>
            <p className="mt-1 font-semibold text-slate-800 dark:text-slate-200">
              {USE_MOCK_API ? 'Offline Preview' : 'Live Encrypted Cloud'}
            </p>
          </div>
          <div className="rounded-lg bg-slate-50 dark:bg-[#111D32] p-3 border border-slate-200 dark:border-slate-700/60">
            <span className="text-slate-400">Service Mode</span>
            <p className="mt-1 font-semibold text-[#16A34A]">
              {USE_MOCK_API ? 'Preview Mode' : 'Live Intelligence Active'}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
