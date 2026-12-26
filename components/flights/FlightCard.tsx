'use client';

import { computeFlight } from '@/lib/flights/status';
import { formatDuration, formatLocalTime } from '@/lib/flights/time';
import type { TrackedFlight } from '@/lib/flights/types';
import { StatusChip } from './StatusChip';

export function FlightCard({
  flight,
  onOpen,
}: {
  flight: TrackedFlight;
  onOpen: () => void;
}) {
  const computed = computeFlight(flight);
  const { lookup } = flight;
  const dep = formatLocalTime(computed.estimatedDepMs, lookup.origin.tz);
  const arr = formatLocalTime(computed.estimatedArrMs, lookup.destination.tz);
  const schedDep = formatLocalTime(computed.scheduledDepMs, lookup.origin.tz);
  const schedArr = formatLocalTime(computed.scheduledArrMs, lookup.destination.tz);
  const delayed = computed.delayMinutes >= 15;

  return (
    <button className="fl-card" onClick={onOpen}>
      <div className="fl-card-top">
        <div className="fl-airline">
          <div className="fl-logo" style={{ background: lookup.airline.palette[0] || '#0A84FF' }}>
            {lookup.airline.iata || lookup.airline.icao}
          </div>
          <div style={{ minWidth: 0 }}>
            <div style={{ fontWeight: 650, fontSize: 16 }}>{lookup.flightNumber}</div>
            <div className="fl-sub">{lookup.airline.name}</div>
          </div>
        </div>
        <StatusChip label={computed.statusLabel} tone={computed.tone} />
      </div>
      <div className="fl-route">
        <div>
          <div className="fl-code">{lookup.origin.iata}</div>
          <div className="fl-city">{lookup.origin.city}</div>
          <div className="fl-time">
            {delayed && <span className="fl-old">{schedDep}</span>}
            {dep}
          </div>
        </div>
        <div style={{ color: '#8E8E96', fontSize: 18 }}>✈</div>
        <div style={{ textAlign: 'right' }}>
          <div className="fl-code">{lookup.destination.iata}</div>
          <div className="fl-city">{lookup.destination.city}</div>
          <div className="fl-time">
            {delayed && <span className="fl-old">{schedArr}</span>}
            {arr}
          </div>
        </div>
      </div>
      {(computed.phase === 'in_air' || computed.phase === 'departed') && (
        <div className="fl-progress"><span style={{ width: `${Math.round(computed.progress * 100)}%` }} /></div>
      )}
      <div className="fl-meta">
        <span>第 {computed.terminal} 航廈 · 登機門 {computed.previousGate ? <><s>{computed.previousGate}</s> {computed.gate}</> : computed.gate}</span>
        <span>{formatDuration(computed.durationMinutes)} · {computed.distanceKm.toLocaleString()} km</span>
      </div>
    </button>
  );
}
