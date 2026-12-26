const EARTH_RADIUS_KM = 6371;

export function toRad(deg: number): number {
  return (deg * Math.PI) / 180;
}

export function toDeg(rad: number): number {
  return (rad * 180) / Math.PI;
}

export function haversineKm(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.min(1, Math.sqrt(a)));
}

export function projectEquirectangular(
  lat: number,
  lon: number,
  width = 1000,
  height = 500
): { x: number; y: number } {
  return {
    x: ((lon + 180) / 360) * width,
    y: ((90 - lat) / 180) * height,
  };
}

export function greatCirclePoints(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number,
  steps = 72
): Array<{ lat: number; lon: number }> {
  const φ1 = toRad(lat1);
  const λ1 = toRad(lon1);
  const φ2 = toRad(lat2);
  const λ2 = toRad(lon2);
  const Δ =
    2 *
    Math.asin(
      Math.sqrt(
        Math.sin((φ2 - φ1) / 2) ** 2 +
          Math.cos(φ1) * Math.cos(φ2) * Math.sin((λ2 - λ1) / 2) ** 2
      )
    );

  if (!Number.isFinite(Δ) || Δ < 1e-9) {
    return [
      { lat: lat1, lon: lon1 },
      { lat: lat2, lon: lon2 },
    ];
  }

  const points: Array<{ lat: number; lon: number }> = [];
  for (let i = 0; i <= steps; i++) {
    const f = i / steps;
    const A = Math.sin((1 - f) * Δ) / Math.sin(Δ);
    const B = Math.sin(f * Δ) / Math.sin(Δ);
    const x = A * Math.cos(φ1) * Math.cos(λ1) + B * Math.cos(φ2) * Math.cos(λ2);
    const y = A * Math.cos(φ1) * Math.sin(λ1) + B * Math.cos(φ2) * Math.sin(λ2);
    const z = A * Math.sin(φ1) + B * Math.sin(φ2);
    points.push({
      lat: toDeg(Math.atan2(z, Math.sqrt(x * x + y * y))),
      lon: toDeg(Math.atan2(y, x)),
    });
  }
  return points;
}

export function interpolateGreatCircle(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number,
  t: number
): { lat: number; lon: number; heading: number } {
  const clamped = Math.min(1, Math.max(0, t));
  const points = greatCirclePoints(lat1, lon1, lat2, lon2, 96);
  const idx = clamped * (points.length - 1);
  const i = Math.min(points.length - 2, Math.floor(idx));
  const local = idx - i;
  const a = points[i];
  const b = points[i + 1];
  const lat = a.lat + (b.lat - a.lat) * local;
  let dLon = b.lon - a.lon;
  if (dLon > 180) dLon -= 360;
  if (dLon < -180) dLon += 360;
  let lon = a.lon + dLon * local;
  if (lon > 180) lon -= 360;
  if (lon < -180) lon += 360;
  const heading = bearingDeg(a.lat, a.lon, b.lat, b.lon);
  return { lat, lon, heading };
}

export function bearingDeg(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  const φ1 = toRad(lat1);
  const φ2 = toRad(lat2);
  const Δλ = toRad(lon2 - lon1);
  const y = Math.sin(Δλ) * Math.cos(φ2);
  const x =
    Math.cos(φ1) * Math.sin(φ2) - Math.sin(φ1) * Math.cos(φ2) * Math.cos(Δλ);
  return (toDeg(Math.atan2(y, x)) + 360) % 360;
}

export function pathFromLatLon(
  points: Array<{ lat: number; lon: number }>,
  width = 1000,
  height = 500
): string[] {
  if (points.length === 0) return [];
  const segments: string[] = [];
  let current: string[] = [];
  let prevLon: number | null = null;

  for (const point of points) {
    const { x, y } = projectEquirectangular(point.lat, point.lon, width, height);
    if (prevLon !== null && Math.abs(point.lon - prevLon) > 180) {
      if (current.length > 1) segments.push(`M${current.join('L')}`);
      current = [];
    }
    current.push(`${x.toFixed(1)},${y.toFixed(1)}`);
    prevLon = point.lon;
  }
  if (current.length > 1) segments.push(`M${current.join('L')}`);
  return segments;
}

export function unwrapLongitude(referenceLon: number, lon: number): number {
  let next = lon;
  while (next - referenceLon > 180) next -= 360;
  while (next - referenceLon < -180) next += 360;
  return next;
}

export function fitViewBox(
  points: Array<{ lat: number; lon: number }>,
  pad = 48
): string {
  if (points.length === 0) return '0 0 1000 500';
  const projected = points.map((p) => projectEquirectangular(p.lat, p.lon));
  let minX = Math.min(...projected.map((p) => p.x));
  let maxX = Math.max(...projected.map((p) => p.x));
  let minY = Math.min(...projected.map((p) => p.y));
  let maxY = Math.max(...projected.map((p) => p.y));

  minX -= pad;
  minY = Math.max(-20, minY - pad);
  maxX += pad;
  maxY = Math.min(520, maxY + pad);
  const w = Math.max(180, maxX - minX);
  const h = Math.max(110, maxY - minY);
  return `${minX.toFixed(1)} ${minY.toFixed(1)} ${w.toFixed(1)} ${h.toFixed(1)}`;
}
