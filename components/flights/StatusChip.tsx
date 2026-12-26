import { statusColor } from '@/lib/flights/status';
import type { StatusTone } from '@/lib/flights/types';

export function StatusChip({ label, tone }: { label: string; tone: StatusTone }) {
  const color = statusColor(tone);
  return (
    <span
      className="fl-chip"
      style={{ color, background: `${color}26` }}
    >
      {label}
    </span>
  );
}
