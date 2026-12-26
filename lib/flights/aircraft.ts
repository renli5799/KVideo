export const AIRCRAFT_NAMES: Record<string, string> = {
  A20N: 'Airbus A320neo',
  A21N: 'Airbus A321neo',
  A319: 'Airbus A319',
  A320: 'Airbus A320',
  A321: 'Airbus A321',
  A332: 'Airbus A330-200',
  A333: 'Airbus A330-300',
  A339: 'Airbus A330-900',
  A359: 'Airbus A350-900',
  A35K: 'Airbus A350-1000',
  A388: 'Airbus A380-800',
  B737: 'Boeing 737',
  B738: 'Boeing 737-800',
  B739: 'Boeing 737-900',
  B38M: 'Boeing 737 MAX 8',
  B39M: 'Boeing 737 MAX 9',
  B744: 'Boeing 747-400',
  B748: 'Boeing 747-8',
  B752: 'Boeing 757-200',
  B763: 'Boeing 767-300',
  B772: 'Boeing 777-200',
  B77L: 'Boeing 777-200LR',
  B77W: 'Boeing 777-300ER',
  B788: 'Boeing 787-8',
  B789: 'Boeing 787-9',
  B78X: 'Boeing 787-10',
  BCS3: 'Airbus A220-300',
  E190: 'Embraer E190',
  AT76: 'ATR 72',
};

export const AIRCRAFT_PERF: Record<string, { speed: number; range: number }> = {
  A20N: { speed: 828, range: 6300 },
  A21N: { speed: 828, range: 7400 },
  A320: { speed: 828, range: 6100 },
  A321: { speed: 828, range: 5950 },
  A333: { speed: 871, range: 11750 },
  A359: { speed: 903, range: 15000 },
  A35K: { speed: 903, range: 16100 },
  A388: { speed: 903, range: 14800 },
  B738: { speed: 842, range: 5765 },
  B38M: { speed: 839, range: 6570 },
  B77W: { speed: 892, range: 13650 },
  B789: { speed: 903, range: 14140 },
  B78X: { speed: 903, range: 11750 },
  B788: { speed: 903, range: 13620 },
};

export function aircraftName(type: string | null | undefined): string {
  if (!type) return '機型待公布';
  return AIRCRAFT_NAMES[type] || type;
}

export function aircraftPerf(type: string | null | undefined): { speed: number; range: number } {
  if (type && AIRCRAFT_PERF[type]) return AIRCRAFT_PERF[type];
  return { speed: 860, range: 10000 };
}
