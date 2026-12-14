import { useState, useRef, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Menu,
  Search,
  Bell,
  Sun,
  Moon,
  LogOut,
  Settings,
  ChevronDown,
  TrendingUp,
  Mic,
  Languages,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { useLanguage } from '../../context/LanguageContext';
import { COMPANIES, RECENT_COMPANY_UPDATES } from '../../data/sampleData';
import { ROLE_PERMISSIONS } from '../../data/mockUsers';
import { getInitials, formatCurrency, formatPercent } from '../../utils/formatters';

export default function Navbar({ onOpenMobileMenu, onOpenVoiceAgent }) {
  const navigate = useNavigate();
  const { user, logout } = useAuth();
  const { isDark, toggleTheme } = useTheme();
  const { language, setLanguage, languages } = useLanguage();

  const [searchQuery, setSearchQuery] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);

  const searchRef = useRef(null);
  const notifRef = useRef(null);
  const profileRef = useRef(null);

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (searchRef.current && !searchRef.current.contains(e.target)) setSearchOpen(false);
      if (notifRef.current && !notifRef.current.contains(e.target)) setNotifOpen(false);
      if (profileRef.current && !profileRef.current.contains(e.target)) setProfileOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const searchResults = searchQuery.trim()
    ? COMPANIES.filter(
        (c) =>
          c.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
          c.ticker.toLowerCase().includes(searchQuery.toLowerCase()) ||
          c.industry.toLowerCase().includes(searchQuery.toLowerCase())
      )
    : [];

  const handleSelectCompany = (company) => {
    setSearchQuery('');
    setSearchOpen(false);
    navigate(`/companies?selected=${company.id}`);
  };

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  const roleBadge = ROLE_PERMISSIONS[user?.role]?.badgeClass || '';

  return (
    <header className="sticky top-0 z-30 h-16 bg-white/90 dark:bg-[#111D32]/90 backdrop-blur border-b border-slate-200 dark:border-slate-800 px-3 sm:px-6 flex items-center justify-between gap-2 sm:gap-4">
      {/* Left: Mobile menu button + Global Company Search */}
      <div className="flex items-center gap-2 sm:gap-3 flex-1 min-w-0 max-w-xl">
        <button
          onClick={onOpenMobileMenu}
          className="lg:hidden shrink-0 rounded-lg p-2 text-slate-500 hover:bg-slate-100 dark:hover:bg-[#16243A]"
          aria-label="Open menu"
        >
          <Menu className="h-5 w-5" />
        </button>

        <div ref={searchRef} className="relative flex-1 min-w-0">
          <Search className="pointer-events-none absolute left-2.5 sm:left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={searchQuery}
            onFocus={() => setSearchOpen(true)}
            onChange={(e) => {
              setSearchQuery(e.target.value);
              setSearchOpen(true);
            }}
            placeholder="Search companies..."
            className="w-full min-w-0 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1220] pl-8 sm:pl-9 pr-2.5 sm:pr-3 py-1.5 sm:py-2 text-xs sm:text-sm text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:border-[#2563EB] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20"
          />

          {searchOpen && searchQuery.trim() && (
            <div className="absolute left-0 right-0 mt-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#16243A] shadow-xl overflow-hidden z-50">
              {searchResults.length > 0 ? (
                <ul className="divide-y divide-slate-100 dark:divide-slate-700/60">
                  {searchResults.map((company) => (
                    <li key={company.id}>
                      <button
                        type="button"
                        onClick={() => handleSelectCompany(company)}
                        className="w-full px-4 py-3 flex items-center justify-between text-left hover:bg-slate-50 dark:hover:bg-[#1E314E] transition-colors"
                      >
                        <div className="flex items-center gap-3">
                          <span
                            className="h-8 w-8 rounded-lg flex items-center justify-center text-xs font-bold text-white"
                            style={{ backgroundColor: company.logoBg }}
                          >
                            {company.ticker}
                          </span>
                          <div>
                            <p className="text-sm font-semibold text-slate-900 dark:text-white">
                              {company.fullName}
                            </p>
                            <p className="text-xs text-slate-500 dark:text-slate-400">
                              {company.industry}
                            </p>
                          </div>
                        </div>
                        <div className="text-right tabular-nums">
                          <p className="text-sm font-semibold text-slate-900 dark:text-white">
                            {formatCurrency(company.stockPrice)}
                          </p>
                          <p
                            className={`text-xs font-medium ${
                              company.dailyChangePercent >= 0
                                ? 'text-[#16A34A]'
                                : 'text-[#DC4545]'
                            }`}
                          >
                            {formatPercent(company.dailyChangePercent)}
                          </p>
                        </div>
                      </button>
                    </li>
                  ))}
                </ul>
              ) : (
                <div className="p-4 text-sm text-slate-500 dark:text-slate-400 text-center">
                  No tracked companies match &ldquo;{searchQuery}&rdquo;.
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Right: Language Selector, Voice AI, Theme Switch, Notifications, User Profile Dropdown */}
      <div className="flex items-center gap-1 sm:gap-3 shrink-0">
        <div className="hidden sm:inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1220] px-2 py-1">
          <Languages className="h-3.5 w-3.5 text-[#2563EB]" />
          <select
            value={language}
            onChange={(e) => setLanguage(e.target.value)}
            aria-label="Select Language"
            className="bg-transparent text-xs font-semibold text-slate-700 dark:text-slate-200 focus:outline-none cursor-pointer"
          >
            {languages.map((l) => (
              <option key={l.code} value={l.code} className="bg-white dark:bg-[#111D32]">
                {l.native}
              </option>
            ))}
          </select>
        </div>

        {onOpenVoiceAgent && (
          <button
            type="button"
            onClick={onOpenVoiceAgent}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#2563EB]/30 bg-[#2563EB]/10 px-2 sm:px-2.5 py-1.5 text-xs font-semibold text-[#2563EB] hover:bg-[#2563EB]/20 transition-colors"
            title="Open ARIA Voice AI Assistant"
          >
            <Mic className="h-3.5 w-3.5" />
            <span className="hidden md:inline">Voice AI</span>
          </button>
        )}
        <button
          onClick={toggleTheme}
          className="rounded-lg p-1.5 sm:p-2 text-slate-500 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#16243A] transition-colors"
          aria-label="Toggle light/dark theme"
          title={isDark ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
        >
          {isDark ? <Sun className="h-5 w-5 text-amber-400" /> : <Moon className="h-5 w-5" />}
        </button>

        {/* Notifications */}
        <div ref={notifRef} className="relative">
          <button
            onClick={() => setNotifOpen((prev) => !prev)}
            className="relative rounded-lg p-1.5 sm:p-2 text-slate-500 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#16243A] transition-colors"
            aria-label="Notifications"
          >
            <Bell className="h-5 w-5" />
            <span className="absolute top-1.5 right-1.5 h-2 w-2 rounded-full bg-[#2563EB]" />
          </button>

          {notifOpen && (
            <div className="absolute right-0 mt-2 w-[calc(100vw-2rem)] max-w-80 sm:w-80 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#16243A] shadow-xl z-50 overflow-hidden">
              <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-700 flex items-center justify-between">
                <span className="text-sm font-semibold text-slate-900 dark:text-white">
                  Market Alerts
                </span>
                <span className="text-xs text-[#2563EB] font-medium">
                  {RECENT_COMPANY_UPDATES.length} New
                </span>
              </div>
              <div className="max-h-72 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-700/60">
                {RECENT_COMPANY_UPDATES.slice(0, 4).map((item) => (
                  <div key={item.id} className="px-4 py-3 hover:bg-slate-50 dark:hover:bg-[#1E314E]">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-[#2563EB] flex items-center gap-1">
                        <TrendingUp className="h-3 w-3" /> {item.ticker}
                      </span>
                      <span className="text-slate-400">{item.timestamp}</span>
                    </div>
                    <p className="mt-1 text-xs font-medium text-slate-800 dark:text-slate-200">
                      {item.title}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* User Profile Dropdown */}
        <div ref={profileRef} className="relative">
          <button
            onClick={() => setProfileOpen((prev) => !prev)}
            className="flex items-center gap-2.5 rounded-lg pl-2 pr-2.5 py-1.5 hover:bg-slate-100 dark:hover:bg-[#16243A] transition-colors"
          >
            <div className="h-8 w-8 rounded-full bg-[#2563EB] text-white text-xs font-bold flex items-center justify-center">
              {getInitials(user?.name)}
            </div>
            <div className="hidden md:block text-left">
              <p className="text-xs font-semibold text-slate-900 dark:text-white leading-tight">
                {user?.name}
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-tight">
                {user?.role}
              </p>
            </div>
            <ChevronDown className="h-4 w-4 text-slate-400 hidden sm:block" />
          </button>

          {profileOpen && (
            <div className="absolute right-0 mt-2 w-60 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#16243A] shadow-xl z-50 p-2">
              <div className="px-3 py-2.5 border-b border-slate-200 dark:border-slate-700">
                <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                  {user?.name}
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                  {user?.email}
                </p>
                <span
                  className={`mt-2 inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium border ${roleBadge}`}
                >
                  {user?.role} Role
                </span>
              </div>

              <div className="py-1">
                <button
                  onClick={() => {
                    setProfileOpen(false);
                    navigate('/settings');
                  }}
                  className="w-full flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#1E314E]"
                >
                  <Settings className="h-4 w-4" />
                  Profile &amp; Settings
                </button>
                <button
                  onClick={handleLogout}
                  className="w-full flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm text-[#DC4545] hover:bg-[#DC4545]/10"
                >
                  <LogOut className="h-4 w-4" />
                  Sign Out
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
