import { useState, useEffect, useCallback } from 'react';
import {
  UploadCloud,
  Globe2,
  Clock,
  ShieldCheck,
  Award,
  TrendingUp,
  AlertCircle,
  CheckCircle2,
  RefreshCw,
} from 'lucide-react';
import { garmentConnectService } from '../../services/garmentConnectService';
import { USE_MOCK_API } from '../../services/apiClient';
import KpiCard from '../../components/common/KpiCard';
import { formatCurrency } from '../../utils/formatters';

export default function GarmentConnectWorkspace() {
  const [health, setHealth] = useState(null);
  const [dashboard, setDashboard] = useState(null);
  const [weekly, setWeekly] = useState(null);
  const [crossBorder, setCrossBorder] = useState(null);
  const [operations, setOperations] = useState(null);
  const [grants, setGrants] = useState(null);
  const [indicators, setIndicators] = useState(null);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [uploadStatus, setUploadStatus] = useState('');
  const [datasetType, setDatasetType] = useState('financial_transactions');
  const [selectedFile, setSelectedFile] = useState(null);

  const [feedbackDept, setFeedbackDept] = useState('Stitching');
  const [feedbackScore, setFeedbackScore] = useState('4.2');
  const [feedbackCategory, setFeedbackCategory] = useState('workplace_safety');
  const [feedbackMsg, setFeedbackMsg] = useState('');

  const loadAll = useCallback(async () => {
    setError('');
    setLoading(true);
    try {
      const h = await garmentConnectService.getHealth();
      setHealth(h);

      if (USE_MOCK_API) {
        return;
      }

      const [dash, wk, cb, ops, gr, econ] = await Promise.all([
        garmentConnectService.getDashboard().catch(() => null),
        garmentConnectService.getWeeklyFinancials().catch(() => null),
        garmentConnectService.getCrossBorderMovements().catch(() => null),
        garmentConnectService.getOperations().catch(() => null),
        garmentConnectService.getGrants().catch(() => null),
        garmentConnectService.getEconomicIndicators().catch(() => null),
      ]);
      setDashboard(dash);
      setWeekly(wk);
      setCrossBorder(cb);
      setOperations(ops);
      setGrants(gr);
      setIndicators(econ);
    } catch (err) {
      setError(err.message || 'Unable to connect to Garment Connect backend.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleUpload = async (e) => {
    e.preventDefault();
    if (!selectedFile) return;
    setError('');
    setUploadStatus('');
    try {
      const res = await garmentConnectService.uploadDataset({
        file: selectedFile,
        datasetType,
      });
      setUploadStatus(
        `Uploaded ${res.filename}: ${res.quality_report.valid_rows_count} valid rows, ${res.quality_report.invalid_rows_count} invalid rows.`
      );
      setSelectedFile(null);
      await loadAll();
    } catch (err) {
      setError(err.message || 'Dataset upload failed.');
    }
  };

  const handleFeedbackSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setFeedbackMsg('');
    try {
      await garmentConnectService.submitWorkerFeedback({
        feedback_date: new Date().toISOString().slice(0, 10),
        department: feedbackDept,
        satisfaction_score: Number(feedbackScore),
        feedback_category: feedbackCategory,
        is_anonymous: true,
      });
      setFeedbackMsg('Anonymous worker satisfaction feedback recorded.');
      await loadAll();
    } catch (err) {
      setError(err.message || 'Failed to submit worker feedback.');
    }
  };

  const fin = dashboard?.financial_overview || {};
  const opsOverview = dashboard?.operations_overview || {};

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
            Garment Connect Operations & Finance
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Live integration workspace for financial uploads, cross-border flows, 24h turnaround, hygiene, and grants.
          </p>
        </div>

        <div className="flex items-center gap-3">
          {health && (
            <span
              className={`rounded-full px-3 py-1 text-xs font-semibold ${
                health.status === 'healthy'
                  ? 'bg-[#16A34A]/15 text-[#16A34A]'
                  : 'bg-amber-500/15 text-amber-500'
              }`}
            >
              Backend: {health.status} ({health.database?.status})
            </span>
          )}
          <button onClick={loadAll} disabled={loading} className="btn-primary">
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>
      </div>

      {USE_MOCK_API && (
        <div className="rounded-lg border border-blue-500/30 bg-blue-500/10 px-4 py-3 text-xs text-blue-700 dark:text-blue-300">
          Mock mode is currently enabled (<code>VITE_USE_MOCK_API=true</code>). Set{' '}
          <code>VITE_USE_MOCK_API=false</code> and configure Supabase Auth in <code>frontend/.env</code> to interact with live backend endpoints.
        </div>
      )}

      {error && (
        <div className="flex items-center gap-2 rounded-lg border border-[#DC4545]/40 bg-[#DC4545]/10 px-4 py-3 text-sm text-[#DC4545]">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {uploadStatus && (
        <div className="flex items-center gap-2 rounded-lg border border-[#16A34A]/40 bg-[#16A34A]/10 px-4 py-3 text-sm text-[#16A34A]">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{uploadStatus}</span>
        </div>
      )}

      {/* KPI Summary */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <KpiCard
          title="Total Incoming Funds"
          value={formatCurrency(fin.total_incoming || 0)}
          subtitle={`${fin.transaction_count || 0} transactions`}
          icon={TrendingUp}
        />
        <KpiCard
          title="Net Cash Flow"
          value={formatCurrency(fin.net_cash_flow || 0)}
          subtitle={`${fin.delayed_transactions_count || 0} delayed payments`}
          icon={Globe2}
          accentColor="text-indigo-500 bg-indigo-500/10"
        />
        <KpiCard
          title="24h Turnaround SLA"
          value={`${opsOverview.sla_compliance_rate_pct ?? 0}%`}
          subtitle={`${opsOverview.delayed_orders_count || 0} delayed orders`}
          icon={Clock}
          accentColor="text-amber-500 bg-amber-500/10"
        />
        <KpiCard
          title="Hygiene Compliance"
          value={`${opsOverview.hygiene_compliance_rate_pct ?? 0}%`}
          subtitle={`Worker avg: ${opsOverview.worker_satisfaction_avg ?? 'N/A'}/5.0`}
          icon={ShieldCheck}
          accentColor="text-[#16A34A] bg-[#16A34A]/10"
        />
      </div>

      {/* Upload + Worker Feedback */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <form onSubmit={handleUpload} className="enterprise-card p-5 space-y-4">
          <div className="flex items-center gap-2">
            <UploadCloud className="h-5 w-5 text-[#2563EB]" />
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              Upload CSV / XLSX Dataset
            </h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <select
              value={datasetType}
              onChange={(e) => setDatasetType(e.target.value)}
              className="enterprise-input text-sm"
            >
              <option value="financial_transactions">Financial Transactions</option>
              <option value="cross_border_movements">Cross-Border Movements</option>
              <option value="operations_data">Operations Turnaround Data</option>
            </select>

            <input
              type="file"
              accept=".csv,.xlsx"
              onChange={(e) => setSelectedFile(e.target.files?.[0] || null)}
              className="enterprise-input text-xs py-2"
            />
          </div>

          <button type="submit" disabled={!selectedFile || USE_MOCK_API} className="btn-primary">
            <UploadCloud className="h-4 w-4" />
            Upload & Analyze
          </button>
        </form>

        <form onSubmit={handleFeedbackSubmit} className="enterprise-card p-5 space-y-4">
          <h2 className="text-base font-semibold text-slate-900 dark:text-white">
            Anonymous Worker Satisfaction Feedback
          </h2>

          {feedbackMsg && (
            <p className="text-xs text-[#16A34A] font-medium">{feedbackMsg}</p>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <input
              type="text"
              value={feedbackDept}
              onChange={(e) => setFeedbackDept(e.target.value)}
              placeholder="Department"
              className="enterprise-input text-sm"
            />
            <input
              type="number"
              min="1"
              max="5"
              step="0.1"
              value={feedbackScore}
              onChange={(e) => setFeedbackScore(e.target.value)}
              placeholder="Score (1-5)"
              className="enterprise-input text-sm"
            />
            <input
              type="text"
              value={feedbackCategory}
              onChange={(e) => setFeedbackCategory(e.target.value)}
              placeholder="Category"
              className="enterprise-input text-sm"
            />
          </div>

          <button type="submit" disabled={USE_MOCK_API} className="btn-primary">
            Submit Feedback
          </button>
        </form>
      </div>

      {/* Cross-Border, Grants & Economic Indicators */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="enterprise-card p-5 space-y-3">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
            <Globe2 className="h-4 w-4 text-[#2563EB]" /> Cross-Border Destinations
          </h3>
          {(crossBorder?.top_destination_countries || []).length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400">
              No cross-border movement records loaded yet.
            </p>
          ) : (
            <ul className="space-y-2 text-xs">
              {crossBorder.top_destination_countries.slice(0, 5).map((c) => (
                <li key={c.country} className="flex justify-between text-slate-700 dark:text-slate-300">
                  <span>{c.country}</span>
                  <span className="font-semibold">
                    {formatCurrency(c.total_amount)} ({c.share_pct}%)
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="enterprise-card p-5 space-y-3">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
            <Award className="h-4 w-4 text-[#16A34A]" /> Matched Grants
          </h3>
          {(grants?.grants || []).length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {grants?.explanation || 'No verified grants loaded.'}
            </p>
          ) : (
            <ul className="space-y-2 text-xs">
              {grants.grants.slice(0, 4).map((g) => (
                <li key={g.id} className="text-slate-700 dark:text-slate-300">
                  <p className="font-semibold">{g.grant_name}</p>
                  <p className="text-slate-500">{g.funding_amount} • {g.funding_organisation}</p>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="enterprise-card p-5 space-y-3">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
            Weekly & Operations Signals
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Weekly summaries: {(weekly?.weeks || []).length} • Economic indicators:{' '}
            {indicators?.total ?? 0}
          </p>
          {(operations?.bottlenecks || []).length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400">
              No operational bottlenecks flagged.
            </p>
          ) : (
            <ul className="list-disc pl-4 space-y-1 text-xs text-amber-600 dark:text-amber-400">
              {operations.bottlenecks.map((b, i) => (
                <li key={i}>{b}</li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
