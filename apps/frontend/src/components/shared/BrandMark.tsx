import { Link } from 'react-router-dom';

interface BrandMarkProps {
  compact?: boolean;
  onClick?: () => void;
}

export function BrandMark({ compact = false, onClick }: BrandMarkProps) {
  return (
    <Link
      to="/"
      onClick={onClick}
      className={`inline-flex items-center gap-2.5 font-bold tracking-tight text-slate-900 rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${
        compact ? 'text-base' : 'text-lg'
      }`}
    >
      <span
        className={`inline-flex items-center justify-center rounded-lg bg-indigo-600 text-xs font-bold text-white ${
          compact ? 'h-7 w-7' : 'h-8 w-8'
        }`}
      >
        JS
      </span>
      <span>JOB SEEKER</span>
    </Link>
  );
}
