/**
 * Sculpts the people in clay, once, into `models/clay.bin`. Run it again after changing a build or a shape:
 *
 *   node scripts/sculpt-people.mjs
 *
 * A body is a distance field of rounded shapes melted into each other, pressed with thumb marks, turned into triangles,
 * thinned to what the game needs and weighted to the joints it bends at.
 */
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';

const root = fileURLToPath(new URL('..', import.meta.url));
// Only to read the TypeScript the game shares with this script: nothing is served, watched or bundled ahead.
const vite = await createServer({ root, configFile: false, logLevel: 'error', server: { middlewareMode: true, hmr: false, watch: null }, optimizeDeps: { noDiscovery: true }, appType: 'custom' });
const { BUILDS, hipHeight } = await vite.ssrLoadModule('/src/lib/sea/rig.ts');
const { BIND, BONES, CLAY, FACE_AT, FRONT, HEAD_SCALE, KIND_OF, SCULPTED, UNIT } = await vite.ssrLoadModule('/src/components/login/sea/models/clayShape.ts');
await vite.close();

// ---------- Vectors and dice ----------

const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const mul = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const length = (a) => Math.hypot(a[0], a[1], a[2]);
const unit = (a) => mul(a, 1 / (length(a) || 1));

function dice(seed) {
  let state = seed * 9301 + 49297;
  return () => {
    state = (state * 9301 + 49297) % 233280;
    return state / 233280;
  };
}

const hash = (x, y, z) => {
  const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453;
  return s - Math.floor(s);
};
/** Smooth value noise, 0 to 1. */
function noise(x, y, z) {
  const [ix, iy, iz] = [Math.floor(x), Math.floor(y), Math.floor(z)];
  const ease = (t) => t * t * (3 - 2 * t);
  const [fx, fy, fz] = [ease(x - ix), ease(y - iy), ease(z - iz)];
  const mix = (a, b, t) => a + (b - a) * t;
  const at = (dx, dy, dz) => hash(ix + dx, iy + dy, iz + dz);
  return mix(mix(mix(at(0, 0, 0), at(1, 0, 0), fx), mix(at(0, 1, 0), at(1, 1, 0), fx), fy), mix(mix(at(0, 0, 1), at(1, 0, 1), fx), mix(at(0, 1, 1), at(1, 1, 1), fx), fy), fz);
}

// ---------- Shapes ----------

/** An ellipsoid turned `tilt` about x. */
function ellipsoid(centre, radii, tilt = 0) {
  const [c, s] = [Math.cos(tilt), Math.sin(tilt)];
  const reach = Math.max(...radii);
  const sdf = (p) => {
    const q = sub(p, centre);
    const local = [q[0], q[1] * c + q[2] * s, -q[1] * s + q[2] * c];
    const k0 = Math.hypot(local[0] / radii[0], local[1] / radii[1], local[2] / radii[2]);
    const k1 = Math.hypot(local[0] / radii[0] ** 2, local[1] / radii[1] ** 2, local[2] / radii[2] ** 2);
    return k1 === 0 ? -Math.min(...radii) : (k0 * (k0 - 1)) / k1;
  };
  return { sdf, min: sub(centre, [reach, reach, reach]), max: add(centre, [reach, reach, reach]) };
}

/** A limb from `a`, `from` thick, to `b`, `to` thick, with round ends. */
function cone(a, b, from, to) {
  const ba = sub(b, a);
  const l2 = dot(ba, ba);
  const rr = from - to;
  const a2 = l2 - rr * rr;
  const il2 = 1 / l2;
  const sdf = (p) => {
    const pa = sub(p, a);
    const y = dot(pa, ba);
    const z = y - l2;
    const x = sub(mul(pa, l2), mul(ba, y));
    const x2 = dot(x, x);
    const y2 = y * y * l2;
    const z2 = z * z * l2;
    const k = Math.sign(rr) * rr * rr * x2;
    if (Math.sign(z) * a2 * z2 > k) return Math.sqrt(x2 + z2) * il2 - to;
    if (Math.sign(y) * a2 * y2 < k) return Math.sqrt(x2 + y2) * il2 - from;
    return (Math.sqrt(x2 * a2 * il2) + y * rr) * il2 - from;
  };
  const reach = Math.max(from, to);
  return { sdf, min: [Math.min(a[0], b[0]) - reach, Math.min(a[1], b[1]) - reach, Math.min(a[2], b[2]) - reach], max: [Math.max(a[0], b[0]) + reach, Math.max(a[1], b[1]) + reach, Math.max(a[2], b[2]) + reach] };
}

/** Only what lies behind the plane through `at` facing `normal`, its edge rounded as clay is. */
const cut = (shape, at, normal) => {
  const n = unit(normal);
  return { ...shape, sdf: (p) => smax(shape.sdf(p), dot(sub(p, at), n), 0.014) };
};

const on = (bone, shape) => ({ ...shape, bone });

function smin(a, b, k) {
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.min(a, b) - h * h * k * 0.25;
}

const smax = (a, b, k) => -smin(-a, -b, k);

const melt = (shapes, p, k) => {
  let d = shapes[0].sdf(p);
  for (let i = 1; i < shapes.length; i += 1) d = smin(d, shapes[i].sdf(p), k);
  return d;
};

/**
 * One layer of clay: the trunk, and limbs each melted into the trunk but never into one another. `holes` are taken out
 * of it.
 */
function layer(clay, trunk, limbs, { holes = [], k = 0.04 } = {}) {
  const shapes = [...trunk, ...limbs.flat()];
  const sdf = (p) => {
    let d = Infinity;
    const body = trunk.length ? melt(trunk, p, k) : null;
    for (const limb of limbs) {
      const l = melt(limb, p, k * 0.6);
      d = Math.min(d, body === null ? l : smin(body, l, k * 0.7));
    }
    if (!limbs.length) d = body;
    for (const hole of holes) d = smax(d, -hole.sdf(p), 0.012);
    return d;
  };
  const min = [0, 1, 2].map((i) => Math.min(...shapes.map((shape) => shape.min[i])));
  const max = [0, 1, 2].map((i) => Math.max(...shapes.map((shape) => shape.max[i])));
  return { clay, shapes, sdf, min, max };
}

// ---------- Thumb marks ----------

/** Shallow ovals pressed here and there, and a little lumpiness everywhere. */
function pressed(sdf, marks, lumps, grain = 16) {
  return (p) => {
    let d = sdf(p);
    if (Math.abs(d) > 0.02) return d;
    for (const mark of marks) {
      const q = sub(p, mark.at);
      const a = dot(q, mark.long) / mark.length;
      const b = dot(q, mark.wide) / mark.width;
      const c = dot(q, mark.normal) / mark.width;
      const e = a * a + b * b + c * c;
      if (e < 1) d += mark.depth * (1 - e) ** 2;
    }
    return d + (noise(p[0] * grain, p[1] * grain, p[2] * grain) - 0.5) * lumps;
  };
}

function gradient(sdf, p) {
  const e = 0.0015;
  return unit([
    sdf([p[0] + e, p[1], p[2]]) - sdf([p[0] - e, p[1], p[2]]),
    sdf([p[0], p[1] + e, p[2]]) - sdf([p[0], p[1] - e, p[2]]),
    sdf([p[0], p[1], p[2] + e]) - sdf([p[0], p[1], p[2] - e]),
  ]);
}

function thumbMarks(vertices, sdf, count, random, keep = () => true) {
  const marks = [];
  for (let tries = 0; marks.length < count && tries < count * 40; tries += 1) {
    const at = vertices[Math.floor(random() * vertices.length)];
    if (!keep(at) || marks.some((mark) => length(sub(mark.at, at)) < 0.04)) continue;
    const normal = gradient(sdf, at);
    const any = Math.abs(normal[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
    const side = unit(cross(normal, any));
    const turn = random() * Math.PI;
    const long = unit(add(mul(side, Math.cos(turn)), mul(cross(normal, side), Math.sin(turn))));
    marks.push({ at, normal, long, wide: cross(normal, long), length: 0.026 + random() * 0.012, width: 0.017 + random() * 0.007, depth: 0.0045 + random() * 0.0025 });
  }
  return marks;
}

// ---------- From a field to triangles ----------

/** Naive surface nets: one vertex in each cell the surface crosses, a quad across each edge it crosses. */
function surface(sdf, min, max, h) {
  const origin = min.map((v) => v - h * 2);
  const n = [0, 1, 2].map((i) => Math.ceil((max[i] - min[i]) / h) + 5);
  const values = new Float32Array(n[0] * n[1] * n[2]);
  const index = (x, y, z) => x + n[0] * (y + n[1] * z);
  for (let z = 0; z < n[2]; z += 1) {
    for (let y = 0; y < n[1]; y += 1) {
      for (let x = 0; x < n[0]; x += 1) values[index(x, y, z)] = sdf([origin[0] + x * h, origin[1] + y * h, origin[2] + z * h]) || -1e-6;
    }
  }
  const vertices = [];
  const cell = new Int32Array(values.length).fill(-1);
  const corners = [0, 1, 2, 3, 4, 5, 6, 7].map((c) => [c & 1, (c >> 1) & 1, (c >> 2) & 1]);
  const edges = [];
  for (let a = 0; a < 8; a += 1) for (const bit of [1, 2, 4]) if (!(a & bit)) edges.push([a, a | bit]);
  for (let z = 0; z < n[2] - 1; z += 1) {
    for (let y = 0; y < n[1] - 1; y += 1) {
      for (let x = 0; x < n[0] - 1; x += 1) {
        const v = corners.map(([dx, dy, dz]) => values[index(x + dx, y + dy, z + dz)]);
        const sum = [0, 0, 0];
        let crossings = 0;
        for (const [a, b] of edges) {
          if (v[a] < 0 === v[b] < 0) continue;
          const t = v[a] / (v[a] - v[b]);
          for (let i = 0; i < 3; i += 1) sum[i] += corners[a][i] + (corners[b][i] - corners[a][i]) * t;
          crossings += 1;
        }
        if (!crossings) continue;
        cell[index(x, y, z)] = vertices.length;
        vertices.push([origin[0] + (x + sum[0] / crossings) * h, origin[1] + (y + sum[1] / crossings) * h, origin[2] + (z + sum[2] / crossings) * h]);
      }
    }
  }
  const triangles = [];
  for (let z = 1; z < n[2] - 1; z += 1) {
    for (let y = 1; y < n[1] - 1; y += 1) {
      for (let x = 1; x < n[0] - 1; x += 1) {
        const inside = values[index(x, y, z)] < 0;
        for (let axis = 0; axis < 3; axis += 1) {
          const next = [x, y, z];
          next[axis] += 1;
          if (next[axis] >= n[axis] || inside === values[index(...next)] < 0) continue;
          const [u, w] = [(axis + 1) % 3, (axis + 2) % 3];
          const quad = [
            [1, 1],
            [0, 1],
            [0, 0],
            [1, 0],
          ].map(([du, dw]) => {
            const at = [x, y, z];
            at[u] -= du;
            at[w] -= dw;
            return cell[index(...at)];
          });
          if (quad.includes(-1)) continue;
          if (!inside) quad.reverse();
          triangles.push([quad[0], quad[1], quad[2]], [quad[0], quad[2], quad[3]]);
        }
      }
    }
  }
  return { vertices, triangles };
}

// ---------- Fewer triangles ----------

/** Edge collapse by quadric error: the flat parts give up their triangles, the curves keep them. */
function thin({ vertices, triangles }, target) {
  const points = vertices.map((v) => [...v]);
  const faces = triangles.map((t) => [...t]);
  const around = points.map(() => new Set());
  const quadrics = points.map(() => new Float64Array(10));
  const normalOf = (a, b, c) => cross(sub(b, a), sub(c, a));
  faces.forEach((face, f) => {
    for (const v of face) around[v].add(f);
    const raw = normalOf(...face.map((v) => points[v]));
    const area = length(raw);
    if (area === 0) return;
    const [a, b, c] = mul(raw, 1 / area);
    const d = -dot([a, b, c], points[face[0]]);
    const q = [a * a, a * b, a * c, a * d, b * b, b * c, b * d, c * c, c * d, d * d];
    for (const v of face) for (let i = 0; i < 10; i += 1) quadrics[v][i] += q[i] * area;
  });
  const error = (q, [x, y, z]) => q[0] * x * x + 2 * q[1] * x * y + 2 * q[2] * x * z + 2 * q[3] * x + q[4] * y * y + 2 * q[5] * y * z + 2 * q[6] * y + q[7] * z * z + 2 * q[8] * z + q[9];
  const version = points.map(() => 0);
  const heap = [];
  const push = (item) => {
    heap.push(item);
    for (let i = heap.length - 1; i > 0; ) {
      const parent = (i - 1) >> 1;
      if (heap[parent].cost <= heap[i].cost) break;
      [heap[parent], heap[i]] = [heap[i], heap[parent]];
      i = parent;
    }
  };
  const pop = () => {
    const top = heap[0];
    const last = heap.pop();
    if (heap.length) {
      heap[0] = last;
      for (let i = 0; ; ) {
        let low = i;
        for (const child of [2 * i + 1, 2 * i + 2]) if (child < heap.length && heap[child].cost < heap[low].cost) low = child;
        if (low === i) break;
        [heap[low], heap[i]] = [heap[i], heap[low]];
        i = low;
      }
    }
    return top;
  };
  const consider = (a, b) => {
    const q = quadrics[a].map((v, i) => v + quadrics[b][i]);
    const middle = mul(add(points[a], points[b]), 0.5);
    let best = null;
    for (const at of [middle, points[a], points[b]]) {
      // A short edge costs a little more than a long one of the same error, so that triangles stay even.
      const cost = error(q, at) + length(sub(points[a], points[b])) ** 4 * 1e-2;
      if (!best || cost < best.cost) best = { cost, at };
    }
    push({ ...best, a, b, va: version[a], vb: version[b] });
  };
  const seen = new Set();
  for (const face of faces) {
    for (let i = 0; i < 3; i += 1) {
      const [a, b] = [face[i], face[(i + 1) % 3]].sort((x, y) => x - y);
      const key = a * points.length + b;
      if (!seen.has(key)) consider(a, b);
      seen.add(key);
    }
  }
  const dead = new Set();
  let left = faces.length;
  const neighbours = (v) => new Set([...around[v]].flatMap((f) => faces[f]).filter((other) => other !== v));
  while (left > target && heap.length) {
    const { a, b, at, va, vb } = pop();
    if (version[a] !== va || version[b] !== vb) continue;
    // Collapsing must not pinch the surface, nor fold a face over.
    const [na, nb] = [neighbours(a), neighbours(b)];
    if ([...na].filter((v) => nb.has(v)).length !== 2) continue;
    const folds = [...around[a], ...around[b]].some((f) => {
      const face = faces[f];
      if (face.includes(a) && face.includes(b)) return false;
      const before = normalOf(...face.map((v) => points[v]));
      const after = normalOf(...face.map((v) => (v === a || v === b ? at : points[v])));
      return dot(unit(before), unit(after)) < 0.3;
    });
    if (folds) continue;
    points[a] = at;
    for (let i = 0; i < 10; i += 1) quadrics[a][i] += quadrics[b][i];
    for (const f of [...around[b]]) {
      const face = faces[f];
      if (face.includes(a)) {
        for (const v of face) around[v].delete(f);
        dead.add(f);
        left -= 1;
      } else {
        face[face.indexOf(b)] = a;
        around[a].add(f);
      }
    }
    around[b].clear();
    version[b] += 1;
    version[a] += 1;
    for (const v of neighbours(a)) consider(a, v);
  }
  const kept = [];
  const map = new Map();
  const out = faces
    .filter((_, f) => !dead.has(f))
    .map((face) =>
      face.map((v) => {
        if (!map.has(v)) {
          map.set(v, kept.length);
          kept.push(points[v]);
        }
        return map.get(v);
      }),
    );
  return { vertices: kept, triangles: out };
}

/** A layer sculpted: marked, meshed, thinned, its vertices back on the surface with their normals. */
function sculpt({ sdf, min, max }, { cell, triangles, marks = 0, lumps = 0.003, grain, seed = 1, keep }) {
  const rough = surface(sdf, min, max, cell);
  const marked = pressed(sdf, thumbMarks(rough.vertices, sdf, marks, dice(seed), keep), lumps, grain);
  const thinned = thin(surface(marked, min, max, cell), triangles);
  const normals = [];
  const vertices = thinned.vertices.map((p) => {
    const normal = gradient(marked, p);
    normals.push(normal);
    return sub(p, mul(normal, Math.max(-cell, Math.min(cell, marked(p)))));
  });
  return { vertices, normals, triangles: thinned.triangles };
}

// ---------- Joints ----------

const KIN = { hips: ['spine', 'legL', 'legR'], spine: ['hips', 'neck', 'armL', 'armR'], neck: ['spine'], legL: ['hips', 'kneeL'], kneeL: ['legL'], legR: ['hips', 'kneeR'], kneeR: ['legR'], armL: ['spine', 'elbowL'], elbowL: ['armL'], armR: ['spine', 'elbowR'], elbowR: ['armR'] };

/** The two joints a vertex follows: the one whose shape it lies on, and a neighbour of that near enough to share it. */
function weigh(p, shapes) {
  const near = new Map();
  for (const shape of shapes) near.set(shape.bone, Math.min(near.get(shape.bone) ?? Infinity, shape.sdf(p)));
  const [first, d] = [...near].sort((a, b) => a[1] - b[1])[0];
  const second = [...near].filter(([bone]) => KIN[first].includes(bone)).sort((a, b) => a[1] - b[1])[0];
  const shoulder = [first, second?.[0]].some((bone) => bone === 'armL' || bone === 'armR') && [first, second?.[0]].includes('spine');
  const share = ([, other]) => Math.max(0, 1 - (other - d) / (shoulder ? 0.1 : 0.055)) ** 2;
  const w = second ? share(second) : 0;
  const mine = Math.round((255 * 1) / (1 + w));
  return { joints: [BONES.indexOf(first), BONES.indexOf(second?.[0] ?? first)], weights: [mine, 255 - mine] };
}

// ---------- Bodies ----------

/** Where the joints of a build are while it is sculpted: the limbs held out from it. */
function frame(kind) {
  const build = BUILDS[kind];
  const g = build.girth;
  const hipY = hipHeight(kind);
  const spineY = hipY + 0.05 * g;
  const neckY = spineY + build.torso + 0.05 * g;
  const out = (side, tilt) => [0, -Math.cos(tilt), side * Math.sin(tilt)];
  const arms = [-1, 1].map((side) => {
    const tag = side < 0 ? 'L' : 'R';
    const dir = out(side, BIND.arm);
    const shoulder = [0, spineY + 0.85 * build.torso, side * build.shoulder];
    const elbow = add(shoulder, mul(dir, build.upper));
    const hand = add(elbow, mul(dir, build.fore + 0.035 * g));
    return { side, tag, dir, shoulder, elbow, hand };
  });
  const legs = [-1, 1].map((side) => {
    const tag = side < 0 ? 'L' : 'R';
    const dir = out(side, BIND.leg);
    const hip = [0, hipY, side * build.hip];
    const knee = add(hip, mul(dir, build.thigh));
    const ankle = add(knee, mul(dir, build.shin));
    return { side, tag, dir, hip, knee, ankle };
  });
  return { build, g, hipY, spineY, neckY, t: build.torso, arms, legs };
}

/** A mitten of a hand with its thumb, `size` 1 a man's. */
function hand({ tag, dir, elbow, hand: at, side }, size) {
  const palm = add(at, mul(dir, 0.004));
  return [
    on(`elbow${tag}`, ellipsoid(palm, [0.05 * size, 0.072 * size, 0.038 * size], side * BIND.arm)),
    on(`elbow${tag}`, cone(add(palm, [0.028 * size, 0.022 * size, 0]), add(palm, [0.068 * size, -0.024 * size, -side * 0.006]), 0.022 * size, 0.019 * size)),
  ];
}

/** A man: him in a T-shirt with a small mark on the chest and shorts, or the fisherman in oilskin, trousers and boots. */
function manBody({ long = false } = {}) {
  const { build, hipY, spineY, neckY, t, arms, legs } = frame('father');
  const trunk = (grow) => [
    on('spine', ellipsoid([0, spineY + t * 0.68, 0], [0.118 + grow, 0.21 + grow, 0.174 + grow])),
    on('spine', cone([0, spineY + t * 0.83, -0.115], [0, spineY + t * 0.83, 0.115], 0.074 + grow, 0.074 + grow)),
    on('spine', ellipsoid([0.008, spineY + t * 0.28, 0], [0.114 + grow, 0.19 + grow, 0.152 + grow])),
  ];

  const skin = layer(
    'skin',
    [on('neck', cone([0, neckY - 0.09, 0], [0, neckY + 0.06, 0], 0.072, 0.064))],
    [
      // Under a long sleeve there is only the wrist: more of the arm would come through the cloth where it bends.
      ...arms.map((arm) => [
        ...(long ? [] : [on(`arm${arm.tag}`, cone(add(arm.shoulder, mul(arm.dir, build.upper * 0.42)), arm.elbow, 0.058, 0.052))]),
        on(`elbow${arm.tag}`, cone(long ? add(arm.elbow, mul(arm.dir, build.fore * 0.74)) : arm.elbow, add(arm.elbow, mul(arm.dir, build.fore * 0.96)), long ? 0.044 : 0.054, 0.04)),
        ...hand(arm, 1),
      ]),
      ...legs.map(({ tag, dir, hip, knee, ankle }) => [
        on(`leg${tag}`, cone(add(hip, mul(dir, build.thigh * 0.5)), knee, 0.08, 0.068)),
        on(`knee${tag}`, cone(knee, add(knee, mul(dir, build.shin * 0.3)), 0.068, 0.068)),
        on(`knee${tag}`, cone(add(knee, mul(dir, build.shin * 0.3)), ankle, 0.068, 0.05)),
      ]),
    ],
    { k: 0.03 },
  );

  const hem = hipY + 0.035;
  const shirt = layer(
    'shirt',
    [...trunk(0.008), on('hips', ellipsoid([0.006, hipY + 0.09, 0], [0.122, 0.11, 0.162]))].map((shape) => ({ ...cut(shape, [0, hem, 0], [0, -1, 0]), bone: shape.bone })),
    arms.map(({ tag, dir, shoulder }) => {
      if (long) {
        const elbow = add(shoulder, mul(dir, build.upper));
        return [on(`arm${tag}`, cone(shoulder, elbow, 0.082, 0.068)), on(`elbow${tag}`, cut(cone(elbow, add(elbow, mul(dir, build.fore)), 0.07, 0.058), add(elbow, mul(dir, build.fore * 0.86)), dir))];
      }
      const end = add(shoulder, mul(dir, build.upper * 0.58));
      return [on(`arm${tag}`, cut(cone(shoulder, add(end, mul(dir, 0.05)), 0.078, 0.065), end, dir))];
    }),
    { k: 0.05, holes: [cone([0.012, neckY - 0.07, 0], [0.012, neckY + 0.2, 0], 0.064, 0.064)] },
  );

  // The little mark over his heart, which is towards -z.
  const mark = layer('trim', [on('spine', ellipsoid([0.121, spineY + t * 0.71, -0.078], [0.012, 0.021, 0.03]))], []);

  const shorts = layer(
    'shorts',
    [on('hips', ellipsoid([0, hipY - 0.005, 0], [0.12, 0.118, 0.156]))].map((shape) => ({ ...cut(shape, [0, hipY + 0.07, 0], [0, 1, 0]), bone: shape.bone })),
    legs.map(({ tag, dir, hip, knee }) => {
      if (long) return [on(`leg${tag}`, cone(add(hip, mul(dir, 0.02)), knee, 0.102, 0.08)), on(`knee${tag}`, cone(knee, add(knee, mul(dir, build.shin * 0.72)), 0.082, 0.07))];
      const end = add(hip, mul(dir, build.thigh * 0.74));
      return [on(`leg${tag}`, cut(cone(add(hip, mul(dir, 0.02)), add(end, mul(dir, 0.08)), 0.102, 0.084), end, dir))];
    }),
    { k: 0.05 },
  );

  const shoe = layer(
    'shoe',
    [],
    legs.map(({ tag, dir, knee, ankle }) => [
      on(`knee${tag}`, cone(add(knee, mul(dir, build.shin * (long ? 0.66 : 0.9))), add(ankle, mul(dir, 0.01)), long ? 0.076 : 0.056, long ? 0.066 : 0.06)),
      on(`knee${tag}`, cut(cone(add(ankle, [-0.022, -0.006, 0]), add(ankle, [0.115, -0.016, 0]), 0.067, 0.059), [0, 0.004, 0], [0, -1, 0])),
    ]),
    { k: 0.03 },
  );

  return [
    { layer: skin, cell: 0.012, triangles: 4200, marks: 14, seed: 3 },
    { layer: shirt, cell: 0.012, triangles: 5200, marks: 26, seed: 5 },
    { layer: shorts, cell: 0.012, triangles: 2400, marks: 10, seed: 7 },
    { layer: shoe, cell: 0.008, triangles: 900, seed: 9 },
    ...(long ? [] : [{ layer: mark, cell: 0.005, triangles: 80, lumps: 0, seed: 17 }]),
  ];
}

/** A band of ribbon round whatever `under` is, `wide` across at height `y`, standing a little proud of it. */
function band(clay, under, y, wide, proud = 0.007) {
  return { clay, shapes: under.shapes, sdf: (p) => smax(under.sdf(p) - proud, Math.abs(p[1] - y) - wide / 2, 0.006), min: under.min, max: under.max };
}

/** Her: the bodice of a tipoy with its ribbon at the chest, sleeves to the elbow, and bare feet. */
function womanBody() {
  const { build, hipY, spineY, neckY, t, arms, legs } = frame('mother');

  const skin = layer(
    'skin',
    [on('neck', cone([0, neckY - 0.11, 0], [0, neckY + 0.06, 0], 0.062, 0.056))],
    [
      ...arms.map((arm) => [
        on(`arm${arm.tag}`, cone(add(arm.shoulder, mul(arm.dir, build.upper * 0.7)), arm.elbow, 0.046, 0.043)),
        on(`elbow${arm.tag}`, cone(arm.elbow, add(arm.elbow, mul(arm.dir, build.fore * 0.96)), 0.044, 0.031)),
        ...hand(arm, 0.82),
      ]),
      ...legs.map(({ tag, dir, hip, knee, ankle }) => [
        on(`leg${tag}`, cone(add(hip, mul(dir, build.thigh * 0.55)), knee, 0.064, 0.054)),
        on(`knee${tag}`, cone(knee, add(knee, mul(dir, build.shin * 0.3)), 0.053, 0.056)),
        on(`knee${tag}`, cone(add(knee, mul(dir, build.shin * 0.3)), ankle, 0.056, 0.038)),
        // A bare foot, with the toes pressed in.
        on(`knee${tag}`, cut(cone(add(ankle, [-0.012, -0.008, 0]), add(ankle, [0.095, -0.022, 0]), 0.045, 0.034), [0, 0.004, 0], [0, -1, 0])),
        ...[-0.022, 0, 0.022].map((z) => on(`knee${tag}`, ellipsoid(add(ankle, [0.118, -0.033, z]), [0.02, 0.015, 0.012]))),
      ]),
    ],
    { k: 0.028 },
  );

  const waist = hipY + 0.05;
  const bodiceTrunk = [
    on('spine', ellipsoid([0, spineY + t * 0.66, 0], [0.104, 0.19, 0.148])),
    on('spine', cone([0, spineY + t * 0.82, -0.092], [0, spineY + t * 0.82, 0.092], 0.064, 0.064)),
    on('spine', ellipsoid([0.035, spineY + t * 0.6, 0], [0.082, 0.078, 0.118])),
    on('spine', ellipsoid([0.006, spineY + t * 0.24, 0], [0.096, 0.17, 0.124])),
    on('hips', ellipsoid([0, hipY + 0.03, 0], [0.11, 0.1, 0.146])),
  ];
  const under = layer('shirt', bodiceTrunk, [], { k: 0.05, holes: [cone([0.03, neckY - 0.08, 0], [0.03, neckY + 0.2, 0], 0.06, 0.066)] });
  const bodice = layer(
    'shirt',
    bodiceTrunk,
    arms.map(({ tag, dir, shoulder }) => {
      const end = add(shoulder, mul(dir, build.upper * 0.82));
      return [on(`arm${tag}`, cut(cone(shoulder, add(end, mul(dir, 0.04)), 0.058, 0.05), end, dir))];
    }),
    { k: 0.05, holes: [cone([0.03, neckY - 0.08, 0], [0.03, neckY + 0.2, 0], 0.06, 0.066)] },
  );
  const chest = spineY + t * 0.73;
  const ribbons = [band('ribbon', under, chest, 0.038), band('trim', under, chest - 0.036, 0.016)];
  const cuffs = layer(
    'ribbon',
    [],
    arms.map(({ tag, dir, shoulder }) => {
      const at = add(shoulder, mul(dir, build.upper * 0.77));
      return [on(`arm${tag}`, cut(cut(cone(shoulder, add(shoulder, mul(dir, build.upper)), 0.064, 0.056), add(at, mul(dir, 0.022)), dir), at, mul(dir, -1)))];
    }),
  );

  return [
    { layer: skin, cell: 0.011, triangles: 5200, marks: 10, seed: 23 },
    { layer: { ...bodice, sdf: (p) => bodice.sdf(p) }, cell: 0.011, triangles: 4200, marks: 16, seed: 25, waist },
    { layer: ribbons[0], cell: 0.007, triangles: 700, lumps: 0, seed: 27 },
    { layer: ribbons[1], cell: 0.006, triangles: 500, lumps: 0, seed: 29 },
    { layer: cuffs, cell: 0.007, triangles: 320, lumps: 0, seed: 31 },
  ];
}

/** A skirt: its outline from the waist down as [height, radius], and the ribbons above its hem, in the metres of the joint it swings from. */
function skirt(profile, ribbons, { pleats = 13, seed = 33, triangles = 4600 } = {}) {
  const top = profile[0][0];
  const bottom = profile.at(-1)[0];
  const radius = (y) => {
    const i = Math.max(1, profile.findIndex(([at]) => y >= at));
    const [[y0, r0], [y1, r1]] = [profile[i - 1], profile[i === -1 ? profile.length - 1 : i]];
    return r0 + ((r1 - r0) * Math.max(0, Math.min(1, (y - y0) / (y1 - y0 || 1))));
  };
  const cloth = (thick) => (p) => {
    const [x, y, z] = [p[0] / 0.86, p[1], p[2] / 1.05];
    const pleat = 1 + 0.06 * Math.sin(Math.atan2(z, x) * pleats) * Math.min(1, Math.max(0, -y) * 3);
    const shell = Math.abs(Math.hypot(x, z) - radius(y) * Math.max(0.5, pleat)) * 0.86 - thick;
    return smax(shell, Math.max(y - top, bottom - y), 0.008);
  };
  const wide = Math.max(...profile.map(([, r]) => r)) * 1.2;
  const box = { min: [-wide, bottom - 0.02, -wide], max: [wide, top + 0.02, wide] };
  const plain = { sdf: cloth(0.013), ...box };
  const ribbon = (clay, y, wide) => ({ clay, sdf: (p) => smax(cloth(0.019)(p), Math.abs(p[1] - y) - wide / 2, 0.006), ...box });
  return [
    { layer: { clay: 'shirt', ...plain }, cell: 0.011, triangles, marks: 20, seed },
    ...ribbons.map(([clay, above, tall, count], i) => ({ layer: ribbon(clay, bottom + above, tall), cell: tall > 0.03 ? 0.008 : 0.007, triangles: count, lumps: 0, seed: seed + 2 + i * 2 })),
  ];
}

const TIPOY = () => skirt([[0.035, 0.116], [-0.12, 0.152], [-0.3, 0.2], [-0.5, 0.254], [-0.72, 0.3]], [['ribbon', 0.075, 0.05, 900], ['trim', 0.135, 0.022, 700]]);
const FROCK = () => skirt([[0.022, 0.08], [-0.05, 0.106], [-0.14, 0.14], [-0.235, 0.172]], [['trim', 0.03, 0.022, 500]], { pleats: 11, seed: 61, triangles: 2400 });

/** A girl of five: a frock with short sleeves, bare arms and legs, and little shoes. */
function girlBody() {
  const { build, hipY, spineY, neckY, t, arms, legs } = frame('twin');

  const skin = layer(
    'skin',
    [on('neck', cone([0, neckY - 0.07, 0], [0, neckY + 0.05, 0], 0.046, 0.043))],
    [
      ...arms.map((arm) => [
        on(`arm${arm.tag}`, cone(add(arm.shoulder, mul(arm.dir, build.upper * 0.45)), arm.elbow, 0.036, 0.032)),
        on(`elbow${arm.tag}`, cone(arm.elbow, add(arm.elbow, mul(arm.dir, build.fore * 0.96)), 0.033, 0.025)),
        ...hand(arm, 0.64),
      ]),
      ...legs.map(({ tag, dir, hip, knee, ankle }) => [
        on(`leg${tag}`, cone(add(hip, mul(dir, build.thigh * 0.45)), knee, 0.052, 0.04)),
        on(`knee${tag}`, cone(knee, add(knee, mul(dir, build.shin * 0.3)), 0.04, 0.043)),
        on(`knee${tag}`, cone(add(knee, mul(dir, build.shin * 0.3)), ankle, 0.043, 0.031)),
      ]),
    ],
    { k: 0.022 },
  );

  const hem = hipY + 0.01;
  const trunk = [
    on('spine', ellipsoid([0, spineY + t * 0.66, 0], [0.076, 0.128, 0.11])),
    on('spine', cone([0, spineY + t * 0.82, -0.07], [0, spineY + t * 0.82, 0.07], 0.048, 0.048)),
    on('spine', ellipsoid([0.006, spineY + t * 0.26, 0], [0.076, 0.12, 0.098])),
    on('hips', ellipsoid([0.004, hipY + 0.035, 0], [0.08, 0.075, 0.108])),
  ];
  const bodice = layer(
    'shirt',
    trunk.map((shape) => ({ ...cut(shape, [0, hem, 0], [0, -1, 0]), bone: shape.bone })),
    arms.map(({ tag, dir, shoulder }) => {
      const end = add(shoulder, mul(dir, build.upper * 0.55));
      return [on(`arm${tag}`, cut(cone(shoulder, add(end, mul(dir, 0.03)), 0.047, 0.04), end, dir))];
    }),
    { k: 0.035, holes: [cone([0.01, neckY - 0.05, 0], [0.01, neckY + 0.15, 0], 0.044, 0.046)] },
  );

  const shoe = layer(
    'shoe',
    [],
    legs.map(({ tag, dir, knee, ankle }) => [
      on(`knee${tag}`, cone(add(knee, mul(dir, build.shin * 0.92)), add(ankle, mul(dir, 0.006)), 0.035, 0.038)),
      on(`knee${tag}`, cut(cone(add(ankle, [-0.014, -0.004, 0]), add(ankle, [0.07, -0.01, 0]), 0.043, 0.039), [0, 0.004, 0], [0, -1, 0])),
    ]),
    { k: 0.022 },
  );

  return [
    { layer: skin, cell: 0.008, triangles: 3200, marks: 8, seed: 51 },
    { layer: bodice, cell: 0.008, triangles: 2800, marks: 12, seed: 53 },
    { layer: shoe, cell: 0.006, triangles: 600, seed: 55 },
  ];
}

// ---------- Heads ----------

/** What the two heads share: placing things in head radii, the face the features are laid on, and the eye sockets. */
function headKit(radius) {
  const H = radius;
  const C = [FACE_AT.centre.x * H, FACE_AT.centre.y * H, 0];
  const at = (x, y, z) => add(C, [x * H, y * H, z * H]);
  const round = (x, y, z) => [x * H, y * H, z * H];
  /** How far forward `plain` is at a height and across. */
  const forwardOf = (plain) => (y, z) => {
    let [low, high] = [C[0], C[0] + H * 1.6];
    for (let i = 0; i < 40; i += 1) {
      const middle = (low + high) / 2;
      if (plain([middle, C[1] + y * H, z * H]) < 0) low = middle;
      else high = middle;
    }
    return low;
  };
  /** The height field of `plain`, what the brows and mouth are laid on, and `face` with its eye sockets pressed in. */
  const features = (plain, face) => {
    const forward = forwardOf(plain);
    const front = [];
    const span = FRONT.to - FRONT.from;
    for (let row = 0; row < FRONT.rows; row += 1) {
      for (let col = 0; col < FRONT.cols; col += 1) front.push(Number(forward(FRONT.from + (span * row) / (FRONT.rows - 1), FRONT.from + (span * col) / (FRONT.cols - 1)).toFixed(4)));
    }
    const sockets = [-1, 1].map((side) => {
      const r = FACE_AT.eye.radius * H;
      const x = forward(FACE_AT.eye.y, side * FACE_AT.eye.z) + r * 0.45;
      return ellipsoid([x, C[1] + FACE_AT.eye.y * H, side * FACE_AT.eye.z * H], [r, r * 1.05, r * 1.05]);
    });
    const sdf = (p) => Math.max(face(p), ...sockets.map((socket) => -socket.sdf(p)));
    return { front, forward, layer: { clay: 'skin', sdf, min: at(-1.15, -1.2, -1.1), max: at(1.35, 1.15, 1.1) } };
  };
  // Carried by the tail joint, which stands at the back of the crown.
  const pivot = [-0.62 * H, 1.25 * H, 0];
  const fromPivot = (x, y, z) => sub(at(x, y, z), pivot);
  return { H, C, at, round, features, fromPivot };
}

/** His: narrow and long, clean-shaven, a straight nose, and ash-blond hair swept up over darker short sides. */
function manHead(radius) {
  const { H, C, at, round, features, fromPivot } = headKit(radius);
  const skull = [ellipsoid(C, round(0.91, 1.07, 0.86)), ellipsoid(at(0.16, -0.5, 0), round(0.7, 0.56, 0.65))];
  const chin = ellipsoid(at(0.56, -0.86, 0), round(0.24, 0.18, 0.27));
  const ears = [-1, 1].map((side) => ellipsoid(at(-0.08, -0.06, side * 0.87), round(0.14, 0.26, 0.11)));
  const nose = cone(at(0.82, 0.12, 0), at(0.99, -0.19, 0), 0.075 * H, 0.125 * H);
  const plain = (p) => smin(smin(melt(skull, p, H * 0.4), chin.sdf(p), H * 0.18), Math.min(...ears.map((ear) => ear.sdf(p))), H * 0.08);
  const { front, layer: skin } = features(plain, (p) => smin(plain(p), nose.sdf(p), H * 0.07));

  // Short sides and back, darker, the temples drawn back a little.
  const temples = [-1, 1].map((side) => ellipsoid(at(0.74, 0.74, side * 0.66), round(0.3, 0.2, 0.24)));
  const close = cut(ellipsoid(C, round(0.945, 1.09, 0.895)), at(0, 0.18, 0), [0.56, -1, 0]);
  const burns = [-1, 1].map((side) => ellipsoid(at(0.14, 0.02, side * 0.835), round(0.1, 0.24, 0.07)));
  const roots = {
    clay: 'roots',
    sdf: (p) => Math.max(smin(close.sdf(p), Math.min(...burns.map((burn) => burn.sdf(p))), H * 0.05), ...temples.map((temple) => -temple.sdf(p))),
    min: at(-1.15, -0.5, -1.1),
    max: at(1.1, 1.25, 1.1),
  };
  // On top, a little longer and lighter: lifted at the front and swept across, towards his left.
  const strands = [-0.5, -0.3, -0.1, 0.1, 0.3, 0.5].flatMap((z) => {
    const high = 1.07 - z * z * 0.55;
    const points = [at(0.7 - z * z * 0.45, 0.7 - z * z * 0.24, z + 0.16), at(0.56 - z * z * 0.4, high + 0.01, z - 0.02), at(0.06, high - 0.01, z - 0.18), at(-0.58, 0.82 - z * z * 0.3, z * 0.8 - 0.16)];
    const thick = [0.09, 0.14, 0.14, 0.08];
    return points.slice(1).map((to, i) => cone(points[i], to, thick[i] * H, thick[i + 1] * H));
  });
  // Blond to the very edge of the forehead, over the darker roots.
  const fringe = cut(cut(ellipsoid(C, round(0.958, 1.103, 0.9)), at(0, 0.36, 0), [0.42, -1, 0]), at(0.2, 0, 0), [-1, 0, 0]);
  const hair = { clay: 'hair', sdf: (p) => Math.max(smin(melt(strands, p, H * 0.09), fringe.sdf(p), H * 0.06), ...temples.map((temple) => -temple.sdf(p))), min: at(-1.1, 0.2, -1.1), max: at(1.2, 1.5, 1.1) };

  const nape = ellipsoid(fromPivot(-0.48, -0.1, 0), round(0.42, 0.44, 0.72));

  return {
    front,
    parts: [
      {
        name: 'head',
        // No thumb marks across the face, nor along his bare jaw.
        layers: [
          { layer: skin, cell: 0.008, triangles: 4200, marks: 8, lumps: 0.0018, seed: 11, keep: (p) => p[0] < C[0] + H * 0.45 && p[1] > C[1] - H * 0.5 },
        ],
      },
      {
        name: 'hair',
        layers: [
          { layer: roots, cell: 0.008, triangles: 1600, lumps: 0.003, grain: 90, seed: 41 },
          { layer: hair, cell: 0.007, triangles: 2800, marks: 4, lumps: 0.0015, seed: 13 },
        ],
      },
      { name: 'tail', layers: [{ layer: { clay: 'roots', sdf: nape.sdf, min: nape.min, max: nape.max }, cell: 0.009, triangles: 500, lumps: 0.003, grain: 90, seed: 15 }] },
    ],
  };
}

/** Hers: round, with full cheeks and a small nose, and long straight hair parted in the middle. */
function womanHead(radius) {
  const { H, C, at, round, features, fromPivot } = headKit(radius);
  const skull = [ellipsoid(C, round(0.92, 1.02, 0.94)), ellipsoid(at(0.14, -0.44, 0), round(0.68, 0.53, 0.74))];
  const cheeks = [-1, 1].map((side) => ellipsoid(at(0.46, -0.3, side * 0.46), round(0.36, 0.3, 0.32)));
  const chin = ellipsoid(at(0.52, -0.8, 0), round(0.2, 0.16, 0.24));
  const ears = [-1, 1].map((side) => ellipsoid(at(-0.08, -0.1, side * 0.9), round(0.12, 0.2, 0.09)));
  const nose = ellipsoid(at(0.93, -0.17, 0), round(0.17, 0.14, 0.17));
  const bridge = cone(at(0.82, 0.08, 0), at(0.94, -0.15, 0), 0.06 * H, 0.08 * H);
  const plain = (p) => smin(smin(smin(melt(skull, p, H * 0.4), Math.min(...cheeks.map((cheek) => cheek.sdf(p))), H * 0.3), chin.sdf(p), H * 0.2), Math.min(...ears.map((ear) => ear.sdf(p))), H * 0.08);
  const { front, layer: skin } = features(plain, (p) => smin(plain(p), smin(nose.sdf(p), bridge.sdf(p), H * 0.08), H * 0.08));

  /** A lock along some points, so thick at each. */
  const lock = (points, thick) => points.slice(1).map((to, i) => cone(points[i], to, thick[i] * H, thick[i + 1] * H));
  const cap = cut(ellipsoid(C, round(0.99, 1.12, 1.01)), at(0, 0.04, 0), [0.64, -1, 0]);
  // From the parting down each side of the face to the shoulders.
  const curtains = [-1, 1].flatMap((side) => [
    ...lock([at(0.56, 0.9, side * 0.14), at(0.56, 0.52, side * 0.68), at(0.34, -0.02, side * 0.92), at(0.3, -0.9, side * 0.96), at(0.52, -1.95, side * 0.8)], [0.14, 0.17, 0.2, 0.18, 0.08]),
    ...lock([at(0.2, 1.0, side * 0.3), at(0, 0.35, side * 0.92), at(-0.18, -0.6, side * 0.94), at(-0.2, -1.55, side * 0.72)], [0.2, 0.27, 0.24, 0.12]),
  ]);
  const parting = ellipsoid(at(0.1, 1.14, 0), round(1.0, 0.13, 0.035));
  const long = [cap, ...curtains];
  const hair = { clay: 'hair', sdf: (p) => smax(melt(long, p, H * 0.3), -parting.sdf(p), H * 0.05), min: at(-1.2, -2.2, -1.35), max: at(1.2, 1.4, 1.35) };

  // Down her back, straight and long: strands side by side, ending at slightly different lengths.
  const back = [-0.66, -0.4, -0.13, 0.13, 0.4, 0.66].flatMap((z, i) => {
    const end = -2.4 - (i % 3) * 0.16 + z * z * 0.6;
    return [cone(fromPivot(-0.56 + z * z * 0.3, 0.1, z * 0.95), fromPivot(-0.86 + z * z * 0.2, -0.8, z * 1.12), 0.3 * H, 0.25 * H), cone(fromPivot(-0.86 + z * z * 0.2, -0.8, z * 1.12), fromPivot(-0.76, end, z * 0.95), 0.25 * H, 0.1 * H)];
  });
  const tail = { clay: 'hair', sdf: (p) => melt(back, p, H * 0.14), min: fromPivot(-1.3, -2.85, -1.1), max: fromPivot(-0.1, 0.55, 1.1) };
  tail.min = fromPivot(-1.3, -3.2, -1.1);

  return {
    front,
    parts: [
      { name: 'head', layers: [{ layer: skin, cell: 0.008, triangles: 4200, marks: 8, lumps: 0.0016, seed: 43, keep: (p) => p[0] < C[0] + H * 0.45 }] },
      { name: 'hair', layers: [{ layer: hair, cell: 0.008, triangles: 3600, lumps: 0.0006, seed: 45 }] },
      { name: 'tail', layers: [{ layer: tail, cell: 0.009, triangles: 1400, lumps: 0.0006, seed: 47 }] },
    ],
  };
}

/** A girl's: round, with big cheeks and a button of a nose, a fringe, and her hair up in two buns. */
function girlHead(radius) {
  const { H, C, at, round, features, fromPivot } = headKit(radius);
  const skull = [ellipsoid(C, round(0.95, 1.0, 0.97)), ellipsoid(at(0.14, -0.38, 0), round(0.7, 0.52, 0.76))];
  const cheeks = [-1, 1].map((side) => ellipsoid(at(0.46, -0.32, side * 0.46), round(0.38, 0.3, 0.34)));
  const chin = ellipsoid(at(0.5, -0.74, 0), round(0.18, 0.14, 0.22));
  const ears = [-1, 1].map((side) => ellipsoid(at(-0.08, -0.12, side * 0.94), round(0.12, 0.2, 0.09)));
  const nose = ellipsoid(at(0.94, -0.19, 0), round(0.14, 0.12, 0.14));
  const plain = (p) => smin(smin(smin(melt(skull, p, H * 0.4), Math.min(...cheeks.map((cheek) => cheek.sdf(p))), H * 0.3), chin.sdf(p), H * 0.2), Math.min(...ears.map((ear) => ear.sdf(p))), H * 0.08);
  const { front, layer: skin } = features(plain, (p) => smin(plain(p), nose.sdf(p), H * 0.1));

  const cap = cut(ellipsoid(C, round(1.02, 1.09, 1.04)), at(0, 0.1, 0), [0.62, -1, 0]);
  // Cut straight across above the brows.
  const fringe = cut(cut(ellipsoid(C, round(1.03, 1.07, 1.01)), at(0, 0.6, 0), [0, -1, 0]), at(0.3, 0, 0), [-1, 0, 0]);
  const buns = [-1, 1].map((side) => ellipsoid(at(-0.34, 1.0, side * 0.72), round(0.44, 0.42, 0.44)));
  const hair = { clay: 'hair', sdf: (p) => smin(smin(cap.sdf(p), fringe.sdf(p), H * 0.1), Math.min(...buns.map((bun) => bun.sdf(p))), H * 0.06), min: at(-1.25, -0.5, -1.3), max: at(1.2, 1.55, 1.3) };
  // A tie round the foot of each bun, in her colour.
  const ties = [-1, 1].map((side) => {
    const centre = at(-0.3, 0.77, side * 0.6);
    const up = unit([-0.1, 0.62, side * 0.42]);
    return (p) => {
      const q = sub(p, centre);
      const along = dot(q, up);
      const across = length(sub(q, mul(up, along)));
      return Math.hypot(across - 0.3 * H, along) - 0.09 * H;
    };
  });
  const tie = { clay: 'trim', sdf: (p) => Math.min(...ties.map((each) => each(p))), min: at(-0.8, 0.4, -1.1), max: at(0.2, 1.15, 1.1) };

  const nape = ellipsoid(fromPivot(-0.5, -0.28, 0), round(0.45, 0.6, 0.82));

  return {
    front,
    parts: [
      { name: 'head', layers: [{ layer: skin, cell: 0.0075, triangles: 3600, marks: 6, lumps: 0.0014, seed: 63, keep: (p) => p[0] < C[0] + H * 0.45 && p[1] > C[1] - H * 0.4 }] },
      { name: 'hair', layers: [{ layer: hair, cell: 0.0075, triangles: 2600, marks: 4, lumps: 0.0014, seed: 65 }, { layer: tie, cell: 0.005, triangles: 320, lumps: 0, seed: 67 }] },
      { name: 'tail', layers: [{ layer: { clay: 'hair', sdf: nape.sdf, min: nape.min, max: nape.max }, cell: 0.008, triangles: 500, lumps: 0.0014, seed: 69 }] },
    ],
  };
}

/** The fisherman's: a big nose, grey round the back under his hat, and a full white beard. */
function oldHead(radius) {
  const { H, C, at, round, features, fromPivot } = headKit(radius);
  const skull = [ellipsoid(C, round(0.91, 1.05, 0.88)), ellipsoid(at(0.16, -0.5, 0), round(0.72, 0.56, 0.68))];
  const chin = ellipsoid(at(0.56, -0.84, 0), round(0.26, 0.2, 0.3));
  const ears = [-1, 1].map((side) => ellipsoid(at(-0.08, -0.06, side * 0.89), round(0.15, 0.28, 0.12)));
  const nose = cone(at(0.84, 0.1, 0), at(1.04, -0.2, 0), 0.09 * H, 0.17 * H);
  const plain = (p) => smin(smin(melt(skull, p, H * 0.4), chin.sdf(p), H * 0.18), Math.min(...ears.map((ear) => ear.sdf(p))), H * 0.08);
  const { front, forward, layer: skin } = features(plain, (p) => smin(plain(p), nose.sdf(p), H * 0.07));

  // Full over the jaw, chin and lip, up in front of the ears, and open where the mouth moves.
  const lips = ellipsoid([forward(FACE_AT.mouth.y, 0), C[1] + FACE_AT.mouth.y * H, 0], round(0.45, 0.14, 0.38));
  const line = (z) => (z < 0.3 ? -0.31 : z < 0.56 ? -0.31 - ((z - 0.3) / 0.26) * 0.24 : -0.55 + ((z - 0.56) / 0.3) * 0.6);
  const beard = {
    clay: 'beard',
    sdf: (p) => {
      const [x, y, z] = [(p[0] - C[0]) / H, (p[1] - C[1]) / H, Math.abs(p[2]) / H];
      return Math.max(plain(p) - (0.07 + 0.09 * Math.max(0, -y - 0.6)) * H, (y - line(z)) * H, (-0.02 - x) * H, -lips.sdf(p));
    },
    min: at(-0.2, -1.5, -1.1),
    max: at(1.3, 0.2, 1.1),
  };
  const sides = cut(cut(ellipsoid(C, round(0.95, 1.08, 0.93)), at(0, 0.5, 0), [0, 1, 0]), at(-0.05, 0.1, 0), [0.7, -1, 0]);
  const nape = ellipsoid(fromPivot(-0.48, -0.1, 0), round(0.42, 0.44, 0.74));

  return {
    front,
    parts: [
      { name: 'head', layers: [{ layer: skin, cell: 0.009, triangles: 3200, marks: 8, lumps: 0.0018, seed: 71, keep: (p) => p[0] < C[0] + H * 0.45 }, { layer: beard, cell: 0.007, triangles: 1800, lumps: 0.0045, grain: 110, seed: 73 }] },
      { name: 'hair', layers: [{ layer: { clay: 'roots', sdf: sides.sdf, min: at(-1.1, -0.5, -1.05), max: at(0.6, 0.6, 1.05) }, cell: 0.008, triangles: 900, lumps: 0.004, grain: 80, seed: 75 }] },
      { name: 'tail', layers: [{ layer: { clay: 'roots', sdf: nape.sdf, min: nape.min, max: nape.max }, cell: 0.01, triangles: 400, lumps: 0.004, grain: 80, seed: 77 }] },
    ],
  };
}

const FIGURES = {
  father: { body: manBody, head: manHead },
  mother: { body: womanBody, head: womanHead, extra: () => [{ name: 'skirt', layers: TIPOY() }] },
  twin: { body: girlBody, head: girlHead, extra: () => [{ name: 'skirt', layers: FROCK() }] },
  fisher: { body: () => manBody({ long: true }), head: oldHead },
};

// ---------- The file ----------

const people = {};
const chunks = [];
let offset = 0;
const store = (array) => {
  const at = offset;
  const bytes = Buffer.from(array.buffer);
  const pad = (4 - (bytes.length % 4)) % 4;
  chunks.push(bytes, Buffer.alloc(pad));
  offset += bytes.length + pad;
  return at;
};

function write(name, meshes, skinned) {
  const vertices = meshes.flatMap((m) => m.vertices);
  const normals = meshes.flatMap((m) => m.normals);
  let base = 0;
  const index = meshes.flatMap((m) => {
    const out = m.triangles.flat().map((v) => v + base);
    base += m.vertices.length;
    return out;
  });
  if (vertices.length > 65535) throw new Error(`${name}: too many vertices for a 16-bit index`);
  const at = {
    position: store(Int16Array.from(vertices.flat(), (v) => Math.round(v / UNIT))),
    normal: store(Int8Array.from(normals.flat(), (v) => Math.round(v * 127))),
    material: store(Uint8Array.from(meshes.flatMap((m) => m.vertices.map(() => CLAY.indexOf(m.clay))))),
    index: store(Uint16Array.from(index)),
  };
  if (skinned) {
    const weighed = meshes.flatMap((m) => m.vertices.map((p) => weigh(p, m.shapes)));
    at.joints = store(Uint8Array.from(weighed.flatMap((w) => w.joints)));
    at.weights = store(Uint8Array.from(weighed.flatMap((w) => w.weights)));
  }
  console.log(`  ${name}: ${vertices.length} vertices, ${index.length / 3} triangles`);
  return { name, vertices: vertices.length, indices: index.length, at };
}

const moulded = ({ layer: l, ...how }) => ({ ...sculpt(l, how), clay: l.clay, shapes: l.shapes });

for (const kind of SCULPTED) {
  console.log(kind);
  const build = BUILDS[KIND_OF[kind]];
  const figure = FIGURES[kind];
  const { front, parts } = figure.head(build.head * HEAD_SCALE[kind]);
  people[kind] = {
    build,
    bind: BIND,
    front,
    parts: [write('body', figure.body().map(moulded), true), ...[...parts, ...(figure.extra?.() ?? [])].map(({ name, layers }) => write(name, layers.map(moulded), false))],
  };
}

const header = Buffer.from(JSON.stringify({ people }));
const lead = Buffer.alloc(8);
lead.write('CLY1');
lead.writeUInt32LE(header.length, 4);
const file = Buffer.concat([lead, header, Buffer.alloc((4 - (header.length % 4)) % 4), ...chunks]);
writeFileSync(fileURLToPath(new URL('../src/components/login/sea/models/clay.bin', import.meta.url)), file);
console.log(`clay.bin: ${(file.length / 1024).toFixed(0)} KB`);
