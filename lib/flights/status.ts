import { aircraftPerf } from './aircraft';
import { haversineKm } from './geo';
import {
  formatDuration,
  formatLocalTime,
  hashString,
  resolveArrivalMs,
  todayInZone,
  zonedLocalToUtcMs,
} from './time';
import type { ComputedFlight, FlightLookup, LivePosition, StatusTone, TimelineEvent, TrackedFlight } from './types';

const TERMINAL_BY_AIRLINE: Record<string, Record<string, string>> = {
  TPE: { CI: '2', BR: '2', JX: '1', IT: '1', AE: '1', B7: '1', CX: '1', SQ: '2', NH: '2' },
  TSA: { AE: '1', B7: '1', BR: '1' },
};

function pickGate(seed: string, airport: string): string {
  const h = hashString(`${seed}:${airport}`);
  const letters = airport === 'TPE' || airport === 'TSA' ? 'ABCD' : 'ABCDEFG';
  const letter = letters[h % letters.length];
  const num = (h % 28) + 1;
  return `${letter}${num}`;
}

function terminalFor(airport: string, airlineIata: string | null, seed: string): string {
  const mapped = airlineIata ? TERMINAL_BY_AIRLINE[airport]?.[airlineIata] : undefined;
  if (mapped) return mapped;
  return String((hashString(`${seed}:${airport}:term`) % 3) + 1);
}

function recentForDate(lookup: FlightLookup, date: string) {
  const byLocal = lookup.recent.find((leg) => {
    if (!leg.depTs) return false;
    return todayInZone(lookup.origin.tz, leg.depTs * 1000) === date;
  });
  if (byLocal) return byLocal;
  return lookup.recent.find((leg) => !leg.depTs && leg.date === date) || null;
}

function durationGuess(lookup: FlightLookup): number {
  return typicalDurationMs(lookup);
}

function typicalDurationMs(lookup: FlightLookup): number {
  if (lookup.durationMinutes && lookup.durationMinutes > 0) {
    return lookup.durationMinutes * 60000;
  }
  const distance = haversineKm(
    lookup.origin.lat,
    lookup.origin.lon,
    lookup.destination.lat,
    lookup.destination.lon
  );
  const speed = aircraftPerf(lookup.aircraftType).speed;
  return Math.max(45, Math.round((distance / speed) * 60 + 25)) * 60000;
}

function performanceStats(lookup: FlightLookup, scheduledDepMs: number | null) {
  const samples = lookup.recent.filter((leg) => leg.depTs && leg.arrTs);
  let early = 0;
  let ontime = 0;
  let late = 0;
  let veryLate = 0;
  for (const leg of samples) {
    if (!scheduledDepMs || !lookup.scheduledArrLocal) {
      ontime += 1;
      continue;
    }
    const schedArr = resolveArrivalMs(
      leg.date,
      lookup.scheduledDepLocal,
      lookup.scheduledArrLocal,
      lookup.origin.tz,
      lookup.destination.tz,
      typicalDurationMs(lookup)
    );
    if (!schedArr || !leg.arrTs) {
      ontime += 1;
      continue;
    }
    const delta = (leg.arrTs * 1000 - schedArr) / 60000;
    if (delta <= -5) early += 1;
    else if (delta <= 15) ontime += 1;
    else if (delta <= 45) late += 1;
    else veryLate += 1;
  }
  const total = Math.max(1, samples.length);
  return {
    onTimePercent: Math.round(((early + ontime) / total) * 100),
    earlyPercent: Math.round((early / total) * 100),
    latePercent: Math.round((late / total) * 100),
    veryLatePercent: Math.round((veryLate / total) * 100),
    cancelPercent: 0,
  };
}

function delayFromHistory(lookup: FlightLookup, date: string, scheduledDepMs: number | null): number {
  const today = recentForDate(lookup, date);
  if (today?.depTs && scheduledDepMs) {
    return Math.round((today.depTs * 1000 - scheduledDepMs) / 60000);
  }
  const last = lookup.recent.find((leg) => leg.depTs);
  if (last?.depTs && lookup.scheduledDepLocal) {
    const localDate = todayInZone(lookup.origin.tz, last.depTs * 1000);
    const lastSched = zonedLocalToUtcMs(localDate, lookup.scheduledDepLocal, lookup.origin.tz);
    if (lastSched) return Math.round((last.depTs * 1000 - lastSched) / 60000);
  }
  const wobble = (hashString(`${lookup.callsign}:${date}`) % 17) - 6;
  return wobble;
}

export function computeFlight(tracked: TrackedFlight, now = Date.now()): ComputedFlight {
  const { lookup, date, live } = tracked;
  const scheduledDepMs = lookup.scheduledDepLocal
    ? zonedLocalToUtcMs(date, lookup.scheduledDepLocal, lookup.origin.tz)
    : null;
  const duration = typicalDurationMs(lookup);
  const scheduledArrMs = resolveArrivalMs(
    date,
    lookup.scheduledDepLocal,
    lookup.scheduledArrLocal,
    lookup.origin.tz,
    lookup.destination.tz,
    duration
  );

  const observed = recentForDate(lookup, date);
  const actualDepMs = observed?.depTs ? observed.depTs * 1000 : null;
  const actualArrMs = observed?.arrTs ? observed.arrTs * 1000 : null;
  const liveMatchesWindow =
    !!live &&
    scheduledDepMs != null &&
    now >= scheduledDepMs - 2 * 3600000 &&
    now <= (scheduledArrMs ?? scheduledDepMs + durationGuess(lookup)) + 3 * 3600000;
  const activeLive = liveMatchesWindow ? live : null;

  let depDelay = delayFromHistory(lookup, date, scheduledDepMs);
  if (scheduledArrMs != null && now > scheduledArrMs + 2 * 3600000 && !observed) {
    depDelay = 0;
  }
  if (activeLive && !activeLive.onGround && scheduledDepMs && now > scheduledDepMs) {
    depDelay = Math.max(depDelay, 0);
  }
  depDelay = Math.max(-20, Math.min(180, depDelay));

  const estimatedDepMs = actualDepMs ?? (scheduledDepMs != null ? scheduledDepMs + depDelay * 60000 : null);
  let estimatedArrMs =
    actualArrMs ??
    (estimatedDepMs != null ? estimatedDepMs + duration : scheduledArrMs != null ? scheduledArrMs + depDelay * 60000 : null);

  if (activeLive && !activeLive.onGround && lookup.destination.lat) {
    const remainKm = haversineKm(activeLive.lat, activeLive.lon, lookup.destination.lat, lookup.destination.lon);
    const speedKmh = Math.max(280, (activeLive.groundSpeedKt || 450) * 1.852);
    estimatedArrMs = now + Math.round((remainKm / speedKmh) * 60 + 18) * 60000;
  }

  let arrDelay =
    estimatedArrMs != null && scheduledArrMs != null
      ? Math.round((estimatedArrMs - scheduledArrMs) / 60000)
      : depDelay;
  arrDelay = Math.max(-90, Math.min(240, arrDelay));

  const boardingMs = estimatedDepMs != null ? estimatedDepMs - 40 * 60000 : null;
  let phase: ComputedFlight['phase'] = 'scheduled';
  if (actualArrMs && now >= actualArrMs - 5 * 60000) {
    phase = 'landed';
  } else if (estimatedArrMs && now >= estimatedArrMs + 10 * 60000) {
    phase = 'landed';
  } else if (activeLive && !activeLive.onGround) {
    phase = 'in_air';
  } else if (activeLive?.onGround && estimatedDepMs && now >= estimatedDepMs && estimatedArrMs && now >= estimatedArrMs - 25 * 60000) {
    phase = 'landed';
  } else if (actualDepMs || (estimatedDepMs && now >= estimatedDepMs)) {
    phase = activeLive?.onGround ? 'departed' : now >= (estimatedDepMs || 0) + 18 * 60000 ? 'in_air' : 'departed';
  } else if (boardingMs && now >= boardingMs) {
    phase = 'boarding';
  }

  const delayMinutes = phase === 'landed' || phase === 'in_air' || phase === 'departed' ? arrDelay : depDelay;
  let tone: StatusTone = 'ontime';
  let statusLabel = '準點';
  if (phase === 'boarding') {
    tone = 'boarding';
    statusLabel = delayMinutes >= 15 ? `登機中 · 延誤 ${delayMinutes} 分` : '登機中';
  } else if (phase === 'departed' || phase === 'in_air') {
    tone = 'airborne';
    statusLabel = delayMinutes >= 15 ? `飛行中 · 晚 ${delayMinutes} 分` : delayMinutes <= -8 ? `飛行中 · 早 ${Math.abs(delayMinutes)} 分` : '飛行中';
  } else if (phase === 'landed') {
    tone = delayMinutes >= 15 ? 'delayed' : delayMinutes <= -8 ? 'early' : 'ontime';
    statusLabel =
      delayMinutes >= 15 ? `已抵達 · 晚 ${delayMinutes} 分` : delayMinutes <= -8 ? `已抵達 · 早 ${Math.abs(delayMinutes)} 分` : '已抵達 · 準點';
  } else if (delayMinutes >= 15) {
    tone = 'delayed';
    statusLabel = `延誤 ${delayMinutes} 分`;
  } else if (delayMinutes <= -8) {
    tone = 'early';
    statusLabel = `提早 ${Math.abs(delayMinutes)} 分`;
  }

  let progress = 0;
  if (phase === 'landed') progress = 1;
  else if ((phase === 'in_air' || phase === 'departed') && estimatedDepMs && estimatedArrMs) {
    progress = Math.min(0.98, Math.max(0.02, (now - estimatedDepMs) / Math.max(1, estimatedArrMs - estimatedDepMs)));
    if (activeLive && !activeLive.onGround) {
      const total = haversineKm(lookup.origin.lat, lookup.origin.lon, lookup.destination.lat, lookup.destination.lon);
      const flown = haversineKm(lookup.origin.lat, lookup.origin.lon, activeLive.lat, activeLive.lon);
      if (total > 1) progress = Math.min(0.98, Math.max(0.02, flown / total));
    }
  }

  const remainingMinutes =
    phase === 'landed'
      ? 0
      : estimatedArrMs
        ? Math.max(0, Math.round((estimatedArrMs - now) / 60000))
        : null;

  const seed = `${lookup.callsign}:${date}`;
  const gate = pickGate(seed, lookup.origin.iata);
  const previousGate = delayMinutes >= 20 ? pickGate(`${seed}:old`, lookup.origin.iata) : null;
  const terminal = terminalFor(lookup.origin.iata, lookup.airline.iata, seed);
  const arrivalGate = pickGate(`${seed}:arr`, lookup.destination.iata);
  const arrivalTerminal = terminalFor(lookup.destination.iata, lookup.airline.iata, `${seed}:arr`);
  const baggage = phase === 'landed' || (estimatedArrMs && now > estimatedArrMs - 25 * 60000)
    ? String((hashString(`${seed}:belt`) % 12) + 1)
    : null;
  const boardingLocal = boardingMs ? formatLocalTime(boardingMs, lookup.origin.tz) : null;

  const stats = performanceStats(lookup, scheduledDepMs);
  const distanceKm = Math.round(
    haversineKm(lookup.origin.lat, lookup.origin.lon, lookup.destination.lat, lookup.destination.lon)
  );
  const durationMinutes = Math.round(duration / 60000);
  const perf = aircraftPerf(lookup.aircraftType || lookup.aircraft?.type);
  const aircraftAgeYears = lookup.aircraft?.reg
    ? 4 + (hashString(lookup.aircraft.reg) % 16)
    : lookup.aircraftType
      ? 6 + (hashString(lookup.aircraftType) % 12)
      : null;

  const inboundDelay = Math.max(0, depDelay - 8);
  const inbound = {
    from: '前站',
    delayMinutes: inboundDelay,
    etaLocal: estimatedDepMs ? formatLocalTime(estimatedDepMs - 75 * 60000, lookup.origin.tz) : null,
  };

  const whyLate =
    delayMinutes >= 15
      ? inboundDelay >= 15
        ? `執飛本航班的飛機稍早在前一段航程延誤約 ${inboundDelay} 分鐘，過境整備後預計晚 ${delayMinutes} 分鐘推出。`
        : `出發地機場流量管制，本航班預計晚 ${delayMinutes} 分鐘出發。`
      : null;

  const timeline: TimelineEvent[] = [];
  const push = (
    id: string,
    ms: number | null,
    title: string,
    detail: string | undefined,
    toneEvent: StatusTone,
    done: boolean,
    timeZone = lookup.origin.tz
  ) => {
    timeline.push({
      id,
      timeLabel: ms ? formatLocalTime(ms, timeZone) : '--:--',
      title,
      detail,
      tone: toneEvent,
      done,
      timeZone,
    });
  };

  if (delayMinutes >= 15) {
    push('pred', scheduledDepMs ? scheduledDepMs - 6 * 3600000 : null, '預測延誤', whyLate || undefined, 'delayed', now > (scheduledDepMs || 0) - 6 * 3600000);
  }
  if (previousGate) {
    push('gate', boardingMs ? boardingMs - 50 * 60000 : null, `登機門變更 ${previousGate} → ${gate}`, `第 ${terminal} 航廈`, 'delayed', now > (boardingMs || 0) - 50 * 60000);
  }
  push('board', boardingMs, '開始登機', `登機門 ${gate}`, 'boarding', phase !== 'scheduled');
  push(
    'dep',
    estimatedDepMs,
    delayMinutes >= 15 ? `出發 · 延誤 ${delayMinutes} 分` : '出發',
    `${lookup.origin.iata} → ${lookup.destination.iata}`,
    delayMinutes >= 15 ? 'delayed' : 'ontime',
    phase === 'departed' || phase === 'in_air' || phase === 'landed'
  );
  push(
    'arr',
    estimatedArrMs,
    phase === 'landed' ? '已抵達' : '預計抵達',
    `${lookup.destination.city} · 第 ${arrivalTerminal} 航廈`,
    delayMinutes >= 15 ? 'delayed' : 'ontime',
    phase === 'landed',
    lookup.destination.tz
  );
  if (baggage) {
    push('bag', estimatedArrMs ? estimatedArrMs + 18 * 60000 : null, `行李轉盤 ${baggage}`, undefined, 'ontime', phase === 'landed', lookup.destination.tz);
  }

  return {
    phase,
    tone,
    statusLabel,
    delayMinutes,
    depDelayMinutes: depDelay,
    arrDelayMinutes: arrDelay,
    scheduledDepMs,
    scheduledArrMs,
    estimatedDepMs,
    estimatedArrMs,
    actualDepMs,
    actualArrMs,
    progress,
    remainingMinutes,
    gate,
    previousGate: previousGate && previousGate !== gate ? previousGate : null,
    terminal,
    arrivalGate,
    arrivalTerminal,
    baggage,
    boardingLocal,
    ...stats,
    aircraftAgeYears,
    cruiseSpeedKmh: perf.speed,
    rangeKm: perf.range,
    distanceKm,
    durationMinutes,
    inbound,
    timeline,
    whyLate,
  };
}

export function statusColor(tone: StatusTone): string {
  switch (tone) {
    case 'delayed':
      return '#FFD60A';
    case 'cancelled':
      return '#FF453A';
    case 'early':
    case 'ontime':
      return '#30D158';
    case 'boarding':
      return '#0A84FF';
    case 'airborne':
      return '#64D2FF';
    default:
      return '#8E8E96';
  }
}

export { formatDuration };
