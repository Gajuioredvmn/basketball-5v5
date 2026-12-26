// Fewer draw calls: parts that never move on their own and share one material
// become one mesh. A hoop is some fifty small boxes, and each was submitted three
// times a frame (picture, reflection, shadow).
import * as THREE from 'three';

const plain = o => o.isMesh && !o.isSkinnedMesh && !o.isInstancedMesh && !o.children.length && o.visible
  && !Array.isArray(o.material) && !o.material.transparent && o.geometry.index
  && !Object.keys(o.geometry.morphAttributes).length;

// Join the direct children of `parent` in `list`; returns the list as it is now.
// The parent keeps its own transform, so the rim still bends as one piece.
export function join(parent, list = parent.children.slice()) {
  const sets = new Map(), out = [];
  for (const o of list) {
    if (!plain(o)) { out.push(o); continue; }
    const names = Object.keys(o.geometry.attributes).sort().join();
    const key = [o.material.uuid, o.castShadow, o.receiveShadow, o.layers.mask, o.renderOrder, o.frustumCulled, names].join('|');
    sets.has(key) ? sets.get(key).push(o) : sets.set(key, [o]);
  }
  for (const set of sets.values()) {
    if (set.length < 2) { out.push(set[0]); continue; }
    const first = set[0], names = Object.keys(first.geometry.attributes), data = {}, index = [];
    for (const n of names) data[n] = [];
    let base = 0;
    for (const o of set) {
      o.updateMatrix();
      const g = o.geometry.clone().applyMatrix4(o.matrix);
      for (const n of names) for (const v of g.attributes[n].array) data[n].push(v);
      for (const i of g.index.array) index.push(base + i);
      base += g.attributes.position.count;
      parent.remove(o); g.dispose(); o.geometry.dispose();
    }
    const g = new THREE.BufferGeometry();
    for (const n of names) g.setAttribute(n, new THREE.Float32BufferAttribute(data[n], first.geometry.attributes[n].itemSize));
    g.setIndex(index);
    const m = new THREE.Mesh(g, first.material);
    m.castShadow = first.castShadow; m.receiveShadow = first.receiveShadow;
    m.layers.mask = first.layers.mask; m.renderOrder = first.renderOrder; m.frustumCulled = first.frustumCulled;
    parent.add(m); out.push(m);
  }
  return out;
}
