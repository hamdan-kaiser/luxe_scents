import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import gsap from 'gsap';
import { clamp, mix, smoothstep, easeInOut, easeOut, TAU } from './math.js';
import { finishGlow } from '../story-config.js';

/*
  The real Luxé bottle (assets/3d/luxe-bottle.glb), assembled by scroll in Act 6 and kept on
  screen through the collection in Act 7. Materials and lighting follow reference/bottle-viewer.html.
  Every pose value is a function of story time T, so it scrubs both ways.
*/
const NECK_Y = 0.104;      // top of the bottle wall (where the oil stream enters)
const HEIGHT = 0.161;

// The transmissive oil makes three.js render the scene into an extra buffer the size of the canvas
// (half-float, 4x MSAA, with mipmaps): hundreds of MB on a retina screen. Half resolution is
// visually the same here (it only shows blurred velvet through the oil) and uses a quarter of that.
const TRANSMISSION_SCALE = 0.5;

export function createBottle(renderer, { oilColors, initialOil }) {
  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(0x0b0907, 0.45, 1.1);
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.02).texture;
  pmrem.dispose();

  const camera = new THREE.PerspectiveCamera(24, 1, 0.01, 10);
  const target = new THREE.Vector3();

  // Studio light like the reference: warm key front-left with soft shadows, neutral fill, warm rim behind.
  const mobile = window.innerWidth < 768;
  const key = new THREE.SpotLight(0xffe0b8, 3.2, 2.5, 0.24, 0.95, 1.2);
  key.position.set(-0.32, 0.34, 0.26); key.target.position.set(0, 0.06, 0);
  key.castShadow = true; key.shadow.mapSize.set(mobile ? 512 : 1024, mobile ? 512 : 1024);
  key.shadow.radius = 6; key.shadow.bias = -0.0004;
  const fill = new THREE.DirectionalLight(0xfff3e3, 0.5); fill.position.set(0.4, 0.15, 0.5);
  const rim = new THREE.SpotLight(0xffb060, 7, 2, 0.5, 0.9, 1.2);
  rim.position.set(0.18, 0.2, -0.35); rim.target.position.set(0, 0.07, 0);
  scene.add(key, key.target, fill, rim, rim.target);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.shadowMap.autoUpdate = false;   // only re-render the shadow when the pose changes

  scene.add(createVelvet());

  // Finishing glow (Act 6, once the cap is on): a soft golden halo just behind the bottle, which also
  // shows through the clear glass, and a warm pool of light on the velvet around its base.
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({
    map: haloTexture(), color: 0xffb35a, transparent: true, opacity: 0,
    blending: THREE.AdditiveBlending, depthWrite: false, fog: false,
  }));
  halo.scale.set(0.34, 0.34, 1);
  halo.position.set(0, 0.075, -0.045);
  halo.renderOrder = 0;
  const pool = new THREE.PointLight(0xffa84a, 0, 0.45, 2);
  pool.position.set(0, 0.006, -0.035);                  // behind and low: lights the velvet, not the label
  scene.add(halo, pool);

  // ---- model ----
  const root = new THREE.Group();          // whole bottle: spins with scroll
  const capGroup = new THREE.Group();      // Cap_Collar + Cap_Shoulder + Nozzle: screws on
  root.add(capGroup);
  scene.add(root);
  let oil = null, oilMat = null, label = null, labelMat = null, loaded = false;
  const sweep = { value: -1 };

  function build(gltf) {
    const meshes = [];
    gltf.scene.traverse((o) => { if (o.isMesh) meshes.push(o); });
    for (const o of meshes) {
      o.castShadow = true;
      const n = o.name, m = o.material;
      if (n.startsWith('Bottle')) {
        o.material = new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.04, transparent: true, opacity: 0.06, depthWrite: false,
          specularIntensity: 1, clearcoat: 1, clearcoatRoughness: 0.03, envMapIntensity: 2.2, side: THREE.DoubleSide });
        o.renderOrder = 5; o.castShadow = false;
        root.add(o);
      } else if (n.startsWith('Oil')) {
        oilMat = new THREE.MeshPhysicalMaterial({ roughness: 0.04, transmission: 1, thickness: 0.045, ior: 1.47,
          attenuationDistance: 0.025, envMapIntensity: 1, emissiveIntensity: 1 });
        o.material = oilMat; o.renderOrder = 1; oil = o;
        root.add(o);
      } else if (n.startsWith('Cap') || n.startsWith('Nozzle')) {
        const noz = n.startsWith('Nozzle');
        o.material = noz
          ? new THREE.MeshPhysicalMaterial({ color: 0xfdfcf8, roughness: 0.18, transparent: true, opacity: 0.62, depthWrite: false, emissive: 0x2c2a26,
              clearcoat: 1, clearcoatRoughness: 0.08, envMapIntensity: 1.6, side: THREE.DoubleSide })
          : new THREE.MeshPhysicalMaterial({ color: 0xf7f6f1, roughness: 0.3, transmission: 0.7, thickness: 0.005, ior: 1.49,
              attenuationColor: new THREE.Color(0xf3efe6), attenuationDistance: 0.015, clearcoat: 0.5, side: THREE.DoubleSide });
        o.renderOrder = 3;
        capGroup.add(o);
      } else if (n.startsWith('Label')) {
        if (m.map) m.map.colorSpace = THREE.SRGBColorSpace;
        m.envMapIntensity = 0.9; m.transparent = true; m.needsUpdate = true;
        o.renderOrder = 4; label = o; labelMat = m;
        addFoilSweep(m, sweep);
        root.add(o);
      }
    }
    applyOil();
    loaded = true;
  }

  function load(glbBuffer) {
    const loader = new GLTFLoader();
    return new Promise((resolve, reject) => {
      const done = (g) => { build(g); resolve(); };
      if (glbBuffer) loader.parse(glbBuffer, '', done, reject);
      else loader.load('3d/luxe-bottle.glb', done, undefined, reject);
    });
  }

  // ---- oil colour (tweened; attenuation distance tweened in log space so it feels even) ----
  const oilState = { r: 1, g: 0.72, b: 0.18, ld: Math.log(0.03) };
  let tweening = false;
  function applyOil() {
    if (!oilMat) return;
    const { r, g, b } = oilState;
    oilMat.color.setRGB(1, 1, 1);
    oilMat.attenuationColor.setRGB(r, g, b);
    oilMat.attenuationDistance = Math.exp(oilState.ld);
    oilMat.emissive.setRGB(r * 0.32, g * 0.22, b * 0.08);
  }
  function setOil(name, immediate = false) {
    const c = oilColors[name];
    if (!c || !c.attenuation) return;
    const to = { r: c.attenuation[0], g: c.attenuation[1], b: c.attenuation[2], ld: Math.log(c.distance) };
    if (immediate) { Object.assign(oilState, to); applyOil(); return; }
    tweening = true;
    gsap.to(oilState, { ...to, duration: 0.9, ease: 'power2.inOut', overwrite: true, onUpdate: applyOil,
      onComplete: () => { tweening = false; }, onInterrupt: () => { tweening = false; } });
  }
  setOil(initialOil, true);

  // ---- pose as a pure function of story time ----
  const pose = {};
  // Act 6 runs on the same clock as the particles (t = T - 6):
  //   0.00-0.20 the empty bottle rises   0.14-0.50 the pour fills it   0.55-0.63 the cap descends
  //   0.63-0.76 it screws on (2 turns)   0.74-0.84 the label arrives    0.84-0.95 gold sweep
  //   0.74-1.00 the camera eases to the three-quarter hero angle; Act 7 (7.00-7.12) moves it aside.
  function computePose(T, view, shift) {
    const k = clamp(T - 6);
    pose.rise = easeOut(smoothstep(0, 0.2, k));
    pose.fill = easeInOut(smoothstep(0.14, 0.5, k));
    const capDrop = smoothstep(0.55, 0.63, k), screw = smoothstep(0.63, 0.76, k);
    pose.capVisible = capDrop > 0;
    pose.capY = screw > 0 ? 0.03 * (1 - easeInOut(screw)) : mix(0.16, 0.03, easeOut(capDrop));
    pose.capRot = 2 * TAU * (1 - easeInOut(screw));  // two full turns while screwing down 3 cm
    pose.label = smoothstep(0.74, 0.84, k);
    pose.sweep = mix(-0.015, 0.066, smoothstep(0.84, 0.95, k));
    const hero = easeInOut(smoothstep(0.74, 1, k));
    pose.ry = mix(-1.5 * Math.PI, 0, easeInOut(k)) + Math.max(0, T - 7) * 0.9;
    pose.az = mix(0, 0.62, hero);
    pose.el = mix(0.05, 0.19, hero);
    pose.targetY = 0.076 + 0.24 * (1 - pose.rise);

    // screen layout: centred for the assembly, then aside (desktop) or on top (mobile) for the collection
    const move = easeInOut(clamp((T - 7) / 0.12));
    // tall tablets: pull the camera back (the vertical field of view is fixed) and give the copy room
    const tall = !view.mobile && view.aspect < 1.3 ? (1.3 / view.aspect) * 0.85 : 1;
    const a = view.mobile ? { fx: 0.5, fy: 0.3, d: 0.82 } : { fx: tall > 1 ? 0.64 : 0.5, fy: 0.5, d: mix(0.6, 0.52, hero) * Math.max(1, tall) };
    const b = view.mobile ? { fx: 0.5, fy: 0.24, d: 0.95 } : { fx: tall > 1 ? 0.22 : 0.27, fy: 0.53, d: 0.58 * Math.max(1, tall * 1.15) };
    pose.fx = mix(a.fx, b.fx, move);
    pose.fy = mix(a.fy, b.fy, move);
    pose.dist = mix(a.d, b.d, move);
    pose.shift = shift;               // after the stage unpins, the bottle scrolls away with the page
    return pose;
  }

  const v3 = new THREE.Vector3();
  const anchors = { neck: { x: 0, y: -2 }, center: { x: 0, y: -2 }, height: 0.5 };
  function project(y, A, out) {
    v3.set(0, y, 0).project(camera);
    out.x = v3.x * A; out.y = v3.y;
    return out;
  }

  function place(T, view, shift) {
    const p = computePose(Math.max(T, 6), view, shift);
    camera.fov = view.mobile ? 34 : 24;
    camera.aspect = view.aspect;
    target.set(0, p.targetY, 0);
    camera.position.set(
      target.x + p.dist * Math.sin(p.az) * Math.cos(p.el),
      target.y + p.dist * Math.sin(p.el),
      target.z + p.dist * Math.cos(p.az) * Math.cos(p.el));
    camera.lookAt(target);
    camera.setViewOffset(view.width, view.height, (0.5 - p.fx) * view.width, (0.5 - p.fy) * view.height + p.shift, view.width, view.height);
    camera.updateMatrixWorld();
    scene.fog.near = p.dist - 0.07; scene.fog.far = p.dist + 0.6;

    root.rotation.y = p.ry;
    if (oil) { oil.scale.y = Math.max(0.0001, p.fill); oil.visible = p.fill > 0.002; }
    capGroup.visible = p.capVisible;
    capGroup.position.y = p.capY;
    capGroup.rotation.y = p.capRot;
    if (label) {
      label.visible = p.label > 0.001;
      labelMat.opacity = p.label;
      label.position.y = 0.012 * (1 - easeOut(p.label));
    }
    sweep.value = p.sweep;
    // finishing glow: the oil lights up a little and the warm rim light swells once the cap is on
    const glow = finishGlow(T);
    if (oilMat) oilMat.emissiveIntensity = 1 + 0.7 * glow;
    rim.intensity = 7 * (1 + 0.3 * glow);
    halo.material.opacity = Math.min(1, glow * 1.15);
    halo.visible = glow > 0.001;
    halo.position.x = Math.sin(-p.az) * 0.045;          // keep the halo behind the bottle as the camera orbits
    halo.position.z = -Math.cos(p.az) * 0.045;
    pool.intensity = 0.3 * glow;

    // where the particles should aim: the neck (for the pour) and the bottle's middle (for the dust)
    project(NECK_Y, view.aspect, anchors.neck);
    project(0.08, view.aspect, anchors.center);
    const base = project(0, view.aspect, { x: 0, y: 0 }).y, top = project(HEIGHT, view.aspect, { x: 0, y: 0 }).y;
    anchors.height = Math.abs(top - base);
    return p;
  }

  let lastKey = '';
  const layer = {
    anchors,
    setOil,
    load,
    get loaded() { return loaded; },
    busy: () => tweening,                                 // the oil colour is changing: keep drawing
    visible: (T, shift, view) => loaded && T >= 5.97 && shift < view.height,
    // Called by the stage before the particles, only on frames that need drawing.
    render(r, T, time, view, shift) {
      if (T < 5) return;
      const p = place(T, view, shift);
      if (!layer.visible(T, shift, view)) return;
      const keyNow = `${T.toFixed(4)}|${view.width}x${view.height}`;
      if (keyNow !== lastKey) { r.shadowMap.needsUpdate = true; lastKey = keyNow; }
      // shrink only the transmission buffer (three.js sizes it from getDrawingBufferSize)
      const full = r.getDrawingBufferSize;
      r.getDrawingBufferSize = (target) => full.call(r, target).multiplyScalar(TRANSMISSION_SCALE).floor();
      try { r.render(scene, camera); } finally { r.getDrawingBufferSize = full; }
    },
  };
  return layer;
}

// A gold light sweep across the foil: a narrow diagonal band of emissive light on the label.
function addFoilSweep(material, sweep) {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uSweep = sweep;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vLocalPos;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvLocalPos = position;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vLocalPos;\nuniform float uSweep;')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        float band = exp(-pow((vLocalPos.x + vLocalPos.y * 0.6 - uSweep) / 0.0035, 2.0));
        totalEmissiveRadiance += vec3(1.0, 0.8, 0.45) * band * 2.2 * diffuseColor.rgb;`);
  };
}

// Radial gold falloff for the halo sprite.
function haloTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const x = c.getContext('2d');
  const g = x.createRadialGradient(128, 128, 0, 128, 128, 128);
  g.addColorStop(0, 'rgba(255,236,190,1)');
  g.addColorStop(0.18, 'rgba(255,200,120,0.75)');
  g.addColorStop(0.45, 'rgba(255,160,70,0.25)');
  g.addColorStop(1, 'rgba(255,140,40,0)');
  x.fillStyle = g; x.fillRect(0, 0, 256, 256);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// Black velvet: a draped sweep with soft folds and real sheen (from the reference viewer).
function createVelvet() {
  const c = document.createElement('canvas'); c.width = c.height = 512;
  const x = c.getContext('2d');
  const img = x.createImageData(512, 512);
  for (let i = 0; i < img.data.length; i += 4) { const v = 120 + Math.random() * 70; img.data[i] = img.data[i + 1] = img.data[i + 2] = v; img.data[i + 3] = 255; }
  x.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(c); tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(10, 10);
  // 2.2 m deep, shifted so the back sweep stays put and the front edge is never in shot (wide/tall screens)
  const geo = new THREE.PlaneGeometry(1.6, 2.2, 128, 150);
  geo.translate(0, -0.55, 0);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const px = p.getX(i), py = p.getY(i);
    const back = Math.max(0, py + 0.05);
    const fold = 0.006 * Math.sin(px * 22 + py * 9) + 0.004 * Math.sin(px * 41 - py * 17) + 0.003 * Math.sin(px * 9 + py * 31);
    p.setZ(i, fold * (0.4 + Math.min(1, Math.abs(py) * 3)) + back * back * 1.4);
  }
  geo.computeVertexNormals();
  const velvet = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: 0x080707, roughness: 1, bumpMap: tex, bumpScale: 0.4, envMapIntensity: 0.05 }));
  velvet.rotation.x = -Math.PI / 2; velvet.position.y = -0.001; velvet.receiveShadow = true;
  return velvet;
}
