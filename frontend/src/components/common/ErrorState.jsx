import { AlertTriangle, RotateCcw } from 'lucide-react';

export default function ErrorState({
  message = 'Unable to load data.',
  onRetry,
}) {
  return (
    <div className="enterprise-card border-[#DC4545]/40 flex flex-col items-center justify-center py-12 px-6 text-center">
      <div className="h-12 w-12 rounded-full bg-[#DC4545]/10 flex items-center justify-center mb-3">
        <AlertTriangle className="h-6 w-6 text-[#DC4545]" />
      </div>
      <h3 className="text-base font-semibold text-slate-900 dark:text-white">Something went wrong</h3>
      <p className="mt-1 text-sm text-slate-500 dark:text-slate-400 max-w-md">{message}</p>
      {onRetry && (
        <button onClick={onRetry} className="btn-secondary mt-4">
          <RotateCcw className="h-4 w-4" />
          Retry
        </button>
      )}
    </div>
  );
}
