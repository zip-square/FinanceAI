import { TrendingUp, TrendingDown } from 'lucide-react';

export default function KpiCard({
  title,
  value,
  subtitle,
  changePercent,
  icon: Icon,
  accentColor = 'text-[#2563EB] bg-[#2563EB]/10',
}) {
  const hasChange = typeof changePercent === 'number';
  const isPositive = hasChange && changePercent >= 0;

  return (
    <div className="enterprise-card p-5 flex flex-col justify-between gap-3">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
            {title}
          </p>
          <p className="mt-2 text-2xl font-bold tracking-tight text-slate-900 dark:text-white tabular-nums">
            {value}
          </p>
        </div>
        {Icon && (
          <div className={`h-10 w-10 rounded-lg flex items-center justify-center shrink-0 ${accentColor}`}>
            <Icon className="h-5 w-5" />
          </div>
        )}
      </div>

      <div className="flex items-center justify-between gap-2 text-xs">
        {hasChange ? (
          <span
            className={`inline-flex items-center gap-1 font-semibold tabular-nums ${
              isPositive ? 'text-[#16A34A]' : 'text-[#DC4545]'
            }`}
          >
            {isPositive ? (
              <TrendingUp className="h-3.5 w-3.5" />
            ) : (
              <TrendingDown className="h-3.5 w-3.5" />
            )}
            {isPositive ? '+' : ''}
            {changePercent.toFixed(2)}%
          </span>
        ) : (
          <span />
        )}
        {subtitle && (
          <span className="text-slate-500 dark:text-slate-400 truncate">{subtitle}</span>
        )}
      </div>
    </div>
  );
}
