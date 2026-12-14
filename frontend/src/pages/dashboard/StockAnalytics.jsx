import { useState, useCallback, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Search, TrendingUp, TrendingDown, ArrowUp, ArrowDown } from 'lucide-react';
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
import { useAsync } from '../../hooks/useAsync';
import LoadingState from '../../components/common/LoadingState';
import ErrorState from '../../components/common/ErrorState';
import EmptyState from '../../components/common/EmptyState';
import ChartTooltip from '../../components/charts/ChartTooltip';
import { formatCurrency, formatPercent } from '../../utils/formatters';

const TIME_RANGES = [
  { key: '1D', label: 'Daily (1D)' },
  { key: '1W', label: 'Weekly (1W)' },
  { key: '1M', label: 'Monthly (1M)' },
  { key: '1Y', label: 'Yearly (1Y)' },
];

export default function StockAnalytics() {
  const [searchParams] = useSearchParams();
  const initialTicker = searchParams.get('ticker') || 'NVDA';

  const fetchQuotes = useCallback(() => stockService.getStockQuotes(), []);
  const { data: companies, loading, error, execute } = useAsync(fetchQuotes, true);

  const [search, setSearch] = useState('');
  const [selectedTicker, setSelectedTicker] = useState(initialTicker);
  const [compareTicker, setCompareTicker] = useState('MSFT');
  const [range, setRange] = useState('1M');

  useEffect(() => {
    const paramTicker = searchParams.get('ticker');
    if (paramTicker) setSelectedTicker(paramTicker);
  }, [searchParams]);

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

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
            Stock Analytics
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Intraday highs/lows, historical timeframes, and head-to-head equity comparisons.
          </p>
        </div>

        <div className="relative w-full md:w-72">
          <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter ticker or company..."
            className="enterprise-input pl-9"
          />
        </div>
      </div>

      {/* Company Ticker Selector Pills */}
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
          {/* Selected Stock Metrics */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="enterprise-card p-4">
              <p className="text-xs text-slate-500 dark:text-slate-400">Current Price</p>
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
                {selected.dailyChange.toFixed(2)} ({formatPercent(selected.dailyChangePercent)})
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

          {/* Historical Chart + Timeframe Filters */}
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

          {/* Stock Comparison Chart */}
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
