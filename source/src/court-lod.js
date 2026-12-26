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
import { MeshoptSimplifier as MS } from 'meshoptimizer/simplifier';

const COURT = 6800, FAR = 2600;

export async function courtLevels(index, at) {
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
  const court = cut(new Uint32Array(index), COURT, .03);
  return [court, cut(court, FAR, .1)];
}
