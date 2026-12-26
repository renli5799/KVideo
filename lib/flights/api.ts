import type { AirportBoard, FlightLookup, LivePosition, SearchHit } from './types';

async function readJson<T>(res: Response): Promise<T> {
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error((body as { error?: string }).error || `請求失敗 (${res.status})`);
  }
  return res.json() as Promise<T>;
}

export async function searchFlights(q: string): Promise<SearchHit[]> {
  const res = await fetch(`/api/flights/search?q=${encodeURIComponent(q)}`);
  const data = await readJson<{ results: SearchHit[] }>(res);
  return data.results || [];
}

export async function lookupFlight(id: string): Promise<FlightLookup> {
  const res = await fetch(`/api/flights/lookup?id=${encodeURIComponent(id)}`);
  return readJson<FlightLookup>(res);
}

export async function fetchLive(callsign: string): Promise<LivePosition | null> {
  const res = await fetch(`/api/flights/live?callsign=${encodeURIComponent(callsign)}`);
  if (!res.ok) return null;
  const data = (await res.json()) as { live: LivePosition | null };
  return data.live;
}

export async function fetchAirport(code: string): Promise<AirportBoard> {
  const res = await fetch(`/api/flights/airport?code=${encodeURIComponent(code)}`);
  return readJson<AirportBoard>(res);
}

export function flightId(callsign: string, date: string): string {
  return `${callsign.toUpperCase()}_${date}`;
}
