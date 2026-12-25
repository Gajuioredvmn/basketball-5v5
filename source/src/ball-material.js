import * as THREE from 'three';
export function ballMaterial(cols) {
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.62, metalness: 0 }), ink = m.userData.ink = { value: 0 }; m.onBeforeCompile = s => { s.uniforms.uInk = ink; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vO;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvO = position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vO; uniform float uInk; float seam; float dots(vec3 p){ vec3 a = abs(p); vec2 q = a.x > a.y && a.x > a.z ? p.yz / a.x : a.y > a.z ? p.xz / a.y : p.xy / a.z; q *= 26.; q.x += .5 * floor(q.y); vec2 f = fract(q) - .5; return smoothstep(.42, .12, length(f)); }`).replace('#include <map_fragment>', `
      vec3 o = normalize(vO); float d = min(abs(o.y), abs(o.x)); d = min(d, abs(abs(o.z) - (.62 - .22 * o.y * o.y * 1.4))); float fw = fwidth(d) + .003; seam = 1. - smoothstep(.020 - fw, .020 + fw, d);
      ${cols ? `float sg = floor(mod(atan(o.x, o.z) / 6.2832 * 6. + 6., 3.)); vec3 c0 = sg < .5 ? ${V(cols[0])} : sg < 1.5 ? ${V(cols[1])} : ${V(cols[2])};` : 'vec3 c0 = vec3(.52, .165, .045);'}
      diffuseColor.rgb = mix(c0 * (.86 + .14 * dots(o)), vec3(.018, .014, .012), seam);`).replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(.6, .45, seam);').replace('#include <opaque_fragment>', '#include <opaque_fragment>\n if (uInk > .5) gl_FragColor.a = mix(.6, 1., step(.5, seam));'); }; m.customProgramCacheKey = () => 'ball' + (cols || ''); return m; }
const V = c => { const k = new THREE.Color(c); return `vec3(${k.r.toFixed(4)},${k.g.toFixed(4)},${k.b.toFixed(4)})`; };
