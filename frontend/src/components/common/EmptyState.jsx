import { Inbox } from 'lucide-react';

export default function EmptyState({
  title = 'No matching records found',
  description = 'Try adjusting your search query or active filters.',
  action,
}) {
  return (
    <div className="enterprise-card flex flex-col items-center justify-center py-14 px-6 text-center">
      <div className="h-12 w-12 rounded-full bg-slate-100 dark:bg-[#111D32] flex items-center justify-center mb-3">
        <Inbox className="h-6 w-6 text-slate-400" />
      </div>
      <h3 className="text-base font-semibold text-slate-900 dark:text-white">{title}</h3>
      <p className="mt-1 text-sm text-slate-500 dark:text-slate-400 max-w-md">{description}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}
