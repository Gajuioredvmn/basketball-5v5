// Two extra levels of detail for the broadcast camera, made while loading.
//
// A player is some 230 pixels tall on a phone. The studio model has 40,000
// triangles and the next level 19,000, so one triangle covers about a pixel.
// GPUs shade pixels in blocks of four: with triangles that small nearly all
// of the work is thrown away, and the players cost four times the whole floor.
//   court: on screen during a match. The surface moves less than 3 mm.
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
  const h = hash(index, at.position.count), made = globalThis.__court;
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
  return [court, cut(court, FAR, .1)];
}
