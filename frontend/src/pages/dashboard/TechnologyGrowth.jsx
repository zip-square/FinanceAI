import { useCallback, useState } from 'react';
import { Cpu, Cloud, Microchip, Bot, Sparkles, AlertCircle } from 'lucide-react';
import {
  ResponsiveContainer,
  LineChart,
  Line,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';
import { reportService } from '../../services/reportService';
import { garmentConnectService } from '../../services/garmentConnectService';
import { USE_MOCK_API } from '../../services/apiClient';
import { useAsync } from '../../hooks/useAsync';
import KpiCard from '../../components/common/KpiCard';
import LoadingState from '../../components/common/LoadingState';
import ErrorState from '../../components/common/ErrorState';
import ChartTooltip from '../../components/charts/ChartTooltip';

export default function TechnologyGrowth() {
  const fetchGrowth = useCallback(() => reportService.getTechnologyGrowthData(), []);
  const { data, loading, error, execute } = useAsync(fetchGrowth, true);
  const [aiBrief, setAiBrief] = useState(null);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState('');

  const handleGeminiGrowth = async () => {
    if (aiLoading || USE_MOCK_API) return;
    setAiLoading(true);
    setAiError('');
    try {
      const res = await garmentConnectService.runAIAnalysis({
        module: 'research',
        prompt:
          'Provide a concise technology growth intelligence brief covering AI, cloud, semiconductors, robotics, and textile automation opportunities.',
      });
      setAiBrief(res);
    } catch (err) {
      setAiError(err.message || 'AI technology growth analysis is unavailable right now.');
    } finally {
      setAiLoading(false);
    }
  };

  if (loading) return <LoadingState message="Loading technology growth telemetry..." />;
  if (error) return <ErrorState message={error} onRetry={execute} />;

  const { timeline = [], metrics = [], adoptionTrends = [] } = data || {};

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white">
            Technology Growth &amp; Adoption
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Global market sizing, YoY sector expansion, and enterprise adoption velocity.
          </p>
        </div>

        {!USE_MOCK_API && (
          <button
            type="button"
            onClick={handleGeminiGrowth}
            disabled={aiLoading}
            className="btn-primary w-full sm:w-auto justify-center text-xs py-2.5"
          >
            <Sparkles className={`h-4 w-4 ${aiLoading ? 'animate-spin' : ''}`} />
            {aiLoading ? 'Analyzing Growth...' : 'AI Growth Brief'}
          </button>
        )}
      </div>

      {aiError && (
        <div className="flex items-center gap-2 rounded-lg border border-[#DC4545]/40 bg-[#DC4545]/10 px-4 py-3 text-sm text-[#DC4545]">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{aiError}</span>
        </div>
      )}

      {aiBrief && (
        <div className="enterprise-card p-5 border-[#2563EB]/40 bg-[#2563EB]/5 dark:bg-[#2563EB]/10 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-bold text-[#2563EB] flex items-center gap-2">
              <Sparkles className="h-4 w-4" />
              AI Technology Growth Intelligence
            </h2>
            <span className="text-[11px] text-slate-400 capitalize">
              Confidence: {aiBrief.confidence}
            </span>
          </div>
          <p className="text-sm text-slate-800 dark:text-slate-100 leading-relaxed">
            {aiBrief.summary}
          </p>
          {aiBrief.key_insights?.length > 0 && (
            <ul className="list-disc pl-5 space-y-1 text-xs text-slate-700 dark:text-slate-300">
              {aiBrief.key_insights.map((ins, i) => (
                <li key={i}>{ins}</li>
              ))}
            </ul>
          )}
        </div>
      )}

      {/* Sector KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <KpiCard
          title="AI Industry (2026E)"
          value="$528B"
          changePercent={35.0}
          subtitle="5Y CAGR: 34.2%"
          icon={Cpu}
        />
        <KpiCard
          title="Cloud Computing"
          value="$942B"
          changePercent={17.0}
          subtitle="5Y CAGR: 19.3%"
          icon={Cloud}
          accentColor="text-sky-500 bg-sky-500/10"
        />
        <KpiCard
          title="Semiconductors"
          value="$798B"
          changePercent={12.1}
          subtitle="5Y CAGR: 11.8%"
          icon={Microchip}
          accentColor="text-[#16A34A] bg-[#16A34A]/10"
        />
        <KpiCard
          title="Robotics & Automation"
          value="$72B"
          changePercent={22.0}
          subtitle="5Y CAGR: 18.4%"
          icon={Bot}
          accentColor="text-purple-500 bg-purple-500/10"
        />
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="enterprise-card p-5">
          <h2 className="text-base font-semibold text-slate-900 dark:text-white">
            Industry Market Size Trajectory (2021–2026, $B)
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">
            Annualized global revenue across core technology verticals
          </p>
          <div className="h-80">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={timeline}>
                <CartesianGrid strokeDasharray="3 3" stroke="#334155" opacity={0.25} />
                <XAxis dataKey="year" stroke="#94A3B8" fontSize={12} />
                <YAxis stroke="#94A3B8" fontSize={12} />
                <Tooltip content={<ChartTooltip valuePrefix="$" valueSuffix="B" />} />
                <Legend wrapperStyle={{ fontSize: '12px' }} />
                <Line type="monotone" dataKey="ai" name="AI" stroke="#2563EB" strokeWidth={2.5} />
                <Line type="monotone" dataKey="cloud" name="Cloud" stroke="#0EA5E9" strokeWidth={2.5} />
                <Line
                  type="monotone"
                  dataKey="semiconductors"
                  name="Semiconductors"
                  stroke="#16A34A"
                  strokeWidth={2.5}
                />
                <Line type="monotone" dataKey="robotics" name="Robotics" stroke="#A855F7" strokeWidth={2.5} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="enterprise-card p-5">
          <h2 className="text-base font-semibold text-slate-900 dark:text-white">
            Enterprise Technology Adoption Trends (%)
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">
            Quarterly enterprise penetration across Fortune 1000 deployments
          </p>
          <div className="h-80">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={adoptionTrends}>
                <CartesianGrid strokeDasharray="3 3" stroke="#334155" opacity={0.25} />
                <XAxis dataKey="name" stroke="#94A3B8" fontSize={11} />
                <YAxis stroke="#94A3B8" fontSize={12} domain={[0, 100]} />
                <Tooltip content={<ChartTooltip valueSuffix="%" />} />
                <Legend wrapperStyle={{ fontSize: '12px' }} />
                <Bar dataKey="q1" name="Q1" fill="#64748B" radius={[3, 3, 0, 0]} />
                <Bar dataKey="q2" name="Q2" fill="#3B82F6" radius={[3, 3, 0, 0]} />
                <Bar dataKey="q3" name="Q3" fill="#2563EB" radius={[3, 3, 0, 0]} />
                <Bar dataKey="q4" name="Q4" fill="#16A34A" radius={[3, 3, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Growth Summary Table */}
      <div className="enterprise-card overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-700/60">
          <h2 className="text-base font-semibold text-slate-900 dark:text-white">
            Technology Sector Growth Summary
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 dark:bg-[#111D32] text-xs uppercase text-slate-500 dark:text-slate-400">
              <tr>
                <th className="px-5 py-3">Sector</th>
                <th className="px-5 py-3 text-right">2026 Market Size</th>
                <th className="px-5 py-3 text-right">YoY Growth</th>
                <th className="px-5 py-3 text-right">5-Year CAGR</th>
                <th className="px-5 py-3 text-right">Enterprise Adoption</th>
                <th className="px-5 py-3">Key Leaders</th>
                <th className="px-5 py-3">Outlook</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-700/60">
              {metrics.map((row) => (
                <tr key={row.sector} className="hover:bg-slate-50 dark:hover:bg-[#1E314E]/60">
                  <td className="px-5 py-3.5 font-semibold text-slate-900 dark:text-white">
                    {row.sector}
                  </td>
                  <td className="px-5 py-3.5 text-right tabular-nums font-medium">
                    {row.marketSize2026}
                  </td>
                  <td className="px-5 py-3.5 text-right tabular-nums text-[#16A34A] font-semibold">
                    +{(row.yoyGrowth ?? 0).toFixed(1)}%
                  </td>
                  <td className="px-5 py-3.5 text-right tabular-nums">{row.cagr5Yr}</td>
                  <td className="px-5 py-3.5 text-right tabular-nums">{row.enterpriseAdoption}%</td>
                  <td className="px-5 py-3.5 text-slate-600 dark:text-slate-300">{row.topLeader}</td>
                  <td className="px-5 py-3.5">
                    <span className="inline-flex rounded-full bg-[#2563EB]/15 text-[#2563EB] px-2.5 py-0.5 text-xs font-medium">
                      {row.outlook}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
