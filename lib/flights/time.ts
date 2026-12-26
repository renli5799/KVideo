export function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

export function parseHm(value: string | null | undefined): { h: number; m: number } | null {
  if (!value) return null;
  const match = value.trim().match(/^(\d{1,2}):(\d{2})$/);
  if (!match) return null;
  return { h: Number(match[1]), m: Number(match[2]) };
}

function tzParts(date: Date, timeZone: string) {
  const dtf = new Intl.DateTimeFormat('en-US', {
    timeZone,
    hour12: false,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
  const map: Record<string, string> = {};
  for (const part of dtf.formatToParts(date)) {
    if (part.type !== 'literal') map[part.type] = part.value;
  }
  const hour = map.hour === '24' ? 0 : Number(map.hour);
  return {
    year: Number(map.year),
    month: Number(map.month),
    day: Number(map.day),
    hour,
    minute: Number(map.minute),
    second: Number(map.second),
  };
}

export function zonedLocalToUtcMs(
  date: string,
  time: string,
  timeZone: string
): number | null {
  const hm = parseHm(time);
  const dm = date.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!hm || !dm) return null;
  const year = Number(dm[1]);
  const month = Number(dm[2]);
  const day = Number(dm[3]);
  const utcGuess = Date.UTC(year, month - 1, day, hm.h, hm.m, 0);
  const parts = tzParts(new Date(utcGuess), timeZone);
  const asUTC = Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute, parts.second);
  const offset = asUTC - utcGuess;
  return utcGuess - offset;
}

export function formatLocalTime(ms: number | null, timeZone: string): string {
  if (ms == null) return '--:--';
  return new Intl.DateTimeFormat('zh-TW', {
    timeZone,
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(new Date(ms));
}

export function formatLocalDate(ms: number, timeZone: string): string {
  return new Intl.DateTimeFormat('zh-TW', {
    timeZone,
    month: 'numeric',
    day: 'numeric',
    weekday: 'short',
  }).format(new Date(ms));
}

export function todayInZone(timeZone: string, now = Date.now()): string {
  const parts = tzParts(new Date(now), timeZone);
  return `${parts.year}-${pad2(parts.month)}-${pad2(parts.day)}`;
}

export function addDays(date: string, days: number): string {
  const [y, m, d] = date.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return `${dt.getUTCFullYear()}-${pad2(dt.getUTCMonth() + 1)}-${pad2(dt.getUTCDate())}`;
}

export function weekdayLabel(date: string): string {
  const [y, m, d] = date.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d, 12));
  return new Intl.DateTimeFormat('zh-TW', { weekday: 'short', timeZone: 'UTC' }).format(dt);
}

export function formatDuration(minutes: number | null | undefined): string {
  if (minutes == null || !Number.isFinite(minutes)) return '--';
  const sign = minutes < 0 ? '-' : '';
  const abs = Math.abs(Math.round(minutes));
  const h = Math.floor(abs / 60);
  const m = abs % 60;
  if (h === 0) return `${sign}${m}分`;
  return `${sign}${h}小時${m.toString().padStart(2, '0')}分`;
}

export function formatCountdown(targetMs: number | null, now = Date.now()): string {
  if (targetMs == null) return '';
  const diff = targetMs - now;
  if (diff <= 0) return '現在';
  const mins = Math.round(diff / 60000);
  if (mins < 60) return `${mins} 分鐘後`;
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  if (h < 48) return `${h} 小時 ${m} 分後`;
  return `${Math.round(h / 24)} 天後`;
}

export function hashString(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function localHmFromUnix(tsSeconds: number, timeZone: string): string {
  return new Intl.DateTimeFormat('en-GB', {
    timeZone,
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(new Date(tsSeconds * 1000));
}

export function resolveArrivalMs(
  depDate: string,
  depLocal: string | null,
  arrLocal: string | null,
  originTz: string,
  destTz: string,
  durationMs: number
): number | null {
  const depMs = depLocal ? zonedLocalToUtcMs(depDate, depLocal, originTz) : null;
  if (!arrLocal) return depMs != null ? depMs + durationMs : null;

  const candidates = [-1, 0, 1, 2]
    .map((offset) => zonedLocalToUtcMs(addDays(depDate, offset), arrLocal, destTz))
    .filter((value): value is number => value != null);

  if (candidates.length === 0) return depMs != null ? depMs + durationMs : null;
  if (depMs == null) return candidates[1] ?? candidates[0];

  const target = depMs + durationMs;
  let best: number | null = null;
  let bestDiff = Number.POSITIVE_INFINITY;
  for (const candidate of candidates) {
    if (candidate < depMs - 30 * 60000) continue;
    const diff = Math.abs(candidate - target);
    if (diff < bestDiff) {
      best = candidate;
      bestDiff = diff;
    }
  }
  return best ?? depMs + durationMs;
}
