import { NavLink } from 'react-router-dom';
import {
  Activity,
  LayoutDashboard,
  TrendingUp,
  Building2,
  Newspaper,
  Cpu,
  Sparkles,
  FileBarChart2,
  Users,
  Settings,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';
import { USE_MOCK_API } from '../../services/apiClient';

const MAJOR_INTELLIGENCE_ITEMS = [
  { to: '/stocks', labelKey: 'stockAnalysis', icon: TrendingUp },
  { to: '/news', labelKey: 'technicalNews', icon: Newspaper },
  { to: '/tech-growth', labelKey: 'technologyGrowth', icon: Cpu },
];

const WORKSPACE_ITEMS = [
  { to: '/dashboard', labelKey: 'overviewDashboard', icon: LayoutDashboard },
  { to: '/garment-connect', labelKey: 'garmentConnect', icon: Activity },
  { to: '/companies', labelKey: 'companyIntelligence', icon: Building2 },
  { to: '/ai-insights', labelKey: 'aiInsights', icon: Sparkles },
  { to: '/reports', labelKey: 'chartsReports', icon: FileBarChart2 },
  { to: '/users', labelKey: 'userManagement', icon: Users, roles: ['Admin'] },
  { to: '/settings', labelKey: 'settings', icon: Settings },
];

export default function Sidebar({ mobileOpen, onClose }) {
  const { user } = useAuth();
  const { t } = useLanguage();

  const visibleWorkspace = WORKSPACE_ITEMS.filter(
    (item) => !item.roles || item.roles.includes(user?.role)
  );

  const renderLink = (item) => {
    const Icon = item.icon;
    return (
      <NavLink
        key={item.to}
        to={item.to}
        onClick={onClose}
        className={({ isActive }) =>
          `flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors ${
            isActive
              ? 'bg-[#2563EB] text-white shadow-sm'
              : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#16243A] hover:text-slate-900 dark:hover:text-white'
          }`
        }
      >
        <Icon className="h-4 w-4 shrink-0" />
        <span className="truncate">{t(item.labelKey)}</span>
      </NavLink>
    );
  };

  const navContent = (
    <div className="flex h-full flex-col bg-white dark:bg-[#111D32] border-r border-slate-200 dark:border-slate-800 w-64">
      <div className="flex h-16 items-center justify-between px-5 border-b border-slate-200 dark:border-slate-800">
        <div className="flex items-center gap-2.5">
          <div className="h-9 w-9 rounded-lg bg-[#2563EB] flex items-center justify-center shadow-sm">
            <Activity className="h-5 w-5 text-white" />
          </div>
          <div>
            <span className="text-base font-bold tracking-tight text-slate-900 dark:text-white">
              FinTechPulse
            </span>
            <p className="text-[10px] font-medium uppercase tracking-wider text-slate-400">
              Intel Platform
            </p>
          </div>
        </div>
        <button
          onClick={onClose}
          className="lg:hidden rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-[#16243A]"
          aria-label="Close navigation"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-4">
        <div>
          <p className="px-3 mb-1.5 text-[10px] font-bold uppercase tracking-wider text-[#2563EB]">
            {t('majorIntelligence')}
          </p>
          <div className="space-y-1">{MAJOR_INTELLIGENCE_ITEMS.map(renderLink)}</div>
        </div>

        <div>
          <p className="px-3 mb-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
            {t('platformWorkspace')}
          </p>
          <div className="space-y-1">{visibleWorkspace.map(renderLink)}</div>
        </div>
      </nav>

      <div className="p-4 border-t border-slate-200 dark:border-slate-800">
        <div className="rounded-lg bg-slate-50 dark:bg-[#16243A] border border-slate-200 dark:border-slate-700/60 p-3">
          <p className="text-xs font-semibold text-slate-900 dark:text-white">
            Role: {user?.role || 'Guest'}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
            {USE_MOCK_API ? 'Demo Frontend Mode • Mock Data' : 'Live Gemini + FastAPI Mode'}
          </p>
        </div>
      </div>
    </div>
  );

  return (
    <>
      <aside className="hidden lg:block shrink-0">{navContent}</aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-40 flex lg:hidden">
          <div
            className="fixed inset-0 bg-black/60 backdrop-blur-sm"
            onClick={onClose}
            aria-hidden="true"
          />
          <div className="relative z-50 flex">{navContent}</div>
        </div>
      )}
    </>
  );
}
