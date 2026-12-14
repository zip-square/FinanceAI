import { Activity, Moon, Sun, ShieldCheck } from 'lucide-react';
import { useTheme } from '../../context/ThemeContext';
import { USE_MOCK_API } from '../../services/apiClient';

export default function AuthLayout({ title, subtitle, children }) {
  const { isDark, toggleTheme } = useTheme();

  return (
    <div className="min-h-screen flex flex-col lg:flex-row bg-[#F8FAFC] dark:bg-[#0B1220]">
      {/* Left Enterprise Branding Panel */}
      <div className="hidden lg:flex lg:w-[44%] bg-[#111D32] text-white p-10 flex-col justify-between border-r border-slate-800">
        <div>
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-xl bg-[#2563EB] flex items-center justify-center shadow-lg shadow-blue-600/20">
              <Activity className="h-6 w-6 text-white" />
            </div>
            <div>
              <span className="text-xl font-bold tracking-tight">FinTechPulse</span>
              <p className="text-xs text-slate-400">Enterprise Intelligence Platform</p>
            </div>
          </div>

          <div className="mt-14 max-w-md">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#2563EB]/20 border border-[#2563EB]/40 px-3 py-1 text-xs font-medium text-blue-300">
              <ShieldCheck className="h-3.5 w-3.5" />
              {USE_MOCK_API ? 'Frontend Architecture Demo' : 'Live Gemini + Supabase Platform'}
            </span>
            <h2 className="mt-4 text-3xl font-bold leading-tight">
              Financial & Technology Intelligence in One Workspace
            </h2>
            <p className="mt-4 text-sm text-slate-300 leading-relaxed">
              Track real-time equity benchmarks, compare enterprise fundamentals across NVIDIA,
              Microsoft, Google, Amazon, and Tesla, and explore sector growth telemetry.
            </p>
          </div>
        </div>

        <div className="rounded-xl bg-[#16243A] border border-slate-700/70 p-4 text-xs text-slate-300">
          <p className="font-semibold text-white mb-1">
            {USE_MOCK_API ? 'Backend Integration Notice' : 'Live Platform Security'}
          </p>
          <p className="text-slate-400 leading-relaxed">
            {USE_MOCK_API
              ? 'This screen uses mock frontend authentication only. Set VITE_USE_MOCK_API=false for live Supabase Auth and Gemini AI.'
              : 'Protected by Supabase JWT authentication, automatic token refresh, and Google Gemini intelligence.'}
          </p>
        </div>
      </div>

      {/* Right Form Panel */}
      <div className="flex-1 flex flex-col justify-between p-6 sm:p-10">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5 lg:hidden">
            <div className="h-9 w-9 rounded-lg bg-[#2563EB] flex items-center justify-center">
              <Activity className="h-5 w-5 text-white" />
            </div>
            <span className="text-lg font-bold text-slate-900 dark:text-white">FinTechPulse</span>
          </div>
          <div className="ml-auto">
            <button
              type="button"
              onClick={toggleTheme}
              className="btn-secondary px-3 py-2"
              aria-label="Toggle theme"
            >
              {isDark ? <Sun className="h-4 w-4 text-amber-400" /> : <Moon className="h-4 w-4" />}
              <span className="text-xs">{isDark ? 'Light' : 'Dark'}</span>
            </button>
          </div>
        </div>

        <div className="mx-auto w-full max-w-md my-8">
          <div className="mb-6">
            <h1 className="text-2xl font-bold text-slate-900 dark:text-white">{title}</h1>
            {subtitle && (
              <p className="mt-1.5 text-sm text-slate-500 dark:text-slate-400">{subtitle}</p>
            )}
          </div>
          {children}
        </div>

        <p className="text-center text-xs text-slate-500 dark:text-slate-500">
          {USE_MOCK_API
            ? 'FinTechPulse Frontend v1.0 • Mock Demonstration Mode'
            : 'Garment Connect • FinTechPulse Live Mode'}
        </p>
      </div>
    </div>
  );
}
