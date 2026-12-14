import { useState, useCallback } from 'react';
import { Download, FileSpreadsheet, Calendar, CheckCircle2 } from 'lucide-react';
import {
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  BarChart,
  Bar,
  LineChart,
  Line,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';
import { reportService } from '../../services/reportService';
import { COMPANIES, AGGREGATE_REVENUE_TIMELINE } from '../../data/sampleData';
import { useAsync } from '../../hooks/useAsync';
import { downloadCSV } from '../../utils/csvExport';
import LoadingState from '../../components/common/LoadingState';
import ErrorState from '../../components/common/ErrorState';
import ChartTooltip from '../../components/charts/ChartTooltip';

const PIE_COLORS = ['#2563EB', '#16A34A', '#F59E0B', '#A855F7', '#DC4545'];

export default function Reports() {
  const fetchTemplates = useCallback(() => reportService.getReportTemplates(), []);
  const { data: templates, loading, error, execute } = useAsync(fetchTemplates, true);

  const [startDate, setStartDate] = useState('2026-01-01');
  const [endDate, setEndDate] = useState('2026-12-14');
  const [exportToast, setExportToast] = useState('');

  if (loading) return <LoadingState message="Loading reports and chart suite..." />;
  if (error) return <ErrorState message={error} onRetry={execute} />;

  const marketCapPie = COMPANIES.map((c) => ({
    name: c.ticker,
    value: Number((c.marketCap / 1e12).toFixed(2)),
  }));

  const stockCompareBar = COMPANIES.map((c) => ({
    name: c.ticker,
    growth: c.revenueGrowthYoY,
    aiScore: c.aiReadinessScore,
  }));

  const handleExportCSV = async (report) => {
    const rows = await reportService.getReportRows(report.id);
    downloadCSV(`${report.id}-${startDate}-to-${endDate}.csv`, rows);
    setExportToast(`Exported "${report.title}" (${rows.length} rows) to CSV.`);
    setTimeout(() => setExportToast(''), 3500);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
            Charts &amp; Reports Center
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Interactive Recharts visualizations and local CSV report exports.
          </p>
        </div>

        {/* Date Filters */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#16243A] px-3 py-1.5 text-xs">
            <Calendar className="h-4 w-4 text-slate-400" />
            <input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="bg-transparent text-slate-700 dark:text-slate-200 focus:outline-none"
            />
            <span className="text-slate-400">to</span>
            <input
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="bg-transparent text-slate-700 dark:text-slate-200 focus:outline-none"
            />
          </div>
        </div>
      </div>

      {exportToast && (
        <div className="flex items-center gap-2 rounded-lg border border-[#16A34A]/40 bg-[#16A34A]/10 px-4 py-3 text-sm text-[#16A34A]">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{exportToast}</span>
        </div>
      )}

      {/* 4 Chart Types Grid: Line, Bar, Area, Pie */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="enterprise-card p-5">
          <h2 className="text-base font-semibold text-slate-900 dark:text-white mb-1">
            Market Capitalization Share ($T) — Pie Chart
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">
            Relative valuation weight across tracked companies
          </p>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={marketCapPie}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  innerRadius={55}
                  outerRadius={95}
                  paddingAngle={3}
                >
                  {marketCapPie.map((entry, idx) => (
                    <Cell key={entry.name} fill={PIE_COLORS[idx % PIE_COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip content={<ChartTooltip valuePrefix="$" valueSuffix="T" />} />
                <Legend wrapperStyle={{ fontSize: '12px' }} />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="enterprise-card p-5">
          <h2 className="text-base font-semibold text-slate-900 dark:text-white mb-1">
            YoY Revenue Growth vs. AI Readiness — Bar Chart
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">
            Company comparison matrix
          </p>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={stockCompareBar}>
                <CartesianGrid strokeDasharray="3 3" stroke="#334155" opacity={0.25} />
                <XAxis dataKey="name" stroke="#94A3B8" fontSize={12} />
                <YAxis stroke="#94A3B8" fontSize={12} />
                <Tooltip content={<ChartTooltip />} />
                <Legend wrapperStyle={{ fontSize: '12px' }} />
                <Bar dataKey="growth" name="YoY Growth (%)" fill="#16A34A" radius={[4, 4, 0, 0]} />
                <Bar dataKey="aiScore" name="AI Score (/100)" fill="#2563EB" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="enterprise-card p-5">
          <h2 className="text-base font-semibold text-slate-900 dark:text-white mb-1">
            Combined Revenue Trend ($B) — Area Chart
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">
            Multi-year enterprise revenue expansion
          </p>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={AGGREGATE_REVENUE_TIMELINE}>
                <CartesianGrid strokeDasharray="3 3" stroke="#334155" opacity={0.25} />
                <XAxis dataKey="period" stroke="#94A3B8" fontSize={12} />
                <YAxis stroke="#94A3B8" fontSize={12} />
                <Tooltip content={<ChartTooltip valuePrefix="$" valueSuffix="B" />} />
                <Area
                  type="monotone"
                  dataKey="totalRevenue"
                  name="Total Revenue"
                  stroke="#2563EB"
                  fill="#2563EB"
                  fillOpacity={0.2}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="enterprise-card p-5">
          <h2 className="text-base font-semibold text-slate-900 dark:text-white mb-1">
            AI Segment Trajectory ($B) — Line Chart
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">
            AI-attributed enterprise revenue velocity
          </p>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={AGGREGATE_REVENUE_TIMELINE}>
                <CartesianGrid strokeDasharray="3 3" stroke="#334155" opacity={0.25} />
                <XAxis dataKey="period" stroke="#94A3B8" fontSize={12} />
                <YAxis stroke="#94A3B8" fontSize={12} />
                <Tooltip content={<ChartTooltip valuePrefix="$" valueSuffix="B" />} />
                <Line
                  type="monotone"
                  dataKey="aiSegment"
                  name="AI Revenue"
                  stroke="#16A34A"
                  strokeWidth={2.5}
                  dot={{ r: 4 }}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Exportable Report Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {(templates || []).map((rep) => (
          <div key={rep.id} className="enterprise-card p-5 flex flex-col justify-between gap-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <span className="text-xs font-semibold text-[#2563EB]">{rep.category}</span>
                <h3 className="mt-1 text-base font-bold text-slate-900 dark:text-white">
                  {rep.title}
                </h3>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                  {rep.description}
                </p>
              </div>
              <div className="h-10 w-10 rounded-lg bg-[#2563EB]/10 text-[#2563EB] flex items-center justify-center shrink-0">
                <FileSpreadsheet className="h-5 w-5" />
              </div>
            </div>

            <div className="pt-3 border-t border-slate-100 dark:border-slate-700/60 flex items-center justify-between">
              <span className="text-xs text-slate-400">
                {rep.recordsCount} records • Updated {rep.lastGenerated}
              </span>
              <button onClick={() => handleExportCSV(rep)} className="btn-primary py-2 text-xs">
                <Download className="h-3.5 w-3.5" />
                Download CSV
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
