import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
const r = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }); document.body.appendChild(r.domElement);
r.toneMapping = THREE.ACESFilmicToneMapping; r.outputColorSpace = THREE.SRGBColorSpace;
const scene = new THREE.Scene(); scene.background = new THREE.Color(0x9aa3ad);
scene.environment = new THREE.PMREMGenerator(r).fromScene(new RoomEnvironment(), 0.04).texture; scene.environmentIntensity = 0.6;
const sun = new THREE.DirectionalLight(0xffffff, 2.2); sun.position.set(2, 5, 4); scene.add(sun);
const cam = new THREE.PerspectiveCamera(30, 1, 0.05, 100);
const L = new GLTFLoader(), objs = {};
window.V = { THREE, scene, cam, r, objs,
  size(w, h) { r.setSize(w, h); cam.aspect = w / h; cam.updateProjectionMatrix(); },
  async load(name, url) { const g = await L.loadAsync(url); objs[name] = g; scene.add(g.scene); return Object.keys(g); },
  shot(px, py, pz, tx, ty, tz, fov = 30, q = 0.85) { cam.fov = fov; cam.updateProjectionMatrix(); cam.position.set(px, py, pz); cam.lookAt(tx, ty, tz); scene.updateMatrixWorld(true); r.render(scene, cam); return r.domElement.toDataURL('image/jpeg', q); } };
