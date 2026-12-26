import { NextRequest, NextResponse } from 'next/server';
import { airportName, cityName, countryName } from '@/lib/flights/places';

export const runtime = 'edge';

const UA = 'KVideo-Flights/1.0 (https://github.com/renli5799/KVideo)';

export async function GET(request: NextRequest) {
  const code = request.nextUrl.searchParams.get('code')?.trim().toUpperCase();
  if (!code) {
    return NextResponse.json({ error: '缺少機場代碼' }, { status: 400 });
  }

  try {
    const res = await fetch(`https://data.flightportrait.com/v1/airports/${encodeURIComponent(code)}`, {
      headers: { 'User-Agent': UA, Accept: 'application/json' },
    });
    if (!res.ok) {
      return NextResponse.json({ error: '找不到這個機場' }, { status: 404 });
    }
    const data = await res.json();
    const iata = data.iata || code;
    const departures = (data.today?.departures || data.board || []).slice(0, 40).map((row: { flight?: string; dst?: string; dep?: string; type?: string }) => ({
      flight: row.flight || '',
      other: row.dst || '',
      time: row.dep || '',
      type: row.type || null,
    }));
    const arrivals = (data.today?.arrivals || data.arrivals || []).slice(0, 40).map((row: { flight?: string; org?: string; arr?: string; type?: string }) => ({
      flight: row.flight || '',
      other: row.org || '',
      time: row.arr || '',
      type: row.type || null,
    }));

    return NextResponse.json({
      airport: {
        iata,
        ident: data.ident,
        name: airportName(iata, data.name || iata),
        city: cityName(iata, data.municipality || iata),
        country: countryName(data.iso_country || '', data.iso_country || ''),
        lat: data.lat ?? 0,
        lon: data.lon ?? 0,
        tz: data.tz || 'UTC',
      },
      departures,
      arrivals,
      destinations: data.observed?.destinations || 0,
    });
  } catch {
    return NextResponse.json({ error: '機場資料讀取失敗' }, { status: 500 });
  }
}
