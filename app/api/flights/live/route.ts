import { NextRequest, NextResponse } from 'next/server';
import { paddedCallsigns } from '@/lib/flights/callsign';

export const runtime = 'edge';

const UA = 'KVideo-Flights/1.0 (https://github.com/renli5799/KVideo)';

interface AdsbAircraft {
  hex?: string;
  flight?: string;
  r?: string;
  t?: string;
  lat?: number;
  lon?: number;
  alt_baro?: number | string;
  gs?: number;
  track?: number;
  true_heading?: number;
}

async function fetchCallsign(callsign: string): Promise<AdsbAircraft | null> {
  const res = await fetch(`https://api.adsb.lol/v2/callsign/${encodeURIComponent(callsign)}`, {
    headers: { 'User-Agent': UA, Accept: 'application/json' },
  });
  if (!res.ok) return null;
  const data = await res.json();
  const ac = Array.isArray(data.ac) ? (data.ac as AdsbAircraft[]) : [];
  return ac.find((item) => typeof item.lat === 'number' && typeof item.lon === 'number') || null;
}

export async function GET(request: NextRequest) {
  const callsign = request.nextUrl.searchParams.get('callsign')?.trim();
  if (!callsign) {
    return NextResponse.json({ error: '缺少 callsign' }, { status: 400 });
  }

  try {
    let found: AdsbAircraft | null = null;
    for (const candidate of paddedCallsigns(callsign)) {
      found = await fetchCallsign(candidate);
      if (found) break;
    }

    if (!found || found.lat == null || found.lon == null) {
      return NextResponse.json({ live: null });
    }

    const altitude = found.alt_baro === 'ground' ? 0 : typeof found.alt_baro === 'number' ? found.alt_baro : null;

    return NextResponse.json({
      live: {
        callsign: (found.flight || callsign).trim(),
        hex: found.hex || '',
        lat: found.lat,
        lon: found.lon,
        altitudeFt: altitude,
        groundSpeedKt: found.gs ?? null,
        heading: found.true_heading ?? found.track ?? null,
        onGround: found.alt_baro === 'ground' || altitude === 0,
        registration: found.r || null,
        type: found.t || null,
        seenAt: Date.now(),
      },
    });
  } catch {
    return NextResponse.json({ live: null });
  }
}
