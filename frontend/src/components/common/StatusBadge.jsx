export default function StatusBadge({ status }) {
  const normalized = String(status || '').toLowerCase();
  let classes =
    'bg-slate-500/15 text-slate-600 dark:text-slate-300 border-slate-500/30';

  if (normalized === 'active' || normalized === 'positive') {
    classes = 'bg-[#16A34A]/15 text-[#16A34A] border-[#16A34A]/30';
  } else if (normalized === 'inactive' || normalized === 'negative') {
    classes = 'bg-[#DC4545]/15 text-[#DC4545] border-[#DC4545]/30';
  } else if (normalized === 'neutral') {
    classes = 'bg-amber-500/15 text-amber-600 dark:text-amber-400 border-amber-500/30';
  }

  return (
    <span
      className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium border ${classes}`}
    >
      {status}
    </span>
  );
}
