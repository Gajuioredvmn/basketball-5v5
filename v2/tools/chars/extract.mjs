// 把綁好骨架的 GLB 拆成原始陣列（.bin＋.json）和貼圖，給後續處理
import { NodeIO } from '@gltf-transform/core'; import { ALL_EXTENSIONS } from '@gltf-transform/extensions'; import fs from 'fs';
const [, , src, out] = process.argv; const d = await new NodeIO().registerExtensions(ALL_EXTENSIONS).read(src); const r = d.getRoot();
const prim = r.listMeshes()[0].listPrimitives()[0]; const get = k => prim.getAttribute(k)?.getArray(); fs.mkdirSync(out, { recursive: true });
const meta = { n: prim.getAttribute('POSITION').getCount(), t: prim.getIndices().getCount() };
const w = (n, a, T) => fs.writeFileSync(`${out}/${n}.bin`, Buffer.from(new T(a).buffer));
w('pos', get('POSITION'), Float32Array); w('nor', get('NORMAL'), Float32Array); w('uv', get('TEXCOORD_0'), Float32Array); w('idx', prim.getIndices().getArray(), Uint32Array);
const skin = r.listSkins()[0];
if (skin) { w('jnt', get('JOINTS_0'), Uint32Array); const wa = prim.getAttribute('WEIGHTS_0'); const wt = new Float32Array(wa.getCount() * 4), el = []; for (let i = 0; i < wa.getCount(); i++) { wa.getElement(i, el); wt.set(el, i * 4); } w('wgt', wt, Float32Array);
  meta.joints = skin.listJoints().map(j => j.getName()); meta.ibm = Array.from(skin.getInverseBindMatrices().getArray()); }
const m = prim.getMaterial(); const sv = (t, n) => { if (t) { const e = t.getMimeType().split('/')[1]; fs.writeFileSync(`${out}/${n}.${e}`, t.getImage()); meta[n] = `${n}.${e}`; } };
sv(m.getBaseColorTexture(), 'base'); sv(m.getNormalTexture(), 'normal'); sv(m.getMetallicRoughnessTexture(), 'mr'); fs.writeFileSync(`${out}/meta.json`, JSON.stringify(meta)); console.log(out, meta.n, meta.t / 3, meta.base, meta.normal, meta.mr);
