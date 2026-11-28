import type { ReactNode } from 'react';
import { Card } from '../ui/Card';

interface StatCardProps {
  label: string;
  value: string | number;
  helperText?: string;
  badge?: ReactNode;
}

export function StatCard({ label, value, helperText, badge }: StatCardProps) {
  return (
    <Card className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs font-medium uppercase tracking-wider text-slate-500">
          {label}
        </p>
        {badge}
      </div>
      <p className="text-2xl font-bold tracking-tight text-slate-900 tabular-nums">
        {value}
      </p>
      {helperText && <p className="text-xs text-slate-600">{helperText}</p>}
    </Card>
  );
}
