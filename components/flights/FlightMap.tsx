'use client';

import { WORLD_LAND_PATHS, WORLD_LAND_VIEWBOX } from '@/lib/flights/world-land';
import {
  fitViewBox,
  greatCirclePoints,
  interpolateGreatCircle,
  pathFromLatLon,
  projectEquirectangular,
  unwrapLongitude,
} from '@/lib/flights/geo';
import type { LivePosition, TrackedFlight } from '@/lib/flights/types';

function unwrapLon(originLon: number, lon: number): number {
  return unwrapLongitude(originLon, lon);
}

function unwrapCurve(points: Array<{ lat: number; lon: number }>, originLon: number) {
  let prev = originLon;
  return points.map((point) => {
    const lon = unwrapLongitude(prev, point.lon);
    prev = lon;
    return { lat: point.lat, lon };
  });
}
import { computeFlight } from '@/lib/flights/status';

interface RouteDraw {
  id: string;
  origin: { lat: number; lon: number; code: string };
  dest: { lat: number; lon: number; code: string };
  progress: number;
  live?: LivePosition | null;
}

function routesFromFlights(flights: TrackedFlight[]): RouteDraw[] {
  return flights
    .filter((f) => f.lookup.origin.lat && f.lookup.destination.lat)
    .map((f) => {
      const computed = computeFlight(f);
      return {
        id: f.id,
        origin: { lat: f.lookup.origin.lat, lon: f.lookup.origin.lon, code: f.lookup.origin.iata },
        dest: { lat: f.lookup.destination.lat, lon: f.lookup.destination.lon, code: f.lookup.destination.iata },
        progress: computed.progress,
        live: computed.phase === 'in_air' || computed.phase === 'departed' ? f.live : null,
      };
    });
}

export function FlightMap({
  flights,
  height = 280,
  focusId,
}: {
  flights: TrackedFlight[];
  height?: number;
  focusId?: string;
}) {
  const routes = routesFromFlights(focusId ? flights.filter((f) => f.id === focusId) : flights);
  const points = routes.flatMap((r) => [
    { lat: r.origin.lat, lon: r.origin.lon },
    { lat: r.dest.lat, lon: unwrapLon(r.origin.lon, r.dest.lon) },
    ...(r.live ? [{ lat: r.live.lat, lon: unwrapLon(r.origin.lon, r.live.lon) }] : []),
  ]);
  const viewBox = routes.length ? fitViewBox(points, 70) : WORLD_LAND_VIEWBOX;

  return (
    <div className="fl-map" style={{ height }}>
      <svg viewBox={viewBox} preserveAspectRatio="xMidYMid meet">
        <rect x="0" y="0" width="1000" height="500" fill="#0B0B0F" />
        {[-1000, 0, 1000].map((shift) => (
          <g key={shift} transform={`translate(${shift} 0)`}>
            {WORLD_LAND_PATHS.map((d, i) => (
              <path key={i} d={d} fill="#16161B" stroke="#1F1F26" strokeWidth="0.4" />
            ))}
          </g>
        ))}
        {routes.map((route) => {
          const destLon = unwrapLon(route.origin.lon, route.dest.lon);
          const curve = unwrapCurve(
            greatCirclePoints(route.origin.lat, route.origin.lon, route.dest.lat, route.dest.lon, 80),
            route.origin.lon
          );
          const flownCount = Math.max(2, Math.round(curve.length * Math.max(route.progress, 0.02)));
          const flown = pathFromLatLon(curve.slice(0, flownCount));
          const rest = pathFromLatLon(curve.slice(Math.max(0, flownCount - 1)));
          const plane = route.live && !route.live.onGround
            ? { lat: route.live.lat, lon: route.live.lon, heading: route.live.heading || 0 }
            : interpolateGreatCircle(route.origin.lat, route.origin.lon, route.dest.lat, destLon, route.progress || 0);
          const showPlane = route.progress > 0 && route.progress < 1;
          const o = projectEquirectangular(route.origin.lat, route.origin.lon);
          const d = projectEquirectangular(route.dest.lat, destLon);
          const planeLon = unwrapLon(route.origin.lon, plane.lon);
          const p = projectEquirectangular(plane.lat, planeLon);
          return (
            <g key={route.id}>
              {rest.map((seg, i) => (
                <path key={`r${i}`} d={seg} fill="none" stroke="rgba(10,132,255,0.35)" strokeWidth="1.8" strokeDasharray="4 5" />
              ))}
              {flown.map((seg, i) => (
                <path key={`f${i}`} d={seg} fill="none" stroke="#0A84FF" strokeWidth="2.4" strokeLinecap="round" style={{ filter: 'drop-shadow(0 0 6px rgba(10,132,255,0.55))' }} />
              ))}
              <circle cx={o.x} cy={o.y} r="3.2" fill="#fff" />
              <circle cx={d.x} cy={d.y} r="3.2" fill="#fff" />
              <text x={o.x + 6} y={o.y - 6} fill="#fff" fontSize="11" fontWeight="700">{route.origin.code}</text>
              <text x={d.x + 6} y={d.y - 6} fill="#fff" fontSize="11" fontWeight="700">{route.dest.code}</text>
              {showPlane && (
                <g transform={`translate(${p.x} ${p.y}) rotate(${plane.heading - 90})`}>
                  <circle r="9" fill="rgba(10,132,255,0.28)" />
                  <path d="M0,-7 L2.2,4 L0,2.4 L-2.2,4 Z" fill="#fff" />
                </g>
              )}
            </g>
          );
        })}
      </svg>
      <div className="fl-map-fade" />
    </div>
  );
}
