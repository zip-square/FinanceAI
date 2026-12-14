import { useState, useCallback } from 'react';
import { Link } from 'react-router-dom';
import {
  DollarSign,
  Landmark,
  TrendingUp,
  Activity,
  ArrowUpRight,
  ArrowDownRight,
} from 'lucide-react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';
import { companyService } from '../../services/companyService';
import { useAsync } from '../../hooks/useAsync';
import KpiCard from '../../components/common/KpiCard';
import StatusBadge from '../../components/common/StatusBadge';
import LoadingState from '../../components/common/LoadingState';
import ErrorState from '../../components/common/ErrorState';
import ChartTooltip from '../../components/charts/ChartTooltip';
import { formatCurrency, formatPercent } from '../../utils/formatters';

export default function Dashboard() {
  const fetchOverview = useCallback(() => companyService.getOverviewSummary(), []);
  const { data, loading, error, execute } = useAsync(fetchOverview, true);
  const [selectedTicker, setSelectedTicker] = useState('NVDA');

  if (loading) return <LoadingState message="Loading executive overview..." />;
  if (error) return <ErrorState message={error} onRetry={execute} />;

  const { companies = [], revenueTimeline = [], recentUpdates = [], liveDashboard = null } = data || {};
  const totalRevenue = companies.reduce((sum, c) => sum + c.annualRevenue, 0);
  const totalMarketCap = companies.reduce((sum, c) => sum + c.marketCap, 0);
  const activeStock = companies.find((c) => c.ticker === selectedTicker) || companies[0];
  const avgDailyChange =
    companies.reduce((sum, c) => sum + c.dailyChangePercent, 0) / (companies.length || 1);

  const finLive = liveDashboard?.financial_overview || {};
  const opsLive = liveDashboard?.operations_overview || {};

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
            {liveDashboard ? `${liveDashboard.company_name} Dashboard` : 'Executive Overview Dashboard'}
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            {liveDashboard
              ? 'Live Garment Connect financial, cross-border, and 24-hour operations telemetry.'
              : 'Consolidated financial intelligence across 5 tracked technology leaders.'}
          </p>
        </div>

        <div className="flex items-center gap-2">
          {liveDashboard ? (
            <Link to="/garment-connect" className="btn-primary text-xs py-2">
              Open Garment Connect Workspace →
            </Link>
          ) : (
            <>
              <label htmlFor="focus-ticker" className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Focus Stock:
              </label>
              <select
                id="focus-ticker"
                value={selectedTicker}
                onChange={(e) => setSelectedTicker(e.target.value)}
                className="enterprise-input w-auto py-1.5 text-xs font-semibold"
              >
                {companies.map((c) => (
                  <option key={c.ticker} value={c.ticker}>
                    {c.name} ({c.ticker})
                  </option>
                ))}
              </select>
            </>
          )}
        </div>
      </div>

      {/* KPI Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <KpiCard
          title={liveDashboard ? 'Total Incoming Funds' : 'Total Combined Revenue'}
          value={formatCurrency(liveDashboard ? finLive.total_incoming || 0 : totalRevenue, !liveDashboard)}
          changePercent={liveDashboard ? undefined : 18.6}
          subtitle={liveDashboard ? `${finLive.transaction_count || 0} transactions` : 'Annualized (5 Leaders)'}
          icon={DollarSign}
        />
        <KpiCard
          title={liveDashboard ? 'Net Cash Flow' : 'Combined Market Cap'}
          value={formatCurrency(liveDashboard ? finLive.net_cash_flow || 0 : totalMarketCap, !liveDashboard)}
          changePercent={liveDashboard ? undefined : 2.14}
          subtitle={liveDashboard ? `${finLive.delayed_transactions_count || 0} delayed payments` : 'Enterprise Valuation'}
          icon={Landmark}
          accentColor="text-indigo-500 bg-indigo-500/10"
        />
        <KpiCard
          title={liveDashboard ? '24h Turnaround SLA' : `${activeStock?.ticker} Stock Price`}
          value={liveDashboard ? `${opsLive.sla_compliance_rate_pct ?? 0}%` : formatCurrency(activeStock?.stockPrice)}
          changePercent={liveDashboard ? undefined : activeStock?.dailyChangePercent}
          subtitle={liveDashboard ? `${opsLive.delayed_orders_count || 0} delayed orders` : activeStock?.name}
          icon={TrendingUp}
          accentColor={
            (liveDashboard ? true : activeStock?.dailyChangePercent >= 0)
              ? 'text-[#16A34A] bg-[#16A34A]/10'
              : 'text-[#DC4545] bg-[#DC4545]/10'
          }
        />
        <KpiCard
          title={liveDashboard ? 'Hygiene Compliance' : 'Index Daily Movement'}
          value={liveDashboard ? `${opsLive.hygiene_compliance_rate_pct ?? 0}%` : formatPercent(avgDailyChange)}
          changePercent={liveDashboard ? undefined : avgDailyChange}
          subtitle={liveDashboard ? `Worker avg: ${opsLive.worker_satisfaction_avg ?? 'N/A'}/5.0` : '5-Company Equal Weight'}
          icon={Activity}
          accentColor="text-amber-500 bg-amber-500/10"
        />
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="enterprise-card p-5">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                Revenue & AI Segment Growth ($B)
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                5-year combined enterprise turnover vs. AI-attributed revenue
              </p>
            </div>
          </div>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={revenueTimeline}>
                <defs>
                  <linearGradient id="revGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#2563EB" stopOpacity={0.35} />
                    <stop offset="95%" stopColor="#2563EB" stopOpacity={0} />
                  </linearGradient>
                  <linearGradient id="aiGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#16A34A" stopOpacity={0.35} />
                    <stop offset="95%" stopColor="#16A34A" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#334155" opacity={0.25} />
                <XAxis dataKey="period" stroke="#94A3B8" fontSize={12} />
                <YAxis stroke="#94A3B8" fontSize={12} />
                <Tooltip content={<ChartTooltip valuePrefix="$" valueSuffix="B" />} />
                <Legend wrapperStyle={{ fontSize: '12px' }} />
                <Area
                  type="monotone"
                  dataKey="totalRevenue"
                  name="Total Revenue"
                  stroke="#2563EB"
                  strokeWidth={2}
                  fill="url(#revGrad)"
                />
                <Area
                  type="monotone"
                  dataKey="aiSegment"
                  name="AI & Cloud Segment"
                  stroke="#16A34A"
                  strokeWidth={2}
                  fill="url(#aiGrad)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="enterprise-card p-5">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                {activeStock?.name} ({activeStock?.ticker}) 1-Year Stock Performance
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Historical share price trajectory (USD)
              </p>
            </div>
            <Link to={`/stocks?ticker=${activeStock?.ticker}`} className="text-xs font-medium text-[#2563EB] hover:underline">
              Full Analytics →
            </Link>
          </div>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={activeStock?.stockHistory?.['1Y'] || []}>
                <CartesianGrid strokeDasharray="3 3" stroke="#334155" opacity={0.25} />
                <XAxis dataKey="label" stroke="#94A3B8" fontSize={12} />
                <YAxis stroke="#94A3B8" fontSize={12} domain={['auto', 'auto']} />
                <Tooltip content={<ChartTooltip valuePrefix="$" />} />
                <Line
                  type="monotone"
                  dataKey="price"
                  name={`${activeStock?.ticker} Price`}
                  stroke={activeStock?.dailyChangePercent >= 0 ? '#16A34A' : '#DC4545'}
                  strokeWidth={2.5}
                  dot={{ r: 3 }}
                  activeDot={{ r: 5 }}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Company Comparison Table + Recent Updates */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        <div className="enterprise-card xl:col-span-2 overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-700/60 flex items-center justify-between">
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              Company Comparison Snapshot
            </h2>
            <Link to="/companies" className="text-xs font-medium text-[#2563EB] hover:underline">
              Explore Profiles →
            </Link>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 dark:bg-[#111D32] text-xs uppercase text-slate-500 dark:text-slate-400">
                <tr>
                  <th className="px-5 py-3 font-medium">Company</th>
                  <th className="px-5 py-3 font-medium text-right">Stock Price</th>
                  <th className="px-5 py-3 font-medium text-right">Daily Change</th>
                  <th className="px-5 py-3 font-medium text-right">Annual Revenue</th>
                  <th className="px-5 py-3 font-medium text-right">Market Cap</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-700/60">
                {companies.map((c) => {
                  const isPos = c.dailyChangePercent >= 0;
                  return (
                    <tr
                      key={c.id}
                      className="hover:bg-slate-50 dark:hover:bg-[#1E314E]/60 transition-colors"
                    >
                      <td className="px-5 py-3.5">
                        <div className="flex items-center gap-3">
                          <span
                            className="h-8 w-8 rounded-lg flex items-center justify-center text-xs font-bold text-white shrink-0"
                            style={{ backgroundColor: c.logoBg }}
                          >
                            {c.ticker}
                          </span>
                          <div>
                            <p className="font-semibold text-slate-900 dark:text-white">
                              {c.name}
                            </p>
                            <p className="text-xs text-slate-500 dark:text-slate-400">
                              {c.industry}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="px-5 py-3.5 text-right font-semibold tabular-nums text-slate-900 dark:text-white">
                        {formatCurrency(c.stockPrice)}
                      </td>
                      <td className="px-5 py-3.5 text-right tabular-nums">
                        <span
                          className={`inline-flex items-center gap-1 font-semibold ${
                            isPos ? 'text-[#16A34A]' : 'text-[#DC4545]'
                          }`}
                        >
                          {isPos ? (
                            <ArrowUpRight className="h-3.5 w-3.5" />
                          ) : (
                            <ArrowDownRight className="h-3.5 w-3.5" />
                          )}
                          {formatPercent(c.dailyChangePercent)}
                        </span>
                      </td>
                      <td className="px-5 py-3.5 text-right tabular-nums text-slate-700 dark:text-slate-300">
                        {formatCurrency(c.annualRevenue, true)}
                      </td>
                      <td className="px-5 py-3.5 text-right tabular-nums text-slate-700 dark:text-slate-300">
                        {formatCurrency(c.marketCap, true)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        {/* Recent Updates */}
        <div className="enterprise-card p-5">
          <h2 className="text-base font-semibold text-slate-900 dark:text-white mb-4">
            Recent Company Updates
          </h2>
          <div className="space-y-4">
            {recentUpdates.map((upd) => (
              <div
                key={upd.id}
                className="pb-3.5 border-b border-slate-100 dark:border-slate-700/60 last:border-b-0 last:pb-0"
              >
                <div className="flex items-center justify-between gap-2 mb-1">
                  <span className="text-xs font-bold text-[#2563EB]">{upd.ticker}</span>
                  <StatusBadge status={upd.impact} />
                </div>
                <p className="text-sm font-medium text-slate-900 dark:text-white leading-snug">
                  {upd.title}
                </p>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  {upd.detail}
                </p>
                <p className="mt-1.5 text-[11px] text-slate-400">{upd.timestamp}</p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
