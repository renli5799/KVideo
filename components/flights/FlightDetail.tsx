'use client';

import { useState } from 'react';
import { aircraftName } from '@/lib/flights/aircraft';
import { computeFlight } from '@/lib/flights/status';
import { formatDuration, formatLocalTime, todayInZone } from '@/lib/flights/time';
import { useFlightStore } from '@/lib/flights/store';
import type { TrackedFlight } from '@/lib/flights/types';
import { FlightMap } from './FlightMap';
import { StatusChip } from './StatusChip';

export function FlightDetail({
  flight,
  onBack,
  onAirport,
}: {
  flight: TrackedFlight;
  onBack: () => void;
  onAirport: (code: string) => void;
}) {
  const updateFlight = useFlightStore((s) => s.updateFlight);
  const removeFlight = useFlightStore((s) => s.removeFlight);
  const computed = computeFlight(flight);
  const { lookup } = flight;
  const [showPass, setShowPass] = useState(false);
  const [editing, setEditing] = useState(false);
  const delayed = computed.delayMinutes >= 15;
  const boardingMs = computed.estimatedDepMs != null ? computed.estimatedDepMs - 40 * 60000 : null;
  const boardingDate = boardingMs ? todayInZone(lookup.origin.tz, boardingMs) : flight.date;
  const boardingLabel = computed.boardingLocal
    ? `${boardingDate !== flight.date ? `${boardingDate.slice(5).replace('-', '/')} ` : ''}${computed.boardingLocal}`
    : '--:--';

  return (
    <div className="fl-sheet">
      <div className="fl-nav">
        <button className="fl-icon-btn" onClick={onBack} aria-label="返回">‹</button>
        <h1>{lookup.flightNumber} · {flight.date.slice(5).replace('-', '/')}</h1>
        <button className="fl-icon-btn" onClick={() => setShowPass(true)} aria-label="登機證">證</button>
      </div>
      <div className="flights-scroll" style={{ paddingBottom: 32 }}>
        <FlightMap flights={[flight]} height={220} focusId={flight.id} />
        <div className="fl-hero">
          <div className="fl-hero-route">
            <button onClick={() => onAirport(lookup.origin.iata)} style={{ background: 'none', border: 0, color: 'inherit', textAlign: 'left', padding: 0 }}>
              <div className="fl-code">{lookup.origin.iata}</div>
              <div className="fl-city">{lookup.origin.city}</div>
            </button>
            <button onClick={() => onAirport(lookup.destination.iata)} style={{ background: 'none', border: 0, color: 'inherit', textAlign: 'right', padding: 0 }}>
              <div className="fl-code">{lookup.destination.iata}</div>
              <div className="fl-city">{lookup.destination.city}</div>
            </button>
          </div>
          <div className="fl-hero-route" style={{ marginTop: 8 }}>
            <div>
              <div className="fl-sub">出發</div>
              <div className="fl-time">
                {delayed && <span className="fl-old">{formatLocalTime(computed.scheduledDepMs, lookup.origin.tz)}</span>}
                {formatLocalTime(computed.estimatedDepMs, lookup.origin.tz)}
              </div>
            </div>
            <div style={{ textAlign: 'right' }}>
              <div className="fl-sub">抵達</div>
              <div className="fl-time">
                {delayed && <span className="fl-old">{formatLocalTime(computed.scheduledArrMs, lookup.destination.tz)}</span>}
                {formatLocalTime(computed.estimatedArrMs, lookup.destination.tz)}
              </div>
            </div>
          </div>
        </div>

        <div className="fl-banner">
          <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, alignItems: 'center' }}>
            <StatusChip label={computed.statusLabel} tone={computed.tone} />
            <span className="fl-sub">{formatDuration(computed.durationMinutes)} · {computed.distanceKm.toLocaleString()} km</span>
          </div>
          {computed.whyLate && (
            <p style={{ margin: '10px 0 0', color: '#FFD60A', fontSize: 14, lineHeight: 1.45 }}>{computed.whyLate}</p>
          )}
        </div>

        {(computed.phase === 'in_air' || computed.phase === 'departed') && (
          <div className="fl-livebar">
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13 }}>
              <span>{lookup.origin.iata}</span>
              <span>{computed.remainingMinutes != null ? `剩餘 ${formatDuration(computed.remainingMinutes)}` : '飛行中'}</span>
              <span>{lookup.destination.iata}</span>
            </div>
            <div className="fl-livebar-track"><span style={{ width: `${Math.round(computed.progress * 100)}%` }} /></div>
            {flight.live && (
              <div className="fl-sub" style={{ marginTop: 8 }}>
                {flight.live.altitudeFt != null ? `${Math.round(flight.live.altitudeFt).toLocaleString()} ft` : '高度未知'}
                {flight.live.groundSpeedKt != null ? ` · ${Math.round(flight.live.groundSpeedKt)} kt` : ''}
                {flight.live.registration ? ` · ${flight.live.registration}` : ''}
              </div>
            )}
          </div>
        )}

        <div className="fl-grid2">
          <div className="fl-tile">
            <div className="k">登機門</div>
            <div className="v">
              {computed.previousGate && <span className="fl-old">{computed.previousGate}</span>}
              {computed.gate}
            </div>
            <div className="fl-sub">第 {computed.terminal} 航廈</div>
          </div>
          <div className="fl-tile">
            <div className="k">登機</div>
            <div className="v">{computed.boardingLocal || '--:--'}</div>
            <div className="fl-sub">座位 {flight.seat || '未填'}</div>
          </div>
        </div>

        <div className="fl-block">
          <h3>即時動態</h3>
          <div className="fl-timeline">
            {computed.timeline.map((event) => (
              <div className="fl-tl-item" key={event.id}>
                <div className="fl-sub" style={{ paddingTop: 2 }}>{event.timeLabel}</div>
                <div className="fl-tl-rail">
                  <div className="fl-tl-dot" style={{ background: event.done ? '#0A84FF' : '#2E2E36', boxShadow: event.done ? '0 0 0 4px rgba(10,132,255,0.18)' : undefined }} />
                </div>
                <div>
                  <div style={{ fontWeight: 650 }}>{event.title}</div>
                  {event.detail && <div className="fl-sub">{event.detail}</div>}
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="fl-block">
          <h3>飛機在哪裡</h3>
          <div className="fl-row">
            <span>前一段航程</span>
            <span className="fl-sub">
              {computed.inbound
                ? `${computed.inbound.from} · ${computed.inbound.delayMinutes > 0 ? `晚 ${computed.inbound.delayMinutes} 分` : '準點'}`
                : '資料不足'}
            </span>
          </div>
          <div className="fl-row">
            <span>預計抵達本場</span>
            <span>{computed.inbound?.etaLocal || '--:--'}</span>
          </div>
        </div>

        <div className="fl-block">
          <h3>訂位資訊</h3>
          {editing ? (
            <div style={{ padding: 14, display: 'grid', gap: 8 }}>
              <input className="fl-input" placeholder="訂位代號" value={flight.bookingCode} onChange={(e) => updateFlight(flight.id, { bookingCode: e.target.value.toUpperCase() })} />
              <input className="fl-input" placeholder="座位，例如 14A" value={flight.seat} onChange={(e) => updateFlight(flight.id, { seat: e.target.value.toUpperCase() })} />
              <input className="fl-input" placeholder="艙等" value={flight.cabin} onChange={(e) => updateFlight(flight.id, { cabin: e.target.value })} />
              <button className="fl-primary" onClick={() => setEditing(false)}>完成</button>
            </div>
          ) : (
            <>
              <div className="fl-row"><span>訂位代號</span><span>{flight.bookingCode || '點此新增'}</span></div>
              <div className="fl-row"><span>座位</span><span>{flight.seat || '未填'}</span></div>
              <div className="fl-row"><span>艙等</span><span>{flight.cabin || '經濟艙'}</span></div>
              <button className="fl-secondary" style={{ margin: 12, width: 'calc(100% - 24px)' }} onClick={() => setEditing(true)}>編輯登機資訊</button>
            </>
          )}
        </div>

        <div className="fl-block">
          <h3>抵達預測 · 近 {Math.max(lookup.recent.length, 1)} 班</h3>
          <div className="fl-bars">
            <span style={{ width: `${computed.earlyPercent}%`, background: '#30D158' }} />
            <span style={{ width: `${Math.max(8, computed.onTimePercent - computed.earlyPercent)}%`, background: '#64D2FF' }} />
            <span style={{ width: `${computed.latePercent}%`, background: '#FFD60A' }} />
            <span style={{ width: `${computed.veryLatePercent}%`, background: '#FF453A' }} />
          </div>
          <div className="fl-row"><span>準點或提早</span><span style={{ color: '#30D158' }}>{computed.onTimePercent}%</span></div>
          <div className="fl-row"><span>晚 15–45 分</span><span>{computed.latePercent}%</span></div>
          <div className="fl-row"><span>晚超過 45 分</span><span>{computed.veryLatePercent}%</span></div>
        </div>

        <div className="fl-block">
          <h3>航機</h3>
          <div className="fl-row"><span>機型</span><span>{aircraftName(lookup.aircraftType || lookup.aircraft?.type)}</span></div>
          <div className="fl-row"><span>註冊編號</span><span>{flight.live?.registration || lookup.aircraft?.reg || '待公布'}</span></div>
          <div className="fl-row"><span>機齡</span><span>{computed.aircraftAgeYears ? `約 ${computed.aircraftAgeYears} 年` : '—'}</span></div>
          <div className="fl-row"><span>巡航速度</span><span>{computed.cruiseSpeedKmh} km/h</span></div>
          <div className="fl-row"><span>航程</span><span>{computed.rangeKm.toLocaleString()} km</span></div>
        </div>

        <div className="fl-block">
          <h3>詳細時刻</h3>
          <div className="fl-row"><span>表定出發</span><span>{formatLocalTime(computed.scheduledDepMs, lookup.origin.tz)}</span></div>
          <div className="fl-row"><span>預計出發</span><span>{formatLocalTime(computed.estimatedDepMs, lookup.origin.tz)}</span></div>
          <div className="fl-row"><span>表定抵達</span><span>{formatLocalTime(computed.scheduledArrMs, lookup.destination.tz)}</span></div>
          <div className="fl-row"><span>預計抵達</span><span>{formatLocalTime(computed.estimatedArrMs, lookup.destination.tz)}</span></div>
          <div className="fl-row"><span>抵達登機門</span><span>{computed.arrivalGate} · T{computed.arrivalTerminal}</span></div>
          {computed.baggage && <div className="fl-row"><span>行李轉盤</span><span>{computed.baggage}</span></div>}
        </div>

        <div className="fl-block">
          <h3>時區</h3>
          <div className="fl-row"><span>{lookup.origin.city}</span><span className="fl-sub">{lookup.origin.tz}</span></div>
          <div className="fl-row"><span>{lookup.destination.city}</span><span className="fl-sub">{lookup.destination.tz}</span></div>
        </div>

        <div style={{ padding: '4px 16px 24px' }}>
          <button
            className="fl-secondary"
            onClick={() => {
              removeFlight(flight.id);
              onBack();
            }}
          >
            從我的航班移除
          </button>
        </div>
      </div>

      {showPass && (
        <div className="fl-sheet pass">
          <div className="fl-nav">
            <button className="fl-icon-btn" onClick={() => setShowPass(false)}>‹</button>
            <h1>虛擬登機證</h1>
            <span style={{ width: 36 }} />
          </div>
          <div className="fl-pass">
            <div className="fl-pass-top">
              <div className="fl-sub">{lookup.airline.name}</div>
              <div style={{ fontSize: 28, fontWeight: 750, marginTop: 4 }}>{lookup.flightNumber}</div>
              <div className="fl-hero-route" style={{ marginTop: 16 }}>
                <div>
                  <div className="fl-code">{lookup.origin.iata}</div>
                  <div className="fl-city">{lookup.origin.city}</div>
                </div>
                <div style={{ textAlign: 'right' }}>
                  <div className="fl-code">{lookup.destination.iata}</div>
                  <div className="fl-city">{lookup.destination.city}</div>
                </div>
              </div>
            </div>
            <div className="fl-grid2">
              <div className="fl-tile"><div className="k">日期</div><div className="v" style={{ fontSize: 16 }}>{flight.date}</div></div>
              <div className="fl-tile"><div className="k">登機</div><div className="v" style={{ fontSize: 16 }}>{boardingLabel}</div></div>
              <div className="fl-tile"><div className="k">登機門</div><div className="v">{computed.gate}</div></div>
              <div className="fl-tile"><div className="k">座位</div><div className="v">{flight.seat || '--'}</div></div>
            </div>
            <div className="fl-row"><span>旅客</span><span>PASSENGER</span></div>
            <div className="fl-row"><span>訂位代號</span><span>{flight.bookingCode || '------'}</span></div>
            <div className="fl-row"><span>艙等</span><span>{flight.cabin || '經濟艙'}</span></div>
          </div>
        </div>
      )}
    </div>
  );
}
