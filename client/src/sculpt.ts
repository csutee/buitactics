import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// Faragókészlet: egyszerű formákból testrészenként összevont hálók.

export type V3 = [number, number, number];
export type PartName = 'body' | 'head' | 'armL' | 'armR' | 'legL' | 'legR' | 'prop';
export type Opt = { rot?: V3; scale?: V3 };
export type Model = Map<PartName, { pivot: V3; geo: THREE.BufferGeometry }>;

export const sphere = (r: number, n = 18) => new THREE.SphereGeometry(r, n, Math.ceil(n * 0.7));
export const box = (x: number, y: number, z: number) => new THREE.BoxGeometry(x, y, z);
export const cyl = (a: number, b: number, h: number, n = 20) => new THREE.CylinderGeometry(a, b, h, n);
export const torus = (r: number, t: number) => new THREE.TorusGeometry(r, t, 8, 24);
export const lathe = (points: [number, number][], n = 24) =>
  new THREE.LatheGeometry(new THREE.SplineCurve(points.map(([x, y]) => new THREE.Vector2(x, y))).getPoints(18), n);

/** Változó vastagságú cső: karokhoz, hajtincsekhez, farokhoz. */
export function tube(points: V3[], r0: number, r1: number, radial = 10) {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)));
  const steps = points.length > 2 ? 14 : 4;
  const geo = new THREE.TubeGeometry(curve, steps, 1, radial);
  const pos = geo.attributes.position;
  const v = new THREE.Vector3();
  for (let i = 0; i <= steps; i++) {
    const c = curve.getPointAt(i / steps);
    const r = THREE.MathUtils.lerp(r0, r1, i / steps);
    for (let k = 0; k <= radial; k++) {
      const n = i * (radial + 1) + k;
      v.fromBufferAttribute(pos, n).sub(c).multiplyScalar(r).add(c);
      pos.setXYZ(n, v.x, v.y, v.z);
    }
  }
  return geo;
}

export class Sculptor {
  private parts = new Map<PartName, { pivot: V3; list: THREE.BufferGeometry[] }>();
  private current!: { pivot: V3; list: THREE.BufferGeometry[] };

  /** Innentől ehhez a testrészhez adunk; a pivot az ízület helye. */
  part(name: PartName, pivot: V3) {
    // Meglévő részhez visszatérve a régi ízület marad.
    const old = this.parts.get(name);
    if (old) { this.current = old; return this; }
    this.current = { pivot, list: [] };
    this.parts.set(name, this.current);
    return this;
  }

  add(source: THREE.BufferGeometry, color: string, at: V3 = [0, 0, 0], { rot = [0, 0, 0], scale = [1, 1, 1] }: Opt = {}) {
    const geo = source.index ? source.toNonIndexed() : source;
    const p = this.current.pivot;
    geo.applyMatrix4(new THREE.Matrix4().compose(
      new THREE.Vector3(at[0] - p[0], at[1] - p[1], at[2] - p[2]),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot)),
      new THREE.Vector3(...scale)));
    const c = new THREE.Color(color);
    const n = geo.attributes.position.count;
    geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(Array.from({ length: n }, () => [c.r, c.g, c.b]).flat()), 3));
    // Az apró részek (szem, száj, gomb) nem kapnak körvonalat, mert elnyomná őket.
    geo.computeBoundingSphere();
    const edge = geo.boundingSphere!.radius < 0.1 ? 0 : 1;
    geo.setAttribute('edge', new THREE.BufferAttribute(new Float32Array(n).fill(edge), 1));
    geo.deleteAttribute('uv');
    this.current.list.push(geo);
    return this;
  }

  limb(from: V3, to: V3, r0: number, r1: number, color: string) {
    return this.add(tube([from, to], r0, r1), color).add(sphere(r0, 12), color, from).add(sphere(r1, 12), color, to);
  }

  finish(): Model {
    return new Map([...this.parts].map(([name, { pivot, list }]) => {
      const geo = mergeGeometries(list);
      geo.userData.shared = true;
      return [name, { pivot, geo }];
    }));
  }
}

/** Nagy, kifejező szemek, szemöldök és orr. */
export function face(s: Sculptor, y: number, z: number, iris: string, brow: string, heavy: boolean) {
  for (const k of [-1, 1]) {
    const x = k * 0.115;
    const h = heavy ? 0.72 : 1.25;
    s.add(sphere(0.068, 12), '#ffffff', [x, y, z], { scale: [1, h, 0.35] });
    s.add(sphere(0.046, 12), iris, [x * 0.95, y - 0.003, z + 0.018], { scale: [1, h, 0.35] });
    s.add(sphere(0.024, 10), '#150b18', [x * 0.95, y - 0.003, z + 0.033], { scale: [1, h, 0.35] });
    s.add(sphere(0.012, 8), '#ffffff', [x * 0.95 + 0.016, y + 0.03 * h, z + 0.042]);
    s.add(tube([[x - 0.075, y + (k < 0 ? 0.07 : 0.085) * h, z + 0.01], [x, y + 0.095 * h, z + 0.035], [x + 0.075, y + (k < 0 ? 0.085 : 0.07) * h, z + 0.01]], 0.011, 0.011, 6), '#2a1420');
    const inner = heavy ? -0.004 : 0.012;
    s.add(tube([[k * 0.045, y + 0.13 + inner, z + 0.03], [k * 0.12, y + 0.15, z + 0.03], [k * 0.19, y + 0.12, z - 0.02]], heavy ? 0.026 : 0.014, heavy ? 0.015 : 0.007, 6), brow);
  }
}

