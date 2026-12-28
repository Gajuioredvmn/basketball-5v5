// Two extra levels of detail for the broadcast camera, made while loading.
//
// A player is some 230 pixels tall on a phone. The studio model has 40,000
// triangles and the next level 19,000, so one triangle covers about a pixel.
// GPUs shade pixels in blocks of four: with triangles that small nearly all
// of the work is thrown away, and the players cost four times the whole floor.
//   court: on screen during a match. Up to 7,200 triangles per athlete.
//   far:   the same player in the shadow map and in the floor reflection.
// Made from the studio model, not from the 19,000 one: that one cut across the
// hem and gave the shorts a torn edge.
// Both only select vertices of the studio model. Skinning, cloth offsets, faces
// and uniforms therefore need no data of their own.
//
// Cutting twenty players takes a second on a desktop and longer on a phone, so
// the result is stored in assets/court.bin (python test/court_lod.py --make).
// Each entry carries a hash of the index it was cut from. After a change to a
// model, its hands or its kit the hash no longer fits and the level is cut here
// instead: slower to load, never wrong.
import { MeshoptSimplifier as MS } from 'meshoptimizer/simplifier';
import { inflateSync } from 'fflate';
import { MeshoptDecoder as MD } from './meshopt.js';

const COURT = 6800, FAR = 2600, CREW = 1100;
let file = null;
const read = async get => {
  try {
    const b = await get('court.bin'), n = new DataView(b).getUint32(0, true);
    return { dir: JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, n))), data: inflateSync(new Uint8Array(b, 4 + n)) };
  } catch (e) { return null; }
};
const hash = (index, n) => { let h = 2166136261 ^ n; for (let i = 0; i < index.length; i++) h = Math.imul(h ^ index[i], 16777619); return h >>> 0; };

// Players: [court, far]. Crew, whose half model is small already: [far].
export async function courtLevels(name, index, at, crew, get) {
  // Bump the player recipe when the cut changes but the studio mesh does not.
  const h = (hash(index, at.position.count) ^ (crew ? 0 : 1)) >>> 0, made = globalThis.__court;
  const f = made ? null : await (file ||= read(get)), e = f?.dir[name];
  if (e && e.h === h) return e.at.map(([from, size, count]) => {
    const u = new Uint8Array(count * 4); MD.decodeIndexBuffer(u, count, 4, f.data.subarray(from, from + size)); return new Uint32Array(u.buffer);
  });
  const levels = await cutLevels(index, at, crew);
  if (made) made[name] = { h, levels };
  else (globalThis.__courtMissed ||= []).push(name);
  return levels;
}
async function cutLevels(index, at, crew) {
  await MS.ready;
  const n = at.position.count, N = at.normal.array, C = at.aCl.array, U = at.uv.array;
  // Shape first; then normals (shading), the kind of surface (skin, tape,
  // cloth: colours are chosen by it), trim and print position.
  const A = new Float32Array(n * 8);
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < 3; j++) A[i*8+j] = N[i*4+j] / 127;
    A[i*8+3] = C[i*4] / 255;
    A[i*8+4] = C[i*4+1] / 255;
    A[i*8+5] = C[i*4+2] / 255;
    A[i*8+6] = U[i*2] / 65535;
    A[i*8+7] = U[i*2+1] / 65535;
  }
  const weights = [.35, .35, .35, 1.5, .4, .3, .5, .5];
  const cut = (src, tris, error) => MS.simplifyWithAttributes(src, at.position.array, 3, A, 8, weights, null,
    Math.min(src.length, tris * 3), error, ['ErrorAbsolute'])[0];
  if (crew) return [cut(new Uint32Array(index), CREW, .1)];
  const court = cut(new Uint32Array(index), COURT, .03);
  const far = cut(court, FAR, .1);
  return [refineLimbs(index, court, at, A, weights), far];
}

// Long, narrow faces on a bent elbow or calf make the silhouette hinge
// on just two points. Regularise only the connected skin and sock shells.
// Each uses its share of the original cut plus a small fixed allowance.
// Retain the exact face, hand, tape, shoe, kit and shadow triangles.
function refineLimbs(index, court, at, attributes, weights) {
  const C = at.aCl.array, J = at.skinIndex.array;
  const part = i => {
    const skin = C[i*4], bone = J[i*4];
    if (skin === 64) return bone >= 14 && bone <= 19 ? 1 : 0;
    if (skin === 124 && (bone === 15 || bone === 19)) return 2;
    return -1;
  };
  // Use the same neck cut as the original head. Collapse omitted ring
  // points before decimation and lock every retained neck vertex.
  const locks = new Uint8Array(at.position.count);
  const seam = i => C[i*4] === 64 && C[i*4+1] > 0;
  for (const i of court) if (seam(i)) locks[i] = 1;
  const border = new Set(), n = locks.length;
  for (let i = 0; i < index.length; i += 3) {
    if (C[index[i]*4] !== 64) continue;
    for (let j = 0; j < 3; j++) {
      const a = index[i+j], b = index[i+(j+1)%3];
      if (seam(a) && seam(b) && !border.delete(b*n+a)) border.add(a*n+b);
    }
  }
  const next = new Map(), collapse = new Map();
  for (const edge of border) next.set(Math.floor(edge/n), edge%n);
  for (const start of next.keys()) if (!locks[start]) {
    let i = start, remaining = next.size;
    do {
      i = next.get(i);
      if (i === undefined || --remaining < 0) return court;
    } while (!locks[i]);
    collapse.set(start, i);
  }
  // The outside of the elbow rounds off as the joint closes. Give
  // changes of normal within the actual two-bone blend more weight
  // than equally small changes on a straight segment of the forearm.
  const W = at.skinWeight.array;
  for (let i = 0; i < n; i++) {
    if (C[4*i] !== 64) continue;
    const a = J[4*i], b = J[4*i+1];
    if (!((a === 7 && b === 8) || (a === 8 && b === 7) ||
          (a === 11 && b === 12) || (a === 12 && b === 11))) continue;
    const weight = 1 + 1.7 * Math.min(W[4*i], W[4*i+1]) / 127;
    for (let j = 0; j < 3; j++) attributes[8*i+j] *= weight;
  }
  const shells = [[], [], []], budget = [262, 108, 30];
  for (let i = 0; i < index.length; i += 3) {
    const k = part(index[i]);
    // A future model could stitch across these regions. Never split a seam.
    if (k !== part(index[i+1]) || k !== part(index[i+2])) return court;
    if (k < 0) continue;
    const a = collapse.get(index[i]) ?? index[i];
    const b = collapse.get(index[i+1]) ?? index[i+1];
    const c = collapse.get(index[i+2]) ?? index[i+2];
    if (a !== b && b !== c && c !== a) shells[k].push(a, b, c);
  }
  const out = new Uint32Array(court.length + 3 * (budget[0] + budget[1] + budget[2]));
  let cursor = 0;
  for (let i = 0; i < court.length; i += 3) {
    const k = part(court[i]);
    if (k >= 0) budget[k]++;
    else {
      out[cursor++] = court[i];
      out[cursor++] = court[i+1];
      out[cursor++] = court[i+2];
    }
  }
  for (let k = 0; k < shells.length; k++) {
    if (!shells[k].length) continue;
    const w = k === 2 ? [.2, .2, .2, ...weights.slice(3)] : weights;
    const [cut] = MS.simplifyWithAttributes(new Uint32Array(shells[k]), at.position.array, 3,
      attributes, 8, w, k === 0 ? locks : null, Math.min(shells[k].length, 3 * budget[k]), .05,
      ['ErrorAbsolute', 'Sparse', 'RegularizeLight']);
    if (cursor + cut.length > out.length) return court;
    out.set(cut, cursor);
    cursor += cut.length;
  }
  return out.slice(0, cursor);
}
