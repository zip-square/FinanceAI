import { useState, useCallback, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Search,
  TrendingUp,
  TrendingDown,
  ArrowUp,
  ArrowDown,
  Plus,
  Trash2,
  Sparkles,
  AlertCircle,
  RefreshCw,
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
import { stockService } from '../../services/stockService';
import { USE_MOCK_API } from '../../services/apiClient';
import { useLanguage } from '../../context/LanguageContext';
import { useAsync } from '../../hooks/useAsync';
import LoadingState from '../../components/common/LoadingState';
import ErrorState from '../../components/common/ErrorState';
import EmptyState from '../../components/common/EmptyState';
import ChartTooltip from '../../components/charts/ChartTooltip';
import AIFaceAvatar from '../../components/ai/AIFaceAvatar';
import { formatCurrency, formatPercent } from '../../utils/formatters';

const TIME_RANGES = [
  { key: '1D', label: 'Daily (1D)' },
  { key: '1W', label: 'Weekly (1W)' },
  { key: '1M', label: 'Monthly (1M)' },
  { key: '1Y', label: 'Yearly (1Y)' },
];

export default function StockAnalytics() {
  const { language } = useLanguage();
  const [searchParams] = useSearchParams();
  const initialTicker = searchParams.get('ticker') || 'NVDA';

  const fetchQuotes = useCallback(() => stockService.getStockQuotes(), []);
  const { data: companies, loading, error, execute } = useAsync(fetchQuotes, true);

  const [search, setSearch] = useState('');
  const [selectedTicker, setSelectedTicker] = useState(initialTicker);
  const [compareTicker, setCompareTicker] = useState('MSFT');
  const [range, setRange] = useState('1M');

  // Invested Stocks & Live Gemini Analysis state
  const [holdings, setHoldings] = useState(() => stockService.loadLocalHoldings());
  const [newTicker, setNewTicker] = useState('');
  const [newShares, setNewShares] = useState('10');
  const [newBuyPrice, setNewBuyPrice] = useState('100');
  const [newCurrency, setNewCurrency] = useState('USD');
  const [analysisQuestion, setAnalysisQuestion] = useState(
    'Analyze my invested stocks, live price movements, unrealized P&L, concentration risks, and actionable outlook.'
  );
  const [analyzing, setAnalyzing] = useState(false);
  const [addingStock, setAddingStock] = useState(false);
  const [analysisError, setAnalysisError] = useState('');
  const [liveResult, setLiveResult] = useState(null);
  const [selectedLiveQuoteTicker, setSelectedLiveQuoteTicker] = useState('');

  const autoAnalyzedRef = useState(() => ({ done: false }))[0];

  const runPortfolioAnalysis = useCallback(
    async (targetHoldings, preferredTicker = '') => {
      if (USE_MOCK_API || !targetHoldings || targetHoldings.length === 0) return;
      setAnalysisError('');
      setAnalyzing(true);
      try {
        const res = await stockService.analyzeInvestedStocks({
          holdings: targetHoldings,
          question: analysisQuestion,
          language,
          fetchLiveQuotes: true,
        });

        // Sync canonical tickers returned by backend (e.g. TESLA -> TSLA) into holdings
        const normalizedHoldings = targetHoldings.map((h) => {
          const matchedQuote = (res.quotes || []).find(
            (q) =>
              q.ticker.toUpperCase() === h.ticker.toUpperCase() ||
              (q.requested_ticker && q.requested_ticker.toUpperCase() === h.ticker.toUpperCase())
          );
          if (!matchedQuote) return h;
          return {
            ...h,
            ticker: matchedQuote.ticker,
            company_name: matchedQuote.company_name || h.company_name,
            currency: matchedQuote.currency || h.currency || 'USD',
          };
        });
        setHoldings(normalizedHoldings);
        stockService.saveLocalHoldings(normalizedHoldings);
        setLiveResult(res);

        const preferredMatch = preferredTicker
          ? (res.quotes || []).find(
              (q) =>
                q.ticker.toUpperCase() === preferredTicker.toUpperCase() ||
                (q.requested_ticker &&
                  q.requested_ticker.toUpperCase() === preferredTicker.toUpperCase())
            )
          : null;
        const firstWithQuote = (res.quotes || []).find((q) => q.current_price != null);
        setSelectedLiveQuoteTicker(
          preferredMatch?.ticker || firstWithQuote?.ticker || res.quotes?.[0]?.ticker || ''
        );
      } catch (err) {
        setAnalysisError(
          err.message || 'Live portfolio analysis is temporarily unavailable. Please retry shortly.'
        );
      } finally {
        setAnalyzing(false);
      }
    },
    [analysisQuestion, language]
  );

  useEffect(() => {
    const paramTicker = searchParams.get('ticker');
    if (paramTicker) setSelectedTicker(paramTicker);
  }, [searchParams]);

  useEffect(() => {
    stockService.getInvestedPortfolio().then((loaded) => {
      if (Array.isArray(loaded) && loaded.length > 0) {
        setHoldings(loaded);
      }
    });
  }, []);

  useEffect(() => {
    if (!USE_MOCK_API && !autoAnalyzedRef.done && holdings.length > 0 && !liveResult && !analyzing) {
      autoAnalyzedRef.done = true;
      runPortfolioAnalysis(holdings);
    }
  }, [analyzing, autoAnalyzedRef, holdings, liveResult, runPortfolioAnalysis]);

  const handleAddHolding = async (e) => {
    e.preventDefault();
    const rawInput = newTicker.trim().toUpperCase();
    const sharesNum = Number(newShares);
    const priceNum = Number(newBuyPrice);
    if (!rawInput || sharesNum <= 0 || priceNum <= 0 || addingStock) return;

    setAnalysisError('');
    setAddingStock(true);
    let canonicalTicker = rawInput;
    let resolvedCompanyName = null;
    let resolvedCurrency = newCurrency.trim().toUpperCase() || 'USD';
    let instantQuote = null;

    if (!USE_MOCK_API) {
      try {
        instantQuote = await stockService.getLiveSingleQuote(rawInput);
        if (instantQuote?.ticker) {
          canonicalTicker = instantQuote.ticker.toUpperCase();
          resolvedCompanyName = instantQuote.company_name || null;
          resolvedCurrency = instantQuote.currency || resolvedCurrency;
        }
      } catch {
        // Fallback to rawInput; full analyze call will also resolve
      }
    }

    const updated = [
      ...holdings.filter(
        (h) =>
          h.ticker.toUpperCase() !== rawInput && h.ticker.toUpperCase() !== canonicalTicker
      ),
      {
        ticker: canonicalTicker,
        company_name: resolvedCompanyName,
        shares: sharesNum,
        buy_price: priceNum,
        currency: resolvedCurrency,
      },
    ];
    setHoldings(updated);
    stockService.saveLocalHoldings(updated);
    setNewTicker('');
    setSelectedLiveQuoteTicker(canonicalTicker);

    // Immediately show live quote row details even before full Gemini analysis completes
    if (instantQuote && instantQuote.current_price != null) {
      const investedVal = Number((sharesNum * priceNum).toFixed(2));
      const curVal = Number((sharesNum * instantQuote.current_price).toFixed(2));
      const pnl = Number((curVal - investedVal).toFixed(2));
      const pnlPct = investedVal > 0 ? Number(((pnl / investedVal) * 100).toFixed(2)) : 0;
      setLiveResult((prev) => {
        const existingQuotes = (prev?.quotes || []).filter(
          (q) => q.ticker.toUpperCase() !== rawInput && q.ticker.toUpperCase() !== canonicalTicker
        );
        return {
          ...(prev || { portfolio_summary: {}, ai_analysis: null, model_used: 'pending', token_usage: {} }),
          quotes: [
            ...existingQuotes,
            {
              ...instantQuote,
              ticker: canonicalTicker,
              requested_ticker: rawInput,
              invested_value: investedVal,
              current_value: curVal,
              unrealized_pnl: pnl,
              unrealized_pnl_pct: pnlPct,
              shares: sharesNum,
              buy_price: priceNum,
            },
          ],
        };
      });
    }

    setAddingStock(false);
    await runPortfolioAnalysis(updated, canonicalTicker);
  };

  const handleRemoveHolding = (tickerToRemove) => {
    const updated = holdings.filter((h) => h.ticker !== tickerToRemove);
    setHoldings(updated);
    stockService.saveLocalHoldings(updated);
    if (selectedLiveQuoteTicker === tickerToRemove) {
      setSelectedLiveQuoteTicker(updated[0]?.ticker || '');
    }
    if (updated.length > 0 && !USE_MOCK_API) {
      runPortfolioAnalysis(updated, updated[0]?.ticker || '');
    } else if (updated.length === 0) {
      setLiveResult(null);
    }
  };

  const handleAnalyzeWithGemini = async () => {
    if (holdings.length === 0 || analyzing) return;
    await runPortfolioAnalysis(holdings, selectedLiveQuoteTicker);
  };

  if (loading) return <LoadingState message="Loading stock analytics..." />;
  if (error) return <ErrorState message={error} onRetry={execute} />;

  const list = companies || [];
  const filteredCompanies = list.filter(
    (c) =>
      c.name.toLowerCase().includes(search.toLowerCase()) ||
      c.ticker.toLowerCase().includes(search.toLowerCase())
  );

  const selected = list.find((c) => c.ticker === selectedTicker) || list[0];
  const compared = list.find((c) => c.ticker === compareTicker) || list[1];

  const primarySeries = selected?.stockHistory[range] || [];
  const compareSeries = compared?.stockHistory[range] || [];
  const comparisonData = primarySeries.map((pt, idx) => ({
    label: pt.label,
    [selected.ticker]: pt.price,
    [compared.ticker]: compareSeries[idx]?.price ?? null,
  }));

  const isPositive = selected?.dailyChangePercent >= 0;
  const activeLiveQuote = (liveResult?.quotes || []).find(
    (q) => q.ticker === selectedLiveQuoteTicker
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white">
            Live Stock Analytics &amp; AI Portfolio Advisor
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Add your invested stocks below and run real-time market quotes + AI portfolio intelligence.
          </p>
        </div>

        <div className="relative w-full md:w-72">
          <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter benchmark ticker..."
            className="enterprise-input pl-9"
          />
        </div>
      </div>

      {/* Invested Stocks Portfolio & Live AI Analyzer */}
      <div className="enterprise-card p-4 sm:p-5 space-y-5 border-[#2563EB]/40">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="flex items-center gap-3">
            <AIFaceAvatar
              phase={analyzing ? 'thinking' : liveResult ? 'speaking' : 'idle'}
              emotion={
                liveResult?.portfolio_summary?.total_unrealized_pnl < 0
                  ? 'cautious'
                  : 'encouraging'
              }
              size={64}
            />
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-[#2563EB]" />
                My Invested Stocks (Live AI Analysis)
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Enter US or global tickers (e.g. NVDA, AAPL, MSFT, RELIANCE.NS, TCS.NS), shares, and buy price.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleAnalyzeWithGemini}
            disabled={analyzing || holdings.length === 0 || USE_MOCK_API}
            className="btn-primary w-full sm:w-auto justify-center"
          >
            <RefreshCw className={`h-4 w-4 ${analyzing ? 'animate-spin' : ''}`} />
            {analyzing ? 'Analyzing Portfolio...' : 'Analyze Live Portfolio'}
          </button>
        </div>

        {USE_MOCK_API && (
          <p className="text-xs text-amber-600 dark:text-amber-400">
            Live AI portfolio analysis is unavailable in offline demonstration mode.
          </p>
        )}

        {analysisError && (
          <div className="flex items-center gap-2 rounded-lg border border-[#DC4545]/40 bg-[#DC4545]/10 px-4 py-3 text-sm text-[#DC4545]">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{analysisError}</span>
          </div>
        )}

        {/* Add Invested Stock Form */}
        <form onSubmit={handleAddHolding} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          <input
            type="text"
            value={newTicker}
            onChange={(e) => setNewTicker(e.target.value)}
            placeholder="Ticker or Name (e.g. TSLA, TESLA, AAPL)"
            className="enterprise-input text-sm"
            required
          />
          <input
            type="number"
            min="0.001"
            step="any"
            value={newShares}
            onChange={(e) => setNewShares(e.target.value)}
            placeholder="Shares"
            className="enterprise-input text-sm"
            required
          />
          <input
            type="number"
            min="0.01"
            step="any"
            value={newBuyPrice}
            onChange={(e) => setNewBuyPrice(e.target.value)}
            placeholder="Buy Price"
            className="enterprise-input text-sm"
            required
          />
          <input
            type="text"
            value={newCurrency}
            onChange={(e) => setNewCurrency(e.target.value)}
            placeholder="Currency (USD/INR)"
            className="enterprise-input text-sm"
          />
          <button
            type="submit"
            disabled={addingStock}
            className="btn-primary justify-center text-sm sm:col-span-2 lg:col-span-1 disabled:opacity-60"
          >
            <Plus className="h-4 w-4" />
            {addingStock ? 'Fetching Quote...' : 'Add Stock'}
          </button>
        </form>

        {/* Holdings Table */}
        <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-700/60">
          <table className="w-full min-w-[600px] text-left text-sm">
            <thead className="bg-slate-50 dark:bg-[#111D32] text-xs uppercase text-slate-500 dark:text-slate-400">
              <tr>
                <th className="px-4 py-2.5">Ticker</th>
                <th className="px-4 py-2.5 text-right">Shares</th>
                <th className="px-4 py-2.5 text-right">Buy Price</th>
                <th className="px-4 py-2.5 text-right">Invested</th>
                <th className="px-4 py-2.5 text-right">Live Price</th>
                <th className="px-4 py-2.5 text-right">Unrealized P&amp;L</th>
                <th className="px-4 py-2.5 text-right">Remove</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-700/60">
              {holdings.map((h) => {
                const quote = (liveResult?.quotes || []).find(
                  (q) =>
                    q.ticker.toUpperCase() === h.ticker.toUpperCase() ||
                    (q.requested_ticker && q.requested_ticker.toUpperCase() === h.ticker.toUpperCase())
                );
                const invested = h.shares * h.buy_price;
                const pnl = quote?.unrealized_pnl;
                const pnlPct = quote?.unrealized_pnl_pct;
                const isSelectedRow =
                  selectedLiveQuoteTicker &&
                  (selectedLiveQuoteTicker.toUpperCase() === h.ticker.toUpperCase() ||
                    (quote && selectedLiveQuoteTicker.toUpperCase() === quote.ticker.toUpperCase()));
                return (
                  <tr
                    key={h.ticker}
                    onClick={() => setSelectedLiveQuoteTicker(quote?.ticker || h.ticker.toUpperCase())}
                    className={`cursor-pointer transition-colors ${
                      isSelectedRow
                        ? 'bg-[#2563EB]/8 dark:bg-[#2563EB]/15'
                        : 'hover:bg-slate-50 dark:hover:bg-[#16243A]/60'
                    }`}
                  >
                    <td className="px-4 py-2.5 font-bold text-[#2563EB]">
                      <div className="flex flex-col">
                        <span className="hover:underline">{h.ticker.toUpperCase()}</span>
                        {(quote?.company_name || h.company_name) && (
                          <span className="text-[11px] font-normal text-slate-500 dark:text-slate-400">
                            {quote?.company_name || h.company_name}
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-2.5 text-right tabular-nums">{h.shares}</td>
                    <td className="px-4 py-2.5 text-right tabular-nums">
                      {h.buy_price} {h.currency || 'USD'}
                    </td>
                    <td className="px-4 py-2.5 text-right tabular-nums font-medium">
                      {invested.toFixed(2)} {h.currency || 'USD'}
                    </td>
                    <td className="px-4 py-2.5 text-right tabular-nums">
                      {quote?.current_price != null
                        ? `${quote.current_price} ${quote.currency}`
                        : analyzing || addingStock
                        ? 'Fetching...'
                        : liveResult
                        ? 'Unavailable'
                        : '—'}
                    </td>
                    <td
                      className={`px-4 py-2.5 text-right tabular-nums font-semibold ${
                        pnl == null
                          ? 'text-slate-400'
                          : pnl >= 0
                          ? 'text-[#16A34A]'
                          : 'text-[#DC4545]'
                      }`}
                    >
                      {pnl != null
                        ? `${pnl >= 0 ? '+' : ''}${pnl.toFixed(2)} (${pnlPct >= 0 ? '+' : ''}${pnlPct}%)`
                        : '—'}
                    </td>
                    <td className="px-4 py-2.5 text-right">
                      <button
                        type="button"
                        onClick={(ev) => {
                          ev.stopPropagation();
                          handleRemoveHolding(h.ticker);
                        }}
                        className="text-slate-400 hover:text-[#DC4545] p-1"
                        title="Remove holding"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* Custom AI Analysis Question */}
        <input
          type="text"
          value={analysisQuestion}
          onChange={(e) => setAnalysisQuestion(e.target.value)}
          placeholder="Ask AI a specific question about your invested stocks..."
          className="enterprise-input text-sm"
        />

        {/* Live AI Stock Output */}
        {liveResult && (
          <div className="space-y-4 pt-2">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div className="rounded-xl border border-slate-200 dark:border-slate-700 p-3.5">
                <p className="text-xs text-slate-500">Total Invested</p>
                <p className="text-lg font-bold text-slate-900 dark:text-white">
                  {formatCurrency(liveResult.portfolio_summary?.total_invested_value || 0)}
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 dark:border-slate-700 p-3.5">
                <p className="text-xs text-slate-500">Live Portfolio Value</p>
                <p className="text-lg font-bold text-slate-900 dark:text-white">
                  {liveResult.portfolio_summary?.total_current_value != null
                    ? formatCurrency(liveResult.portfolio_summary.total_current_value)
                    : 'Partial Quotes'}
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 dark:border-slate-700 p-3.5">
                <p className="text-xs text-slate-500">Total Unrealized P&amp;L</p>
                <p
                  className={`text-lg font-bold ${
                    (liveResult.portfolio_summary?.total_unrealized_pnl ?? 0) >= 0
                      ? 'text-[#16A34A]'
                      : 'text-[#DC4545]'
                  }`}
                >
                  {liveResult.portfolio_summary?.total_unrealized_pnl != null
                    ? `${formatCurrency(liveResult.portfolio_summary.total_unrealized_pnl)} (${liveResult.portfolio_summary.total_unrealized_pnl_pct}%)`
                    : 'Needs Live Quotes'}
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 dark:border-slate-700 p-3.5">
                <p className="text-xs text-slate-500">Intelligence Status</p>
                <p className="text-sm font-bold text-[#2563EB] mt-1 capitalize">
                  {liveResult.ai_analysis?.confidence ? `${liveResult.ai_analysis.confidence} confidence` : 'Analyzing...'}
                </p>
                <p className="text-[11px] text-slate-400">
                  {liveResult.ai_analysis?.confidence
                    ? `${liveResult.portfolio_summary?.live_quotes_available ?? 0}/${liveResult.portfolio_summary?.holdings_count ?? 0} live quotes`
                    : 'Fetching AI insight...'}
                </p>
              </div>
            </div>

            {/* Selected Stock Live Detail Banner */}
            {activeLiveQuote && (
              <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-[#0F1B2E] p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-base font-bold text-slate-900 dark:text-white">
                        {activeLiveQuote.company_name || activeLiveQuote.ticker}
                      </span>
                      <span className="rounded-full bg-[#2563EB]/15 px-2.5 py-0.5 text-xs font-bold text-[#2563EB]">
                        {activeLiveQuote.ticker}
                      </span>
                      {activeLiveQuote.exchange && (
                        <span className="text-xs text-slate-500 dark:text-slate-400">
                          {activeLiveQuote.exchange}
                        </span>
                      )}
                      {activeLiveQuote.market_state && (
                        <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
                          {activeLiveQuote.market_state}
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      Position: {activeLiveQuote.shares} shares @ {activeLiveQuote.buy_price}{' '}
                      {activeLiveQuote.currency} • Weight {activeLiveQuote.allocation_pct ?? 0}%
                    </p>
                  </div>

                  {activeLiveQuote.current_price != null ? (
                    <div className="text-right">
                      <p className="text-xl font-bold tabular-nums text-slate-900 dark:text-white">
                        {activeLiveQuote.current_price} {activeLiveQuote.currency}
                      </p>
                      {activeLiveQuote.daily_change != null && (
                        <p
                          className={`text-xs font-semibold tabular-nums ${
                            activeLiveQuote.daily_change >= 0 ? 'text-[#16A34A]' : 'text-[#DC4545]'
                          }`}
                        >
                          {activeLiveQuote.daily_change >= 0 ? '+' : ''}
                          {activeLiveQuote.daily_change} ({activeLiveQuote.daily_change_pct >= 0 ? '+' : ''}
                          {activeLiveQuote.daily_change_pct}%) Today
                        </p>
                      )}
                    </div>
                  ) : (
                    <span className="text-xs font-semibold text-amber-600 dark:text-amber-400">
                      Live market price unavailable for "{activeLiveQuote.ticker}"
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 text-xs">
                  <div className="rounded-lg bg-white dark:bg-[#111D32] border border-slate-200 dark:border-slate-700/60 p-2.5">
                    <span className="text-slate-500">Current Value</span>
                    <p className="font-bold text-slate-900 dark:text-white mt-0.5 tabular-nums">
                      {activeLiveQuote.current_value != null
                        ? `${activeLiveQuote.current_value.toFixed(2)} ${activeLiveQuote.currency}`
                        : '—'}
                    </p>
                  </div>
                  <div className="rounded-lg bg-white dark:bg-[#111D32] border border-slate-200 dark:border-slate-700/60 p-2.5">
                    <span className="text-slate-500">Day High / Low</span>
                    <p className="font-semibold text-slate-900 dark:text-white mt-0.5 tabular-nums">
                      {activeLiveQuote.day_high != null && activeLiveQuote.day_low != null
                        ? `${activeLiveQuote.day_high} / ${activeLiveQuote.day_low}`
                        : '—'}
                    </p>
                  </div>
                  <div className="rounded-lg bg-white dark:bg-[#111D32] border border-slate-200 dark:border-slate-700/60 p-2.5">
                    <span className="text-slate-500">52W High / Low</span>
                    <p className="font-semibold text-slate-900 dark:text-white mt-0.5 tabular-nums">
                      {activeLiveQuote.fifty_two_week_high != null &&
                      activeLiveQuote.fifty_two_week_low != null
                        ? `${activeLiveQuote.fifty_two_week_high} / ${activeLiveQuote.fifty_two_week_low}`
                        : '—'}
                    </p>
                  </div>
                  <div className="rounded-lg bg-white dark:bg-[#111D32] border border-slate-200 dark:border-slate-700/60 p-2.5">
                    <span className="text-slate-500">Prev Close</span>
                    <p className="font-semibold text-slate-900 dark:text-white mt-0.5 tabular-nums">
                      {activeLiveQuote.previous_close != null
                        ? `${activeLiveQuote.previous_close} ${activeLiveQuote.currency}`
                        : '—'}
                    </p>
                  </div>
                  <div className="rounded-lg bg-white dark:bg-[#111D32] border border-slate-200 dark:border-slate-700/60 p-2.5">
                    <span className="text-slate-500">Volume</span>
                    <p className="font-semibold text-slate-900 dark:text-white mt-0.5 tabular-nums">
                      {activeLiveQuote.volume != null
                        ? activeLiveQuote.volume.toLocaleString()
                        : '—'}
                    </p>
                  </div>
                </div>
              </div>
            )}

            {activeLiveQuote?.price_history?.length > 0 && (
              <div className="rounded-xl border border-slate-200 dark:border-slate-700 p-4">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white mb-3">
                  {activeLiveQuote.ticker} Live 1-Month Market Trend ({activeLiveQuote.currency})
                </h3>
                <div className="h-56">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={activeLiveQuote.price_history}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#334155" opacity={0.25} />
                      <XAxis dataKey="label" stroke="#94A3B8" fontSize={11} />
                      <YAxis stroke="#94A3B8" fontSize={11} domain={['auto', 'auto']} />
                      <Tooltip content={<ChartTooltip />} />
                      <Area
                        type="monotone"
                        dataKey="price"
                        name={activeLiveQuote.ticker}
                        stroke="#2563EB"
                        strokeWidth={2}
                        fill="#2563EB"
                        fillOpacity={0.18}
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              </div>
            )}

            {liveResult.ai_analysis && (
            <div className="rounded-xl border border-[#2563EB]/30 bg-[#2563EB]/5 dark:bg-[#2563EB]/10 p-4 space-y-3">
              <p className="text-xs font-bold uppercase tracking-wider text-[#2563EB]">
                AI Executive Summary
              </p>
              <p className="text-sm text-slate-800 dark:text-slate-100 leading-relaxed">
                {liveResult.ai_analysis?.executive_summary}
              </p>
              <p className="text-xs font-bold uppercase tracking-wider text-slate-500 pt-1">
                Detailed Analysis
              </p>
              <p className="text-sm text-slate-700 dark:text-slate-200 whitespace-pre-line leading-relaxed">
                {liveResult.ai_analysis?.detailed_analysis}
              </p>

              {(liveResult.ai_analysis?.holding_insights || []).length > 0 && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2">
                  {liveResult.ai_analysis.holding_insights.map((hi) => (
                    <div
                      key={hi.ticker}
                      className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#111D32] p-3 text-xs space-y-1.5"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-[#2563EB]">{hi.ticker}</span>
                        <span className="rounded-full bg-slate-100 dark:bg-slate-800 px-2 py-0.5 font-semibold capitalize">
                          {hi.stance}
                        </span>
                      </div>
                      <p className="text-slate-700 dark:text-slate-200">{hi.summary}</p>
                      <p className="text-slate-500 dark:text-slate-400">
                        <strong>Action:</strong> {hi.suggested_action}
                      </p>
                    </div>
                  ))}
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs pt-1">
                <div>
                  <p className="font-semibold text-amber-600 dark:text-amber-400 mb-1">
                    Portfolio Risks
                  </p>
                  <ul className="list-disc pl-4 space-y-0.5 text-slate-700 dark:text-slate-300">
                    {(liveResult.ai_analysis?.portfolio_risks || []).map((r, i) => (
                      <li key={i}>{r}</li>
                    ))}
                  </ul>
                </div>
                <div>
                  <p className="font-semibold text-[#16A34A] mb-1">Recommended Actions</p>
                  <ul className="list-disc pl-4 space-y-0.5 text-slate-700 dark:text-slate-300">
                    {(liveResult.ai_analysis?.recommended_actions || []).map((a, i) => (
                      <li key={i}>{a}</li>
                    ))}
                  </ul>
                </div>
              </div>

              <p className="text-[11px] text-slate-400 pt-1">{liveResult.disclaimer}</p>
            </div>
            )}
          </div>
        )}
      </div>

      {/* Company Ticker Selector Pills (Benchmark Reference) */}
      {filteredCompanies.length === 0 ? (
        <EmptyState
          title="No matching stocks"
          description={`No tracked stocks match "${search}".`}
        />
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
          {filteredCompanies.map((c) => {
            const active = c.ticker === selected?.ticker;
            const pos = c.dailyChangePercent >= 0;
            return (
              <button
                key={c.ticker}
                onClick={() => setSelectedTicker(c.ticker)}
                className={`enterprise-card p-3.5 text-left transition-all ${
                  active
                    ? 'ring-2 ring-[#2563EB] border-[#2563EB]'
                    : 'hover:border-slate-300 dark:hover:border-slate-600'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-[#2563EB]">{c.ticker}</span>
                  <span
                    className={`text-xs font-semibold tabular-nums ${
                      pos ? 'text-[#16A34A]' : 'text-[#DC4545]'
                    }`}
                  >
                    {formatPercent(c.dailyChangePercent)}
                  </span>
                </div>
                <p className="mt-1 text-sm font-semibold text-slate-900 dark:text-white truncate">
                  {c.name}
                </p>
                <p className="mt-0.5 text-base font-bold tabular-nums text-slate-900 dark:text-white">
                  {formatCurrency(c.stockPrice)}
                </p>
              </button>
            );
          })}
        </div>
      )}

      {selected && (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="enterprise-card p-4">
              <p className="text-xs text-slate-500 dark:text-slate-400">Benchmark Price</p>
              <p className="mt-1 text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
                {formatCurrency(selected.stockPrice)}
              </p>
              <p
                className={`mt-1 inline-flex items-center gap-1 text-xs font-semibold tabular-nums ${
                  isPositive ? 'text-[#16A34A]' : 'text-[#DC4545]'
                }`}
              >
                {isPositive ? <TrendingUp className="h-3.5 w-3.5" /> : <TrendingDown className="h-3.5 w-3.5" />}
                {isPositive ? '+' : ''}
                {(selected.dailyChange ?? 0).toFixed(2)} ({formatPercent(selected.dailyChangePercent ?? 0)})
              </p>
            </div>

            <div className="enterprise-card p-4">
              <p className="text-xs text-slate-500 dark:text-slate-400">Day High / Low</p>
              <div className="mt-2 space-y-1 text-sm tabular-nums">
                <p className="flex items-center justify-between text-slate-700 dark:text-slate-200">
                  <span className="inline-flex items-center gap-1 text-[#16A34A]">
                    <ArrowUp className="h-3.5 w-3.5" /> High
                  </span>
                  <span className="font-semibold">{formatCurrency(selected.dayHigh)}</span>
                </p>
                <p className="flex items-center justify-between text-slate-700 dark:text-slate-200">
                  <span className="inline-flex items-center gap-1 text-[#DC4545]">
                    <ArrowDown className="h-3.5 w-3.5" /> Low
                  </span>
                  <span className="font-semibold">{formatCurrency(selected.dayLow)}</span>
                </p>
              </div>
            </div>

            <div className="enterprise-card p-4">
              <p className="text-xs text-slate-500 dark:text-slate-400">52-Week Range</p>
              <div className="mt-2 space-y-1 text-sm tabular-nums">
                <p className="flex items-center justify-between text-slate-700 dark:text-slate-200">
                  <span>52W High</span>
                  <span className="font-semibold">{formatCurrency(selected.week52High)}</span>
                </p>
                <p className="flex items-center justify-between text-slate-700 dark:text-slate-200">
                  <span>52W Low</span>
                  <span className="font-semibold">{formatCurrency(selected.week52Low)}</span>
                </p>
              </div>
            </div>

            <div className="enterprise-card p-4">
              <p className="text-xs text-slate-500 dark:text-slate-400">Valuation & Growth</p>
              <div className="mt-2 space-y-1 text-sm tabular-nums">
                <p className="flex items-center justify-between text-slate-700 dark:text-slate-200">
                  <span>P/E Ratio</span>
                  <span className="font-semibold">{selected.peRatio}x</span>
                </p>
                <p className="flex items-center justify-between text-slate-700 dark:text-slate-200">
                  <span>YoY Rev Growth</span>
                  <span className="font-semibold text-[#16A34A]">+{selected.revenueGrowthYoY}%</span>
                </p>
              </div>
            </div>
          </div>

          <div className="enterprise-card p-5">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-5">
              <div>
                <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                  {selected.fullName} ({selected.ticker}) Historical Chart
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Select daily, weekly, monthly, or yearly intervals
                </p>
              </div>

              <div className="inline-flex rounded-lg border border-slate-200 dark:border-slate-700 p-1 bg-slate-50 dark:bg-[#0B1220]">
                {TIME_RANGES.map((tr) => (
                  <button
                    key={tr.key}
                    onClick={() => setRange(tr.key)}
                    className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                      range === tr.key
                        ? 'bg-[#2563EB] text-white'
                        : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    {tr.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="h-80">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={primarySeries}>
                  <defs>
                    <linearGradient id="stockArea" x1="0" y1="0" x2="0" y2="1">
                      <stop
                        offset="5%"
                        stopColor={isPositive ? '#16A34A' : '#DC4545'}
                        stopOpacity={0.35}
                      />
                      <stop
                        offset="95%"
                        stopColor={isPositive ? '#16A34A' : '#DC4545'}
                        stopOpacity={0}
                      />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#334155" opacity={0.25} />
                  <XAxis dataKey="label" stroke="#94A3B8" fontSize={12} />
                  <YAxis stroke="#94A3B8" fontSize={12} domain={['auto', 'auto']} />
                  <Tooltip content={<ChartTooltip valuePrefix="$" />} />
                  <Area
                    type="monotone"
                    dataKey="price"
                    name={`${selected.ticker} Price`}
                    stroke={isPositive ? '#16A34A' : '#DC4545'}
                    strokeWidth={2.5}
                    fill="url(#stockArea)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="enterprise-card p-5">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-5">
              <div>
                <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                  Peer Stock Comparison ({selected.ticker} vs. {compared?.ticker})
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Compare price trajectories over the {range} window
                </p>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-xs text-slate-500 dark:text-slate-400">Compare with:</span>
                <select
                  value={compareTicker}
                  onChange={(e) => setCompareTicker(e.target.value)}
                  className="enterprise-input w-auto py-1.5 text-xs font-semibold"
                >
                  {list
                    .filter((c) => c.ticker !== selected.ticker)
                    .map((c) => (
                      <option key={c.ticker} value={c.ticker}>
                        {c.name} ({c.ticker})
                      </option>
                    ))}
                </select>
              </div>
            </div>

            <div className="h-72">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={comparisonData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#334155" opacity={0.25} />
                  <XAxis dataKey="label" stroke="#94A3B8" fontSize={12} />
                  <YAxis stroke="#94A3B8" fontSize={12} domain={['auto', 'auto']} />
                  <Tooltip content={<ChartTooltip valuePrefix="$" />} />
                  <Legend wrapperStyle={{ fontSize: '12px' }} />
                  <Line
                    type="monotone"
                    dataKey={selected.ticker}
                    stroke="#2563EB"
                    strokeWidth={2.5}
                    dot={{ r: 3 }}
                  />
                  <Line
                    type="monotone"
                    dataKey={compared.ticker}
                    stroke="#F59E0B"
                    strokeWidth={2.5}
                    dot={{ r: 3 }}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
