import { Loader2 } from 'lucide-react';

export default function LoadingState({ message = 'Loading intelligence data...' }) {
  return (
    <div className="enterprise-card flex flex-col items-center justify-center py-14 px-6 text-center">
      <Loader2 className="h-8 w-8 animate-spin text-[#2563EB] mb-3" />
      <p className="text-sm font-medium text-slate-600 dark:text-slate-300">{message}</p>
    </div>
  );
}
