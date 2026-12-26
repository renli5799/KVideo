export type FlightPhase =
  | 'scheduled'
  | 'boarding'
  | 'departed'
  | 'in_air'
  | 'landed'
  | 'cancelled';

export type StatusTone = 'ontime' | 'delayed' | 'early' | 'cancelled' | 'boarding' | 'airborne';

export interface AirportInfo {
  iata: string;
  ident?: string | null;
  name: string;
  city: string;
  country: string;
  lat: number;
  lon: number;
  tz: string;
}

export interface AirlineInfo {
  icao: string;
  iata: string | null;
  name: string;
  palette: string[];
}

export interface AircraftInfo {
  hex?: string;
  reg?: string | null;
  type?: string | null;
}

export interface RecentLeg {
  date: string;
  org: string;
  dst: string;
  depTs: number | null;
  arrTs: number | null;
}

export interface FlightLookup {
  callsign: string;
  flightNumber: string;
  airline: AirlineInfo;
  origin: AirportInfo;
  destination: AirportInfo;
  scheduledDepLocal: string | null;
  scheduledArrLocal: string | null;
  aircraftType: string | null;
  aircraft: AircraftInfo | null;
  recent: RecentLeg[];
  durationMinutes: number | null;
}

export interface LivePosition {
  callsign: string;
  hex: string;
  lat: number;
  lon: number;
  altitudeFt: number | null;
  groundSpeedKt: number | null;
  heading: number | null;
  onGround: boolean;
  registration?: string | null;
  type?: string | null;
  seenAt: number;
}

export interface TrackedFlight {
  id: string;
  callsign: string;
  flightNumber: string;
  date: string;
  lookup: FlightLookup;
  bookingCode: string;
  seat: string;
  cabin: string;
  addedAt: number;
  live?: LivePosition | null;
}

export interface FriendProfile {
  id: string;
  name: string;
  flights: TrackedFlight[];
}

export interface SearchHit {
  kind: string;
  id: string;
  label: string;
  detail: string;
}

export interface AirportBoardRow {
  flight: string;
  other: string;
  time: string;
  type?: string | null;
}

export interface AirportBoard {
  airport: AirportInfo;
  departures: AirportBoardRow[];
  arrivals: AirportBoardRow[];
  destinations: number;
}

export interface TimelineEvent {
  id: string;
  timeLabel: string;
  title: string;
  detail?: string;
  tone: StatusTone;
  done: boolean;
  timeZone: string;
}

export interface ComputedFlight {
  phase: FlightPhase;
  tone: StatusTone;
  statusLabel: string;
  delayMinutes: number;
  depDelayMinutes: number;
  arrDelayMinutes: number;
  scheduledDepMs: number | null;
  scheduledArrMs: number | null;
  estimatedDepMs: number | null;
  estimatedArrMs: number | null;
  actualDepMs: number | null;
  actualArrMs: number | null;
  progress: number;
  remainingMinutes: number | null;
  gate: string;
  previousGate: string | null;
  terminal: string;
  arrivalGate: string;
  arrivalTerminal: string;
  baggage: string | null;
  boardingLocal: string | null;
  onTimePercent: number;
  earlyPercent: number;
  latePercent: number;
  veryLatePercent: number;
  cancelPercent: number;
  aircraftAgeYears: number | null;
  cruiseSpeedKmh: number;
  rangeKm: number;
  distanceKm: number;
  durationMinutes: number;
  inbound: {
    from: string;
    delayMinutes: number;
    etaLocal: string | null;
  } | null;
  timeline: TimelineEvent[];
  whyLate: string | null;
}
