import { NextRequest, NextResponse } from 'next/server';
import { displayFlightNumber } from '@/lib/flights/callsign';
import { airportName, cityName, countryName } from '@/lib/flights/places';
import { localHmFromUnix } from '@/lib/flights/time';
import type { AirlineInfo, AirportInfo, FlightLookup } from '@/lib/flights/types';
import { haversineKm } from '@/lib/flights/geo';
import { aircraftPerf } from '@/lib/flights/aircraft';

export const runtime = 'edge';

const UA = 'KVideo-Flights/1.0 (https://github.com/renli5799/KVideo)';

async function fp<T>(path: string): Promise<T | null> {
  const res = await fetch(`https://data.flightportrait.com${path}`, {
    headers: { 'User-Agent': UA, Accept: 'application/json' },
    redirect: 'follow',
  });
  if (!res.ok) return null;
  return res.json() as Promise<T>;
}

interface RawAirport {
  iata?: string | null;
  ident?: string | null;
  name?: string | null;
  lat?: number | null;
  lon?: number | null;
  iso_country?: string | null;
  municipality?: string | null;
  tz?: string | null;
}

interface RawAirline {
  icao?: string;
  iata?: string | null;
  name?: string;
  palette?: string[];
}

interface RawFlight {
  callsign?: string;
  route?: string[];
  legs?: Array<{
    org?: string;
    dst?: string;
    dep?: string | null;
    arr?: string | null;
    type?: string | null;
    flight?: string | null;
  }>;
  aircraft?: Array<{ hex?: string; reg?: string | null; type?: string | null }>;
  recent?: Array<{ date?: string; org?: string; dst?: string; dep_ts?: number; arr_ts?: number }>;
}

function toAirport(code: string, raw: RawAirport | null): AirportInfo {
  const iata = raw?.iata || code;
  return {
    iata,
    ident: raw?.ident,
    name: airportName(iata, raw?.name || iata),
    city: cityName(iata, raw?.municipality || iata),
    country: countryName(raw?.iso_country || '', raw?.iso_country || ''),
    lat: raw?.lat ?? 0,
    lon: raw?.lon ?? 0,
    tz: raw?.tz || 'UTC',
  };
}

function airlineIcaoFromCallsign(callsign: string): string {
  const match = callsign.toUpperCase().match(/^([A-Z]{3})/);
  return match?.[1] || callsign.slice(0, 3).toUpperCase();
}

export async function GET(request: NextRequest) {
  const id = request.nextUrl.searchParams.get('id')?.trim().toUpperCase();
  if (!id) {
    return NextResponse.json({ error: '缺少航班代碼' }, { status: 400 });
  }

  try {
    const flight = await fp<RawFlight>(`/v1/flights/${encodeURIComponent(id)}`);
    if (!flight?.route || flight.route.length < 2) {
      return NextResponse.json({ error: '找不到這個航班' }, { status: 404 });
    }

    const originCode = flight.legs?.[0]?.org || flight.route[0];
    const destCode = flight.legs?.[0]?.dst || flight.route[flight.route.length - 1];
    const icao = airlineIcaoFromCallsign(flight.callsign || id);

    const [originRaw, destRaw, airlineRaw] = await Promise.all([
      fp<RawAirport>(`/v1/airports/${encodeURIComponent(originCode)}`),
      fp<RawAirport>(`/v1/airports/${encodeURIComponent(destCode)}`),
      fp<RawAirline>(`/v1/airlines/${encodeURIComponent(icao)}`),
    ]);

    const origin = toAirport(originCode, originRaw);
    const destination = toAirport(destCode, destRaw);
    const airline: AirlineInfo = {
      icao,
      iata: airlineRaw?.iata || null,
      name: airlineRaw?.name || icao,
      palette: airlineRaw?.palette || ['#0A84FF'],
    };

    const leg = flight.legs?.[0];
    const aircraft = flight.aircraft?.[0]
      ? { hex: flight.aircraft[0].hex, reg: flight.aircraft[0].reg, type: flight.aircraft[0].type }
      : null;
    const aircraftType = leg?.type || aircraft?.type || null;
    const recent = (flight.recent || [])
      .filter((item) => item.date && item.org && item.dst)
      .map((item) => ({
        date: item.date as string,
        org: item.org as string,
        dst: item.dst as string,
        depTs: item.dep_ts ?? null,
        arrTs: item.arr_ts ?? null,
      }));

    let durationMinutes: number | null = null;
    const durations = recent
      .filter((item) => item.depTs && item.arrTs && item.arrTs > item.depTs)
      .map((item) => Math.round(((item.arrTs as number) - (item.depTs as number)) / 60));
    if (durations.length) {
      durationMinutes = Math.round(durations.reduce((a, b) => a + b, 0) / durations.length);
    } else if (origin.lat && destination.lat) {
      const km = haversineKm(origin.lat, origin.lon, destination.lat, destination.lon);
      durationMinutes = Math.round((km / aircraftPerf(aircraftType).speed) * 60 + 25);
    }

    const latest = recent.find((item) => item.depTs && item.arrTs) || recent[0];
    const scheduledDepLocal = leg?.dep || (latest?.depTs ? localHmFromUnix(latest.depTs, origin.tz) : null);
    const scheduledArrLocal = leg?.arr || (latest?.arrTs ? localHmFromUnix(latest.arrTs, destination.tz) : null);

    const marketed = (leg?.flight || '').replace(/\s+/g, '');
    const prettyMarketed = marketed.match(/^([A-Z0-9]{2})(\d{1,4}[A-Z]?)$/)
      ? `${marketed.slice(0, 2)} ${Number(marketed.slice(2)) || marketed.slice(2)}`
      : '';

    const lookup: FlightLookup = {
      callsign: flight.callsign || id,
      flightNumber: prettyMarketed || displayFlightNumber(airline.iata, flight.callsign || id),
      airline,
      origin,
      destination,
      scheduledDepLocal,
      scheduledArrLocal,
      aircraftType,
      aircraft,
      recent,
      durationMinutes,
    };

    return NextResponse.json(lookup);
  } catch {
    return NextResponse.json({ error: '查詢航班失敗' }, { status: 500 });
  }
}
