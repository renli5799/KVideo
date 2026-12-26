export function normalizeQuery(q: string): string {
  return q.trim().replace(/\s+/g, ' ').toUpperCase();
}

export function displayFlightNumber(iata: string | null | undefined, callsign: string): string {
  const match = callsign.match(/^([A-Z]{3}|[A-Z]{2}|[A-Z]\d|\d[A-Z])(\d{1,4}[A-Z]?)$/);
  const num = match?.[2] || callsign.replace(/^[A-Z]+/, '');
  if (iata) return `${iata} ${Number(num) || num}`;
  return callsign;
}

export const ICAO_TO_IATA: Record<string, string> = {
  CAL: 'CI',
  EVA: 'BR',
  SJX: 'JX',
  TTW: 'IT',
  MDA: 'AE',
  UIA: 'B7',
  CPA: 'CX',
  SIA: 'SQ',
  ANA: 'NH',
  JAL: 'JL',
  APJ: 'MM',
  KAL: 'KE',
  AAR: 'OZ',
  UAL: 'UA',
  AAL: 'AA',
  DAL: 'DL',
  BAW: 'BA',
  AFR: 'AF',
  DLH: 'LH',
  UAE: 'EK',
  QTR: 'QR',
  THY: 'TK',
  CES: 'MU',
  CSN: 'CZ',
  CCA: 'CA',
  HDA: 'HX',
  CRK: 'HX',
};

export function prettyFlightLabel(callsignOrFlight: string): string {
  const clean = callsignOrFlight.replace(/\s+/g, '').toUpperCase();
  const icao = clean.match(/^([A-Z]{3})(\d{1,4}[A-Z]?)$/);
  if (icao && ICAO_TO_IATA[icao[1]]) {
    return `${ICAO_TO_IATA[icao[1]]} ${Number(icao[2]) || icao[2]}`;
  }
  const iata = clean.match(/^([A-Z0-9]{2})(\d{1,4}[A-Z]?)$/);
  if (iata) return `${iata[1]} ${Number(iata[2]) || iata[2]}`;
  return callsignOrFlight;
}

export function localizeSearchDetail(detail: string): string {
  return detail
    .replace(/(\d+)\s+flights?/gi, '$1 班')
    .replace(/last\s+(\d{4}-\d{2}-\d{2})/gi, '最近 $1');
}

export function paddedCallsigns(callsign: string): string[] {
  const clean = callsign.replace(/\s+/g, '').toUpperCase();
  const match = clean.match(/^([A-Z0-9]{2,3})(\d{1,4})([A-Z]?)$/);
  if (!match) return [clean];
  const [, prefix, digits, suffix] = match;
  const padded = `${prefix}${digits.padStart(3, '0')}${suffix}`;
  return Array.from(new Set([clean, padded, `${prefix}${digits}${suffix}`]));
}
