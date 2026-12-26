import { NextRequest, NextResponse } from 'next/server';

export const runtime = 'edge';

const UA = 'KVideo-Flights/1.0 (https://github.com/renli5799/KVideo)';

export async function GET(request: NextRequest) {
  const q = request.nextUrl.searchParams.get('q')?.trim();
  if (!q) {
    return NextResponse.json({ error: '請輸入航班編號或航線' }, { status: 400 });
  }

  try {
    const url = `https://data.flightportrait.com/v1/search?q=${encodeURIComponent(q)}`;
    const res = await fetch(url, {
      headers: { 'User-Agent': UA, Accept: 'application/json' },
      redirect: 'follow',
    });
    if (!res.ok) {
      return NextResponse.json({ error: '搜尋服務暫時無法使用' }, { status: 502 });
    }
    const data = await res.json();
    return NextResponse.json({
      q: data.q || q,
      results: Array.isArray(data.results) ? data.results.slice(0, 20) : [],
    });
  } catch {
    return NextResponse.json({ error: '搜尋失敗' }, { status: 500 });
  }
}
