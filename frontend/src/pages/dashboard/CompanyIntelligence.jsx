import { useState, useCallback, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Building2, Users, MapPin, Calendar, Cpu, DollarSign } from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';
import { companyService } from '../../services/companyService';
import { useAsync } from '../../hooks/useAsync';
import LoadingState from '../../components/common/LoadingState';
import ErrorState from '../../components/common/ErrorState';
import ChartTooltip from '../../components/charts/ChartTooltip';
import { formatCurrency, formatNumber, formatPercent } from '../../utils/formatters';

export default function CompanyIntelligence() {
  const [searchParams] = useSearchParams();
  const initialSelected = searchParams.get('selected') || 'nvda';

  const fetchCompanies = useCallback(() => companyService.getAllCompanies(), []);
  const { data: companies, loading, error, execute } = useAsync(fetchCompanies, true);
  const [selectedId, setSelectedId] = useState(initialSelected);

  useEffect(() => {
    const param = searchParams.get('selected');
    if (param) setSelectedId(param);
  }, [searchParams]);

  if (loading) return <LoadingState message="Loading company intelligence..." />;
  if (error) return <ErrorState message={error} onRetry={execute} />;

  const list = companies || [];
  const active = list.find((c) => c.id === selectedId) || list[0];

  const comparisonChartData = list.map((c) => ({
    name: c.ticker,
    revenueB: Number((c.annualRevenue / 1e9).toFixed(1)),
    marketCapT: Number((c.marketCap / 1e12).toFixed(2)),
    rdB: c.rdSpendBillions,
  }));

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
          Company Intelligence
        </h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Deep-dive enterprise profiles, quarterly financials, and peer benchmarking.
        </p>
      </div>

      {/* Company Switcher Tabs */}
      <div className="flex flex-wrap gap-2">
        {list.map((c) => (
          <button
            key={c.id}
            onClick={() => setSelectedId(c.id)}
            className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium border transition-colors ${
              active?.id === c.id
                ? 'bg-[#2563EB] text-white border-[#2563EB]'
                : 'bg-white dark:bg-[#16243A] text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-[#1E314E]'
            }`}
          >
            <span
              className="h-2.5 w-2.5 rounded-full"
              style={{ backgroundColor: c.logoBg }}
            />
            {c.name}
          </button>
        ))}
      </div>

      {active && (
        <>
          {/* Profile Card */}
          <div className="enterprise-card p-6">
            <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-6">
              <div className="flex items-start gap-4">
                <div
                  className="h-16 w-16 rounded-2xl flex items-center justify-center text-white text-lg font-bold shadow-md shrink-0"
                  style={{ backgroundColor: active.logoBg }}
                >
                  {active.ticker}
                </div>
                <div>
                  <div className="flex flex-wrap items-center gap-2.5">
                    <h2 className="text-2xl font-bold text-slate-900 dark:text-white">
                      {active.fullName}
                    </h2>
                    <span className="rounded-full bg-[#2563EB]/15 text-[#2563EB] px-2.5 py-0.5 text-xs font-semibold">
                      {active.industry}
                    </span>
                  </div>
                  <p className="mt-2 text-sm text-slate-600 dark:text-slate-300 max-w-3xl leading-relaxed">
                    {active.description}
                  </p>
                  <div className="mt-4 flex flex-wrap gap-4 text-xs text-slate-500 dark:text-slate-400">
                    <span className="inline-flex items-center gap-1.5">
                      <Building2 className="h-4 w-4 text-[#2563EB]" /> CEO: <strong className="text-slate-700 dark:text-slate-200">{active.ceo}</strong>
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <MapPin className="h-4 w-4 text-[#2563EB]" /> {active.headquarters}
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <Calendar className="h-4 w-4 text-[#2563EB]" /> Founded {active.founded}
                    </span>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-2 gap-3 shrink-0">
                <div className="rounded-lg bg-slate-50 dark:bg-[#111D32] p-3 border border-slate-200 dark:border-slate-700/60">
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1">
                    <DollarSign className="h-3.5 w-3.5" /> Annual Revenue
                  </p>
                  <p className="mt-1 text-base font-bold text-slate-900 dark:text-white tabular-nums">
                    {formatCurrency(active.annualRevenue, true)}
                  </p>
                </div>
                <div className="rounded-lg bg-slate-50 dark:bg-[#111D32] p-3 border border-slate-200 dark:border-slate-700/60">
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">Market Cap</p>
                  <p className="mt-1 text-base font-bold text-slate-900 dark:text-white tabular-nums">
                    {formatCurrency(active.marketCap, true)}
                  </p>
                </div>
                <div className="rounded-lg bg-slate-50 dark:bg-[#111D32] p-3 border border-slate-200 dark:border-slate-700/60">
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1">
                    <Users className="h-3.5 w-3.5" /> Employees
                  </p>
                  <p className="mt-1 text-base font-bold text-slate-900 dark:text-white tabular-nums">
                    {formatNumber(active.employees)}
                  </p>
                </div>
                <div className="rounded-lg bg-slate-50 dark:bg-[#111D32] p-3 border border-slate-200 dark:border-slate-700/60">
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1">
                    <Cpu className="h-3.5 w-3.5" /> AI Readiness
                  </p>
                  <p className="mt-1 text-base font-bold text-[#16A34A] tabular-nums">
                    {active.aiReadinessScore}/100
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* Financial Charts */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="enterprise-card p-5">
              <h3 className="text-base font-semibold text-slate-900 dark:text-white mb-1">
                {active.name} Quarterly Revenue & Net Income ($B)
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">
                Fiscal year quarterly progression
              </p>
              <div className="h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={active.quarterlyRevenue}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#334155" opacity={0.25} />
                    <XAxis dataKey="quarter" stroke="#94A3B8" fontSize={12} />
                    <YAxis stroke="#94A3B8" fontSize={12} />
                    <Tooltip content={<ChartTooltip valuePrefix="$" valueSuffix="B" />} />
                    <Legend wrapperStyle={{ fontSize: '12px' }} />
                    <Bar dataKey="revenue" name="Revenue ($B)" fill="#2563EB" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="netIncome" name="Net Income ($B)" fill="#16A34A" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="enterprise-card p-5">
              <h3 className="text-base font-semibold text-slate-900 dark:text-white mb-1">
                Enterprise Revenue vs. R&amp;D Spend ($B)
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">
                Cross-company annual comparison
              </p>
              <div className="h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={comparisonChartData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#334155" opacity={0.25} />
                    <XAxis dataKey="name" stroke="#94A3B8" fontSize={12} />
                    <YAxis stroke="#94A3B8" fontSize={12} />
                    <Tooltip content={<ChartTooltip valuePrefix="$" valueSuffix="B" />} />
                    <Legend wrapperStyle={{ fontSize: '12px' }} />
                    <Bar dataKey="revenueB" name="Annual Revenue ($B)" fill="#2563EB" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="rdB" name="R&D Spend ($B)" fill="#8B5CF6" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          {/* Comparison Table */}
          <div className="enterprise-card overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-700/60">
              <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                Full Peer Benchmark Table
              </h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-50 dark:bg-[#111D32] text-xs uppercase text-slate-500 dark:text-slate-400">
                  <tr>
                    <th className="px-5 py-3">Company</th>
                    <th className="px-5 py-3">Industry</th>
                    <th className="px-5 py-3 text-right">Employees</th>
                    <th className="px-5 py-3 text-right">YoY Growth</th>
                    <th className="px-5 py-3 text-right">R&amp;D ($B)</th>
                    <th className="px-5 py-3 text-right">AI Score</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-700/60">
                  {list.map((c) => (
                    <tr
                      key={c.id}
                      onClick={() => setSelectedId(c.id)}
                      className={`cursor-pointer transition-colors ${
                        c.id === active.id
                          ? 'bg-[#2563EB]/10'
                          : 'hover:bg-slate-50 dark:hover:bg-[#1E314E]/60'
                      }`}
                    >
                      <td className="px-5 py-3.5 font-semibold text-slate-900 dark:text-white">
                        {c.name} ({c.ticker})
                      </td>
                      <td className="px-5 py-3.5 text-slate-600 dark:text-slate-300">{c.industry}</td>
                      <td className="px-5 py-3.5 text-right tabular-nums">{formatNumber(c.employees)}</td>
                      <td className="px-5 py-3.5 text-right tabular-nums text-[#16A34A] font-medium">
                        {formatPercent(c.revenueGrowthYoY)}
                      </td>
                      <td className="px-5 py-3.5 text-right tabular-nums">${c.rdSpendBillions}B</td>
                      <td className="px-5 py-3.5 text-right tabular-nums font-semibold">
                        {c.aiReadinessScore}/100
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
