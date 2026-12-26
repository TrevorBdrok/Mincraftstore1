export interface RayAabbBox {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  minZ: number;
  maxZ: number;
}

export function segmentIntersectsAabb(
  a: [number, number, number],
  b: [number, number, number],
  box: RayAabbBox
): { hit: boolean; t: number } {
  let tmin = 0;
  let tmax = 1;
  for (let i = 0; i < 3; i++) {
    const o = a[i];
    const d = b[i] - a[i];
    const lo = i === 0 ? box.minX : i === 1 ? box.minY : box.minZ;
    const hi = i === 0 ? box.maxX : i === 1 ? box.maxY : box.maxZ;
    if (Math.abs(d) < 1e-6) {
      if (o < lo || o > hi) return { hit: false, t: 1 };
    } else {
      let t1 = (lo - o) / d;
      let t2 = (hi - o) / d;
      if (t1 > t2) {
        const tmp = t1;
        t1 = t2;
        t2 = tmp;
      }
      tmin = Math.max(tmin, t1);
      tmax = Math.min(tmax, t2);
      if (tmin > tmax) return { hit: false, t: 1 };
    }
  }
  return { hit: true, t: tmin };
}

export function pointToSegmentDistXZ(
  px: number,
  pz: number,
  ax: number,
  az: number,
  bx: number,
  bz: number
): number {
  const vx = bx - ax;
  const vz = bz - az;
  const wx = px - ax;
  const wz = pz - az;
  const lenSq = vx * vx + vz * vz;
  if (lenSq < 1e-6) return Math.hypot(px - ax, pz - az);
  const t = Math.max(0, Math.min(1, (wx * vx + wz * vz) / lenSq));
  return Math.hypot(px - (ax + t * vx), pz - (az + t * vz));
}
