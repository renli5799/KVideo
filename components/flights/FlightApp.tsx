'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { fetchAirport, fetchLive, flightId, lookupFlight, searchFlights } from '@/lib/flights/api';
import { localizeSearchDetail, prettyFlightLabel } from '@/lib/flights/callsign';
import { computeFlight } from '@/lib/flights/status';
import { useFlightStore } from '@/lib/flights/store';
import { addDays, todayInZone, weekdayLabel } from '@/lib/flights/time';
import { haversineKm } from '@/lib/flights/geo';
import type { AirportBoard, SearchHit, TrackedFlight } from '@/lib/flights/types';
import { House, Plane, Search, Settings, Stamp, Users } from 'lucide-react';
import { FlightCard } from './FlightCard';
import { FlightDetail } from './FlightDetail';
import { FlightMap } from './FlightMap';

type Tab = 'flights' | 'friends' | 'search' | 'passport';


export function FlightApp() {
  const flights = useFlightStore((s) => s.flights);
  const friends = useFlightStore((s) => s.friends);
  const recents = useFlightStore((s) => s.recents);
  const addFlight = useFlightStore((s) => s.addFlight);
  const addRecent = useFlightStore((s) => s.addRecent);
  const setLive = useFlightStore((s) => s.setLive);
  const setFriends = useFlightStore((s) => s.setFriends);
  const updateFlight = useFlightStore((s) => s.updateFlight);
  const markSeeded = useFlightStore((s) => s.markSeeded);
  const seeded = useFlightStore((s) => s.seeded);
  const clearAll = useFlightStore((s) => s.clearAll);

  const [tab, setTab] = useState<Tab>('flights');
  const [detailId, setDetailId] = useState<string | null>(null);
  const [airportCode, setAirportCode] = useState<string | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [hits, setHits] = useState<SearchHit[]>([]);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState('');
  const [pending, setPending] = useState<SearchHit | null>(null);
  const [date, setDate] = useState(todayInZone('Asia/Taipei'));
  const [adding, setAdding] = useState(false);
  const [airport, setAirport] = useState<AirportBoard | null>(null);
  const [boardTab, setBoardTab] = useState<'dep' | 'arr'>('dep');
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    const finish = () => setHydrated(true);
    const unsub = useFlightStore.persist.onFinishHydration(finish);
    if (useFlightStore.persist.hasHydrated()) finish();
    return unsub;
  }, []);

  const upcoming = useMemo(() => {
    const today = todayInZone('Asia/Taipei');
    return [...flights]
      .filter((f) => computeFlight(f).phase !== 'landed' && f.date >= addDays(today, -1))
      .sort((a, b) => a.date.localeCompare(b.date) || (a.lookup.scheduledDepLocal || '').localeCompare(b.lookup.scheduledDepLocal || ''));
  }, [flights]);

  const past = useMemo(() => {
    const today = todayInZone('Asia/Taipei');
    return [...flights]
      .filter((f) => computeFlight(f).phase === 'landed' || f.date < addDays(today, -1))
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [flights]);

  const detail = flights.find((f) => f.id === detailId) || friends.flatMap((f) => f.flights).find((f) => f.id === detailId) || null;

  useEffect(() => {
    if (!hydrated) return;
    let cancelled = false;
    const refresh = async () => {
      for (const flight of flights) {
        try {
          if (!flight.lookup.scheduledDepLocal || !flight.lookup.scheduledArrLocal) {
            const lookup = await lookupFlight(flight.callsign);
            if (!cancelled) updateFlight(flight.id, { lookup, flightNumber: lookup.flightNumber });
          }
          const live = await fetchLive(flight.callsign);
          if (!cancelled) setLive(flight.id, live);
        } catch {
          /* keep last known */
        }
      }
    };
    refresh();
    const timer = setInterval(refresh, 30000);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [hydrated, flights.map((f) => f.id).join(','), setLive, updateFlight]);

  useEffect(() => {
    if (!query.trim()) {
      setHits([]);
      return;
    }
    const handle = setTimeout(async () => {
      setSearching(true);
      setSearchError('');
      try {
        const results = await searchFlights(query);
        setHits(results);
        addRecent(query.trim());
      } catch (err) {
        setSearchError(err instanceof Error ? err.message : '搜尋失敗');
      } finally {
        setSearching(false);
      }
    }, 280);
    return () => clearTimeout(handle);
  }, [query, addRecent]);

  useEffect(() => {
    if (!airportCode) {
      setAirport(null);
      return;
    }
    fetchAirport(airportCode).then(setAirport).catch(() => setAirport(null));
  }, [airportCode]);

  const addFromLookup = async (callsign: string, flightDate: string) => {
    setAdding(true);
    try {
      const lookup = await lookupFlight(callsign);
      const tracked: TrackedFlight = {
        id: flightId(lookup.callsign, flightDate),
        callsign: lookup.callsign,
        flightNumber: lookup.flightNumber,
        date: flightDate,
        lookup,
        bookingCode: '',
        seat: '',
        cabin: '經濟艙',
        addedAt: Date.now(),
      };
      addFlight(tracked);
      setPending(null);
      setQuery('');
      setTab('flights');
      setDetailId(tracked.id);
    } catch (err) {
      setSearchError(err instanceof Error ? err.message : '無法加入航班');
    } finally {
      setAdding(false);
    }
  };

  const loadDemo = async () => {
    const today = todayInZone('Asia/Taipei');
    const samples = [
      { id: 'CAL8', date: today },
      { id: 'EVA16', date: addDays(today, 1) },
      { id: 'CAL8', date: addDays(today, -12) },
      { id: 'EVA129', date: addDays(today, -20) },
    ];
    for (const sample of samples) {
      try {
        const lookup = await lookupFlight(sample.id);
        addFlight({
          id: flightId(lookup.callsign, sample.date),
          callsign: lookup.callsign,
          flightNumber: lookup.flightNumber,
          date: sample.date,
          lookup,
          bookingCode: sample.id === 'CAL8' && sample.date === today ? 'K8VIDE' : '',
          seat: sample.id === 'CAL8' && sample.date === today ? '14A' : '',
          cabin: '經濟艙',
          addedAt: Date.now(),
        });
      } catch {
        /* skip missing sample */
      }
    }

    const friendSeeds = [
      { id: 'mom', name: '媽媽', callsign: 'EVA12', date: today },
      { id: 'kai', name: '阿凱', callsign: 'SJX2', date: addDays(today, 2) },
    ];
    const nextFriends = [];
    for (const seed of friendSeeds) {
      try {
        const lookup = await lookupFlight(seed.callsign);
        nextFriends.push({
          id: seed.id,
          name: seed.name,
          flights: [{
            id: `friend_${seed.id}_${flightId(lookup.callsign, seed.date)}`,
            callsign: lookup.callsign,
            flightNumber: lookup.flightNumber,
            date: seed.date,
            lookup,
            bookingCode: '',
            seat: '',
            cabin: '經濟艙',
            addedAt: Date.now(),
          }],
        });
      } catch {
        nextFriends.push({ id: seed.id, name: seed.name, flights: [] });
      }
    }
    setFriends(nextFriends);
    markSeeded();
    setTab('flights');
  };

  const passport = useMemo(() => {
    const landed = flights.filter((f) => computeFlight(f).phase === 'landed' || f.date < todayInZone('Asia/Taipei'));
    const distance = landed.reduce((sum, f) => sum + haversineKm(f.lookup.origin.lat, f.lookup.origin.lon, f.lookup.destination.lat, f.lookup.destination.lon), 0);
    const minutes = landed.reduce((sum, f) => sum + (f.lookup.durationMinutes || computeFlight(f).durationMinutes), 0);
    const airports = new Set(landed.flatMap((f) => [f.lookup.origin.iata, f.lookup.destination.iata]));
    const countries = new Set(landed.flatMap((f) => [f.lookup.origin.country, f.lookup.destination.country]));
    const delay = landed.reduce((sum, f) => sum + Math.max(0, computeFlight(f).arrDelayMinutes), 0);
    const worst = landed.reduce((max, f) => Math.max(max, computeFlight(f).arrDelayMinutes), 0);
    return { landed, distance, minutes, airports: airports.size, countries: countries.size, delay, worst };
  }, [flights]);

  if (!hydrated) {
    return (
      <div className="flights-root flights-stage">
        <div className="flights-shell" />
      </div>
    );
  }

  return (
    <div className="flights-root flights-stage">
      <div className="flights-shell">
        {tab === 'flights' && (
          <>
            <div className="fl-header">
              <div>
                <div className="fl-title">我的航班</div>
                <div className="fl-sub">{upcoming.length ? `${upcoming.length} 班即將出發` : '掌握每一班延誤'}</div>
              </div>
              <div style={{ display: 'flex', gap: 8 }}>
                <Link href="/" className="fl-icon-btn" aria-label="返回 KVideo"><House size={16} /></Link>
                <button className="fl-icon-btn" onClick={() => setSettingsOpen(true)} aria-label="設定"><Settings size={16} /></button>
                <button className="fl-icon-btn blue" onClick={() => setTab('search')} aria-label="新增航班">＋</button>
              </div>
            </div>
            <div className="flights-scroll">
              <FlightMap flights={upcoming.length ? upcoming : flights} />
              <button className="fl-searchbar" onClick={() => setTab('search')}>
                <span>⌕</span>
                <span>搜尋以新增航班</span>
              </button>
              {upcoming.length === 0 && past.length === 0 ? (
                <div className="fl-empty">
                  <div style={{ fontSize: 42 }}>🛫</div>
                  <h2>還沒有航班</h2>
                  <p>輸入航班編號，例如 CI 8 或 BR 16，就能看到航線、時刻與即時位置。</p>
                  <button className="fl-primary" onClick={() => setTab('search')}>新增航班</button>
                  {!seeded && <button className="fl-secondary" onClick={loadDemo}>載入示範行程</button>}
                </div>
              ) : (
                <>
                  {upcoming.map((flight) => (
                    <div key={flight.id}>
                      <div className="fl-section">
                        {flight.date === todayInZone(flight.lookup.origin.tz) ? '今天' : `${flight.date.slice(5).replace('-', '/')} · ${weekdayLabel(flight.date)}`}
                      </div>
                      <FlightCard flight={flight} onOpen={() => setDetailId(flight.id)} />
                    </div>
                  ))}
                  {past.length > 0 && <div className="fl-section">過去的航班</div>}
                  {past.map((flight) => (
                    <FlightCard key={flight.id} flight={flight} onOpen={() => setDetailId(flight.id)} />
                  ))}
                </>
              )}
              <p className="fl-attr">
                航班與航線資料來自 FlightPortrait 觀測網與 adsb.lol。即時資料採 CC BY-NC 4.0，航線資料採 ODbL。
                登機門、行李轉盤若無官方資料，會以預估資訊顯示。
                {' '}<a href="https://flightportrait.com/network" target="_blank" rel="noreferrer">資料來源</a>
              </p>
              <div style={{ height: 120 }} aria-hidden="true" />
            </div>
          </>
        )}

        {tab === 'friends' && (
          <>
            <div className="fl-header">
              <div>
                <div className="fl-title">朋友航班</div>
                <div className="fl-sub">看看親友飛到哪了</div>
              </div>
            </div>
            <div className="flights-scroll">
              <FlightMap flights={friends.flatMap((f) => f.flights)} />
              {friends.every((f) => f.flights.length === 0) ? (
                <div className="fl-empty">
                  <h2>還沒有朋友的航班</h2>
                  <p>載入示範行程後，就能看到親友的即時航線。</p>
                  <button className="fl-primary" onClick={loadDemo}>載入示範行程</button>
                </div>
              ) : (
                friends.map((friend) => (
                  <div key={friend.id}>
                    <div className="fl-section">{friend.name}</div>
                    {friend.flights.map((flight) => (
                      <FlightCard key={flight.id} flight={flight} onOpen={() => setDetailId(flight.id)} />
                    ))}
                  </div>
                ))
              )}
              <div style={{ height: 120 }} aria-hidden="true" />
            </div>
          </>
        )}

        {tab === 'search' && (
          <>
            <div className="fl-header">
              <div>
                <div className="fl-title">搜尋</div>
                <div className="fl-sub">航班編號、航線或機場</div>
              </div>
            </div>
            <div className="flights-scroll">
              <div className="fl-searchbar" style={{ marginTop: 8 }}>
                <span>⌕</span>
                <input
                  autoFocus
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="例如 CI 8、TPE LAX、NRT"
                />
              </div>
              {searching && <div className="fl-section">搜尋中…</div>}
              {searchError && <div className="fl-section" style={{ color: '#FF453A' }}>{searchError}</div>}
              {!query && recents.length > 0 && <div className="fl-section">最近搜尋</div>}
              {!query && recents.map((item) => (
                <button key={item} className="fl-hit" onClick={() => setQuery(item)}>{item}</button>
              ))}
              {hits.map((hit) => (
                <button
                  key={`${hit.kind}-${hit.id}`}
                  className="fl-hit"
                  onClick={() => {
                    if (hit.kind === 'airport') setAirportCode(hit.id);
                    else if (hit.kind === 'flight') setPending(hit);
                    else setQuery(hit.label);
                  }}
                >
                  <div style={{ fontWeight: 650 }}>{hit.kind === 'flight' ? prettyFlightLabel(hit.label) : hit.label}</div>
                  <div className="fl-sub">{localizeSearchDetail(hit.detail)}</div>
                </button>
              ))}
              <div style={{ height: 120 }} aria-hidden="true" />
            </div>
          </>
        )}

        {tab === 'passport' && (
          <>
            <div className="fl-header">
              <div>
                <div className="fl-title">飛行護照</div>
                <div className="fl-sub">你的飛行足跡</div>
              </div>
            </div>
            <div className="flights-scroll">
              <FlightMap flights={passport.landed.length ? passport.landed : flights} height={240} />
              <div className="fl-stats">
                <div className="fl-stat"><div className="fl-sub">航班</div><div className="n">{passport.landed.length}</div></div>
                <div className="fl-stat"><div className="fl-sub">距離</div><div className="n">{Math.round(passport.distance).toLocaleString()}<span style={{ fontSize: 13 }}> km</span></div></div>
                <div className="fl-stat"><div className="fl-sub">飛行時間</div><div className="n">{Math.round(passport.minutes / 60)}<span style={{ fontSize: 13 }}> 小時</span></div></div>
                <div className="fl-stat"><div className="fl-sub">繞地球</div><div className="n">{(passport.distance / 40075).toFixed(2)}<span style={{ fontSize: 13 }}> 圈</span></div></div>
                <div className="fl-stat"><div className="fl-sub">機場</div><div className="n">{passport.airports}</div></div>
                <div className="fl-stat"><div className="fl-sub">國家／地區</div><div className="n">{passport.countries}</div></div>
                <div className="fl-stat"><div className="fl-sub">累積延誤</div><div className="n">{passport.delay}<span style={{ fontSize: 13 }}> 分</span></div></div>
                <div className="fl-stat"><div className="fl-sub">最慘延誤</div><div className="n">{passport.worst}<span style={{ fontSize: 13 }}> 分</span></div></div>
              </div>
              {passport.landed.length === 0 && (
                <div className="fl-empty">
                  <p>完成或加入過去的航班後，這裡會累積你的飛行紀錄。</p>
                </div>
              )}
              <div style={{ height: 120 }} aria-hidden="true" />
            </div>
          </>
        )}

        <nav className="fl-tabs">
          <button className={`fl-tab ${tab === 'flights' ? 'active' : ''}`} onClick={() => setTab('flights')}>
            <Plane size={20} />
            航班
          </button>
          <button className={`fl-tab ${tab === 'friends' ? 'active' : ''}`} onClick={() => setTab('friends')}>
            <Users size={20} />
            朋友
          </button>
          <button className={`fl-tab ${tab === 'search' ? 'active' : ''}`} onClick={() => setTab('search')}>
            <Search size={20} />
            搜尋
          </button>
          <button className={`fl-tab ${tab === 'passport' ? 'active' : ''}`} onClick={() => setTab('passport')}>
            <Stamp size={20} />
            護照
          </button>
        </nav>

        {pending && (
          <div className="fl-sheet">
            <div className="fl-nav">
              <button className="fl-icon-btn" onClick={() => setPending(null)}>‹</button>
              <h1>加入航班</h1>
              <span style={{ width: 36 }} />
            </div>
            <div style={{ padding: 20 }}>
              <div className="fl-card" style={{ width: '100%', margin: 0 }}>
                <div style={{ fontSize: 22, fontWeight: 750 }}>{prettyFlightLabel(pending.label)}</div>
                <div className="fl-sub" style={{ marginTop: 6 }}>{localizeSearchDetail(pending.detail)}</div>
              </div>
              <div className="fl-section" style={{ paddingLeft: 0 }}>出發日期</div>
              <input className="fl-input" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
              <div className="fl-sub" style={{ marginTop: 8 }}>{date.replace(/-/g, '/')} · {weekdayLabel(date)}</div>
              <button className="fl-primary" disabled={adding} onClick={() => addFromLookup(pending.id, date)}>
                {adding ? '加入中…' : '加入我的航班'}
              </button>
            </div>
          </div>
        )}

        {detail && (
          <FlightDetail
            flight={detail}
            onBack={() => setDetailId(null)}
            onAirport={(code) => setAirportCode(code)}
          />
        )}

        {airportCode && (
          <div className="fl-sheet">
            <div className="fl-nav">
              <button className="fl-icon-btn" onClick={() => setAirportCode(null)}>‹</button>
              <h1>{airport?.airport.iata || airportCode}</h1>
              <span style={{ width: 36 }} />
            </div>
            <div className="flights-scroll" style={{ paddingBottom: 24 }}>
              {airport ? (
                <>
                  <div style={{ padding: '8px 20px 12px' }}>
                    <div className="fl-title" style={{ fontSize: 28 }}>{airport.airport.city}</div>
                    <div className="fl-sub">{airport.airport.name} · {airport.destinations} 個航點</div>
                  </div>
                  <div className="fl-seg">
                    <button className={boardTab === 'dep' ? 'on' : ''} onClick={() => setBoardTab('dep')}>出發</button>
                    <button className={boardTab === 'arr' ? 'on' : ''} onClick={() => setBoardTab('arr')}>抵達</button>
                  </div>
                  {(boardTab === 'dep' ? airport.departures : airport.arrivals).map((row, i) => (
                    <div className="fl-row" key={`${row.flight}-${i}`} style={{ margin: '0 16px', background: '#1A1A1F' }}>
                      <div>
                        <div style={{ fontWeight: 650 }}>{row.flight}</div>
                        <div className="fl-sub">{row.other} {row.type ? `· ${row.type}` : ''}</div>
                      </div>
                      <div style={{ fontWeight: 700 }}>{row.time}</div>
                    </div>
                  ))}
                </>
              ) : (
                <div className="fl-empty">載入機場看板中…</div>
              )}
            </div>
          </div>
        )}

        {settingsOpen && (
          <div className="fl-sheet">
            <div className="fl-nav">
              <button className="fl-icon-btn" onClick={() => setSettingsOpen(false)}>‹</button>
              <h1>設定</h1>
              <span style={{ width: 36 }} />
            </div>
            <div className="fl-block" style={{ marginTop: 12, marginLeft: 16, marginRight: 16 }}>
              <div className="fl-row"><span>已追蹤航班</span><span>{flights.length}</span></div>
              <div className="fl-row"><span>資料更新</span><span className="fl-sub">每 30 秒</span></div>
            </div>
            <div style={{ padding: 16 }}>
              <button className="fl-secondary" onClick={loadDemo}>重新載入示範行程</button>
              <button className="fl-secondary" onClick={() => { clearAll(); setSettingsOpen(false); }}>清除所有航班</button>
              <Link href="/" className="fl-primary" style={{ display: 'grid', placeItems: 'center', textDecoration: 'none' }}>返回 KVideo</Link>
            </div>
            <p className="fl-attr">
              航班與航線資料來自 FlightPortrait 觀測網與 adsb.lol。即時資料採 CC BY-NC 4.0，航線資料採 ODbL。
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
