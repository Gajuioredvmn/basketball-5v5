// Precomputed detail levels for the broadcast and player cameras.
//
// A player is some 230 pixels tall on a phone. The studio model has 40,000
// triangles and the next level 19,000, so one triangle covers about a pixel.
// GPUs shade pixels in blocks of four: with triangles that small nearly all
// of the work is thrown away, and the players cost four times the whole floor.
//   court: on screen during a match. Up to 7,200 triangles per athlete.
//   nearer match: keep the same fabric pass and draw call. Reuse the
//   calibrated leg rings, with a denser cut around the shoulders and elbow.
//   far:   the same player in the shadow map and in the floor reflection.
// Made from the studio model, not from the 19,000 one: that one cut across the
// hem and gave the shorts a torn edge.
// All three only select vertices of the studio model. Skinning, cloth offsets, faces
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

// Players: [court, optional upper body for closer play, far]. Crew, whose half model is small already: [far].
export async function courtLevels(name, index, at, crew, get) {
  // Bump the player recipe when the cut changes but the studio mesh does not.
  const h = (hash(index, at.position.count) ^ (crew ? 0 : 8)) >>> 0, made = globalThis.__court;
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
  const cut = (src, tris, error, locks=null) => MS.simplifyWithAttributes(src, at.position.array, 3, A, 8, weights, locks,
    Math.min(src.length, tris * 3), error, ['ErrorAbsolute'])[0];
  if (crew) return [cut(new Uint32Array(index), CREW, .1)];
  // Keep the short arc at the folded binding under each arm. Permit
  // regular simplification up the two sides and in the floor reflection.
  const keep=new Uint8Array(n),P=at.position.array;
  for(let i=0;i<n;i++){
    if(C[4*i]!==192 || C[4*i+2]!==176 || C[4*i+1]<160)continue;
    const y=P[3*i+1];
    if(Math.abs(P[3*i])>.098*y && Math.abs(P[3*i+2]+.0245*y)<.027*y)keep[i]=1;
  }
  const court = cut(new Uint32Array(index), COURT, .03, keep);
  const far = cut(court, FAR, .1);
  const [base,upper] = refineLimbs(index, court, at, A, weights);
  return upper ? [base,upper,far] : [base,far];
}

// Long, narrow faces on a bent elbow or calf make the silhouette hinge
// on just two points. Regularise only the connected skin and sock shells.
// The shells share their original allowance and 400 more triangles.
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
      if (i === undefined || --remaining < 0) return [court];
    } while (!locks[i]);
    collapse.set(start, i);
  }
  // The outside of the elbow rounds off as the joint closes. Give
  // changes of normal within the actual two-bone blend more weight
  // than equally small changes on a straight segment of the forearm.
  const blend = new Float32Array(n);
  const W = at.skinWeight.array, P = at.position.array;
  for (let i = 0; i < n; i++) {
    if (part(i) !== 0) continue;
    const a = J[4*i], b = J[4*i+1];
    const bend = (a === 7 && b === 8) || (a === 8 && b === 7) ||
                 (a === 11 && b === 12) || (a === 12 && b === 11);
    const mix = bend ? Math.min(W[4*i],W[4*i+1])/127 : 0;
    // The twist helpers also move with the forearm. Account for them
    // around the back of the elbow, where flexion exposes a longer arc.
    let forearm = 0;
    for (let j = 0; j < 4; j++) {
      const bone = J[4*i+j];
      if (bone === 8 || bone === 9 || bone === 12 || bone === 13 || bone === 22 || bone === 23)
        forearm += W[4*i+j]/255;
    }
    blend[i] = forearm;
    const extensor = (1-Math.abs(2*forearm-1))*Math.max(0,-attributes[8*i+2]);
    // Spend less of the normal budget on the chest under the shirt.
    const weight = .4 + .8*(C[4*i+3]/255) + 2.35*mix + 1.14*extensor;
    for (let j = 0; j < 3; j++) attributes[8*i+j] *= weight;
  }
  const shells = [[], [], []], budget = [262, 108, 30];
  for (let i = 0; i < index.length; i += 3) {
    const k = part(index[i]);
    // A future model could stitch across these regions. Never split a seam.
    if (k !== part(index[i+1]) || k !== part(index[i+2])) return [court];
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
  // Reserve enough samples on the upper body of players whose head
  // and kit take more of the fixed budget. No geometry is added at runtime.
  const available = (out.length-cursor)/3;
  const legs = legStrips(shells[1], P, n, false, 12);
  const socks = legStrips(shells[2], P, n, true, available < 1750 ? 12 : 16);
  const regular = legs && socks && available > (legs.length+socks.length)/3;
  if (regular) {
    out.set(legs,cursor);
    cursor += legs.length;
    out.set(socks,cursor);
    cursor += socks.length;
    budget[0] = (out.length-cursor)/3;
  }
  for (let k = 0; k < (regular ? 1 : shells.length); k++) {
    if (!shells[k].length) continue;
    const w = k === 0 ? [.29, .29, .29, ...weights.slice(3)] : weights;
    const [cut] = MS.simplifyWithAttributes(new Uint32Array(shells[k]), at.position.array, 3,
      attributes, 8, w, k === 0 ? locks : null, Math.min(shells[k].length, 3 * budget[k]), .05,
      ['ErrorAbsolute', 'Sparse', 'RegularizeLight']);
    if (cursor + cut.length > out.length) return [court];
    if (k === 0) roundArms(cut, shells[k], at, blend);
    out.set(cut, cursor);
    cursor += cut.length;
  }
  const base = out.slice(0,cursor);
  if (!regular) return [base];
  // Spend extra samples on the rounded head of the humerus and on
  // the fast-changing normals over the elbow. The neck retains the
  // exact same boundary at both broadcast distances.
  const [upper] = MS.simplifyWithAttributes(new Uint32Array(shells[0]), P, 3,
    attributes, 8, [.29,.29,.29,...weights.slice(3)], locks,
    Math.min(shells[0].length, 3300*3), .05, ['ErrorAbsolute','Sparse','RegularizeLight']);
  roundArms(upper,shells[0],at,blend);
  return [base,upper];
}

// The studio shins and socks are open tubes of samples. A generic collapse
// takes neighbouring points off different sides of successive rings. Those
// zigzags show up as holes along the sock edge during knee flexion.
// Follow connectivity from the lower border, so vertex IDs and triangle
// order are immaterial. Use only original points and their skin weights.
function legStrips(shell, P, n, sock, sides) {
  const width = sock ? 32 : 24;
  const height = sock ? 18 : shell.length === 2*24*14*6 ? 15 : 8;
  const adj = new Map(), edges = new Set();
  for (let t = 0; t < shell.length; t++) {
    const i = shell[t], j = shell[t%3 === 2 ? t-2 : t+1];
    if (!edges.delete(j*n+i)) edges.add(i*n+j);
    if (!adj.has(i)) adj.set(i, new Set());
    if (!adj.has(j)) adj.set(j, new Set());
    adj.get(i).add(j);
    adj.get(j).add(i);
  }
  // Leave an unfamiliar future model on the general simplification path.
  if (adj.size !== 2*width*height || edges.size !== 4*width) return;
  const rim = Array.from(edges, pair => Math.floor(pair/n)), out = [];
  const distance = (a,b) => (P[3*a]-P[3*b])**2 + (P[3*a+1]-P[3*b+1])**2 + (P[3*a+2]-P[3*b+2])**2;
  for (const side of [-1,1]) {
    const ends = rim.filter(i => P[3*i]*side > 0);
    if (ends.length !== 2*width) return;
    let row = ends.sort((i,j) => P[3*i+1]-P[3*j+1]).slice(0,width);
    const rows = [], done = new Set();
    for (let r = 0; r < height; r++) {
      if (row.length !== width) return;
      const x = row.reduce((v,i) => v+P[3*i],0)/width, z = row.reduce((v,i) => v+P[3*i+2],0)/width;
      const turn = Math.PI*2;
      const angle = i => (Math.atan2(P[3*i]-x, P[3*i+2]-z) + turn + Math.PI/width) % turn;
      rows.push(row.sort((i,j) => angle(i)-angle(j)));
      row.forEach(i => done.add(i));
      const next = new Set();
      for (const i of row) for (const j of adj.get(i)) if (!done.has(j)) next.add(j);
      row = [...next];
    }
    // Retain every knee bend ring, plus both sides of the rolled cuff.
    // Some short socks have a deep fold in the outer calf. Stay above
    // the fold and split each quad across its shorter diagonal.
    let last;
    const rowsToKeep = sock ? (sides>16 ? [0,2,3,5,7,9,10,11,12,14,15,16,17] : [0,3,9,12,16,17]) :
      height === 15 ? [0,2,4,6,8,10,12,14] : [0,1,2,3,4,5,6,7];
    // A column of long quads reads as a flat facet up the calf.
    // Interleave the two halves of the 24-sample knee rings and join
    // angular neighbours. Keep the sock's folded rim in phase.
    const stagger = !sock && height===15 && sides*2===width;
    let offset=0;
    for (const r of rowsToKeep) {
      const ring = Array.from({length:sides}, (_,j) => {
        const q = Math.round(j*width/sides)+offset;
        let k = r;
        if (sock && sides<=16 && r === 12) while (k < 14 && P[rows[k][q]*3+1] < P[rows[9][q]*3+1]+.027) k++;
        return rows[k][q];
      });
      if (last) for (let i = 0; i < sides; i++) {
        const j = (i+1)%sides;
        if (stagger ? offset===0 : distance(last[i],ring[j]) <= distance(last[j],ring[i]))
          out.push(last[i],last[j],ring[j], last[i],ring[j],ring[i]);
        else out.push(last[i],last[j],ring[i], last[j],ring[j],ring[i]);
      }
      last = ring;
      if (stagger) offset=1-offset;
    }
  }
  return out;
}

// A long diagonal up a curved forearm looks straight in the bind pose
// but cuts across the muscle after the arm twists. Shift whole triangle
// fans one studio edge at a time. Keep the existing topology, weights
// and triangle count. The game loads the result from court.bin.
function roundArms(cut, source, at, forearm) {
  const P = at.position.array, N = at.normal.array, C = at.aCl.array;
  const arm = i => C[4*i] === 64 && !C[4*i+1] && C[4*i+3] > 128;
  const corner = (i, n) => i-i%3+(i+n)%3;
  // Record every corner referring to the same vertex. Do not move
  // boundary vertices at the wrist, UV seams, or nonmanifold junctions.
  function incidence(index) {
    const around = new Map();
    for (let j = 0; j < index.length; j++) {
      const i = index[j];
      if (!arm(i)) continue;
      if (!around.has(i)) around.set(i, []);
      around.get(i).push(j);
    }
    for (const [i, fan] of around) {
      const ring = new Set();
      for (const j of fan) ring.add(index[corner(j,1)]);
      if (ring.size !== fan.length || fan.some(j => !ring.delete(index[corner(j,2)])))
        around.delete(i);
    }
    return around;
  }
  const full = incidence(source), fans = incidence(cut), used = new Set(cut);
  const cost = (i, fan) => {
    let sum = 0;
    for (const p of fan) {
      const a = cut[corner(p,1)], b = cut[corner(p,2)];
      const x = P[3*a]-P[3*i], y = P[3*a+1]-P[3*i+1], z = P[3*a+2]-P[3*i+2];
      const u = P[3*b]-P[3*i], v = P[3*b+1]-P[3*i+1], t = P[3*b+2]-P[3*i+2];
      const nx = N[4*i], ny = N[4*i+1], nz = N[4*i+2];
      const ax = y*t-z*v, ay = z*u-x*t, az = x*v-y*u;
      if (ax*nx+ay*ny+az*nz < .003 ||
          ax*N[4*a]+ay*N[4*a+1]+az*N[4*a+2] < .003 ||
          ax*N[4*b]+ay*N[4*b+1]+az*N[4*b+2] < .003) return Infinity;
      // Approximate the arc lost to each chord from the endpoint
      // normals. Prefer smaller triangles where elbow weights differ.
      const dx = (nx-N[4*a])/127, dy = (ny-N[4*a+1])/127, dz = (nz-N[4*a+2])/127;
      const chord = 16*(x*dx+y*dy+z*dz), angle = dx*dx+dy*dy+dz*dz;
      const length2 = 100*(x*x+y*y+z*z), bend = forearm[i]-forearm[a];
      sum += chord*chord + .1*(angle*angle + length2*length2) + 5*bend*bend*length2;
      if (length2 > .976) sum += 20*length2;
      if (angle > 1.93) sum += 20*angle;
    }
    return sum;
  };
  for (let pass = 0; pass < 4; pass++) {
    for (const fan of fans.values()) {
      const i = cut[fan[0]];
      if (!full.has(i)) continue;
      let score = cost(i,fan), best = i;
      for (const j of full.get(i)) {
        const a = source[corner(j,1)];
        if (!full.has(a) || used.has(a)) continue;
        const value = cost(a,fan);
        if (value < score) { best = a; score = value; }
      }
      if (best === i) continue;
      for (const j of fan) cut[j] = best;
      used.delete(i);
      used.add(best);
    }
  }
}

// Reuse the match kit down to the vertex IDs. No high-res cloth or
// hidden stitches become visible while a player approaches the lens.
// Only the new upper-body indices need to be stored in court.bin.
export function closerCourt(match,upper,source,at) {
  const kit=at.aCl.array,J=at.skinIndex.array;
  const sock=i=>kit[4*i]===124 && (J[4*i]===15 || J[4*i]===19);
  const kept=[],loft=[],sockMesh=[];
  for(let j=0;j<match.length;j+=3){
    if(kit[4*match[j]]!==64 && !sock(match[j]))kept.push(match[j],match[j+1],match[j+2]);
  }
  for(let j=0;j<source.length;j+=3){
    const k=4*source[j];
    if(sock(source[j]))sockMesh.push(source[j],source[j+1],source[j+2]);
    if(kit[k]===64 && J[k]>=14 && J[k]<=19)loft.push(source[j],source[j+1],source[j+2]);
  }
  // Packed-surface checks use raw attribute arrays. Resolve the same
  // vertex count there as on the live BufferAttribute.
  const n=at.position.array.length/3;
  const socks=legStrips(sockMesh,at.position.array,n,true,24)||sockMesh;
  const idx=new Uint32Array(kept.length+loft.length+upper.length+socks.length);
  idx.set(kept);
  idx.set(loft,kept.length);
  idx.set(upper,kept.length+loft.length);
  idx.set(socks,kept.length+loft.length+upper.length);
  return idx;
}
