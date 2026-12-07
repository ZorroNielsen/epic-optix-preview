// Procedural night-vision objective lens + LiDAR-style point cloud "scan".
// The lens axis is local +Y (rear at -Y, glass at +Y).
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { MeshSurfaceSampler } from 'three/addons/math/MeshSurfaceSampler.js';

const Y_TOP = 1.08;
const Y_BOTTOM = -1.12;
const LENGTH = Y_TOP - Y_BOTTOM;

export function createLens(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.localClippingEnabled = true;

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;

  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 100);
  camera.position.set(0, 0, 9);

  const key = new THREE.DirectionalLight(0xffffff, 1.4);
  key.position.set(3, 4, 6);
  scene.add(key);
  const rim = new THREE.DirectionalLight(0xbfe3ff, 1.1);
  rim.position.set(-5, 2, -3);
  scene.add(rim);

  const poseGroup = new THREE.Group();
  scene.add(poseGroup);
  const root = new THREE.Group();
  root.rotation.x = Math.PI / 2; // lens axis -> towards camera
  poseGroup.add(root);

  // ---- clipping: solid lens is kept below the scan plane ----
  const clipLocal = new THREE.Plane(new THREE.Vector3(0, -1, 0), Y_TOP);
  const clip = new THREE.Plane();
  const clipping = [clip];

  // ---- materials ----
  const anodized = new THREE.MeshStandardMaterial({ color: 0x16181b, roughness: 0.48, metalness: 0.6, clippingPlanes: clipping });
  const knurlMat = new THREE.MeshStandardMaterial({ color: 0x1d2023, roughness: 0.66, metalness: 0.45, clippingPlanes: clipping });
  const innerMat = new THREE.MeshStandardMaterial({ color: 0x040507, roughness: 0.9, side: THREE.BackSide, clippingPlanes: clipping });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x10267a, roughness: 0.04, metalness: 0.2,
    clearcoat: 1, clearcoatRoughness: 0.02,
    iridescence: 1, iridescenceIOR: 1.9, iridescenceThicknessRange: [300, 560],
    envMapIntensity: 2.4, transparent: true, opacity: 0.86,
    clippingPlanes: clipping,
  });
  const innerGlassMat = new THREE.MeshPhysicalMaterial({
    color: 0x2a55e0, roughness: 0.12, metalness: 0.35,
    iridescence: 1, iridescenceIOR: 1.4, envMapIntensity: 1.6,
    clippingPlanes: clipping,
  });

  const sampleable = [];
  const add = (geo, mat, sample = true) => {
    const m = new THREE.Mesh(geo, mat);
    root.add(m);
    if (sample) sampleable.push(m);
    return m;
  };

  // ---- barrel (lathe profile, rear -> front) ----
  const p = [];
  const v = (r, y) => p.push(new THREE.Vector2(r, y));
  v(0.56, Y_BOTTOM); v(0.72, Y_BOTTOM);
  for (let y = Y_BOTTOM + 0.03, i = 0; y < -0.8; y += 0.035, i++) v(i % 2 ? 0.725 : 0.75, y); // thread
  v(0.72, -0.78); v(0.86, -0.76); v(0.87, -0.58); v(0.92, -0.55);
  v(0.92, -0.12); v(0.92, 0.52); v(0.985, 0.55);
  v(0.985, 0.86); v(1.045, 0.9); v(1.05, 0.98); v(0.99, 1.02); v(0.85, 1.02); v(0.82, 0.96); v(0.8, 0.94);
  add(new THREE.LatheGeometry(p, 160), anodized);

  // ---- knurled focus ring ----
  const knurl = new THREE.CylinderGeometry(1, 1, 0.6, 360, 8, true);
  const pos = knurl.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i), y = pos.getY(i);
    const a = Math.atan2(z, x);
    const ridge = Math.pow(0.5 + 0.5 * Math.cos(a * 72), 0.7);
    const edge = 1 - Math.pow(Math.abs(y) / 0.3, 8);
    const r = 0.975 + 0.04 * ridge * Math.max(edge, 0.25);
    pos.setXYZ(i, Math.cos(a) * r, y, Math.sin(a) * r);
  }
  knurl.computeVertexNormals();
  const ring = add(knurl, knurlMat);
  ring.position.y = 0.2;
  // ring end faces
  for (const y of [-0.1, 0.5]) {
    const cap = new THREE.LatheGeometry([new THREE.Vector2(0.92, y), new THREE.Vector2(0.985, y)], 160);
    add(cap, knurlMat);
  }

  // ---- engraved band (text around the front section) ----
  const band = new THREE.Mesh(
    new THREE.CylinderGeometry(0.988, 0.988, 0.18, 160, 1, true),
    new THREE.MeshBasicMaterial({ map: makeBandTexture(), transparent: true, clippingPlanes: clipping, depthWrite: false })
  );
  band.position.y = 0.71;
  root.add(band);
  const refreshBand = () => { band.material.map = makeBandTexture(); band.material.needsUpdate = true; };
  if (document.fonts) document.fonts.ready.then(refreshBand);

  // index mark
  const mark = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.12, 0.02), new THREE.MeshBasicMaterial({ color: 0x1f9be0, clippingPlanes: clipping }));
  mark.position.set(0, 0.585, 0.99);
  root.add(mark);

  // ---- interior + glass ----
  const inner = new THREE.CylinderGeometry(0.8, 0.8, 0.6, 96, 1, true);
  add(inner, innerMat, false).position.y = 0.64;
  add(capGeometry(0.6, 0.07), innerGlassMat, false).position.y = 0.62 + 0.07 - capR(0.6, 0.07);
  const glassH = 0.12;
  add(capGeometry(0.82, glassH), glassMat).position.y = 0.94 + glassH - capR(0.82, glassH);

  // ---- point cloud ----
  const isSmall = Math.min(window.innerWidth, window.innerHeight) < 700;
  const points = buildPointCloud(root, sampleable, isSmall ? 32000 : 70000);
  root.add(points);
  const pu = points.material.uniforms;

  // ---- state ----
  const cur = { x: 0, y: 0, s: 1, rx: 0, ry: 0, scan: 1, vis: 1 };
  let w = 1, h = 1;

  function resize() {
    // size to the canvas itself (full screen on desktop, a panel on phones)
    // a hidden or not-yet-laid-out view can report 0, which would make the aspect Infinity/NaN
    w = Math.max(1, canvas.clientWidth || window.innerWidth); h = Math.max(1, canvas.clientHeight || window.innerHeight);
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    pu.uSize.value = 2.1 * renderer.getPixelRatio() * camera.position.z;
  }
  resize();

  // target: {x,y,s,rx,ry,scan,vis}; extra: {mx,my,time,damp}
  function render(target, extra) {
    const k = extra.damp;
    for (const key of Object.keys(cur)) cur[key] += (target[key] - cur[key]) * k;

    if (cur.vis < 0.002) { renderer.clear(); return; }

    const hw = 2 * camera.position.z * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    const ww = hw * camera.aspect;
    const base = Math.min(hw * 0.5, ww * 0.62) / LENGTH;
    const ease = cur.vis * cur.vis * (3 - 2 * cur.vis);

    poseGroup.position.set(cur.x * ww / 2, cur.y * hw / 2 - (1 - ease) * 0.4, 0);
    poseGroup.scale.setScalar(Math.max(0.0001, base * cur.s * (0.85 + 0.15 * ease)));
    const idle = extra.still ? 0 : Math.sin(extra.time * 0.6) * 0.05;
    poseGroup.rotation.set(cur.rx + extra.my * 0.08 + idle * 0.5, cur.ry + extra.mx * 0.14 + idle, 0);

    const planeY = THREE.MathUtils.lerp(Y_TOP + 0.08, Y_BOTTOM - 0.08, cur.scan);
    clipLocal.constant = planeY;
    poseGroup.updateMatrixWorld(true);
    clip.copy(clipLocal).applyMatrix4(root.matrixWorld);

    pu.uPlane.value = planeY;
    pu.uTime.value = extra.time;
    pu.uVis.value = ease;

    const solid = ease;
    for (const m of [anodized, knurlMat, innerMat, innerGlassMat]) { m.transparent = solid < 0.999; m.opacity = solid; }
    glassMat.opacity = 0.86 * solid;
    band.material.opacity = solid;
    mark.material.transparent = true; mark.material.opacity = solid;

    renderer.render(scene, camera);
  }

  return { render, resize };
}

// ---------- helpers ----------
function capR(rc, h) { return (rc * rc + h * h) / (2 * h); }
function capGeometry(rc, h) {
  const R = capR(rc, h);
  return new THREE.SphereGeometry(R, 128, 24, 0, Math.PI * 2, 0, Math.asin(rc / R));
}

function makeBandTexture() {
  const c = document.createElement('canvas');
  c.width = 2048; c.height = 96;
  const g = c.getContext('2d');
  g.fillStyle = 'rgba(0,0,0,0)';
  g.fillRect(0, 0, c.width, c.height);
  g.font = '500 40px "Geist Mono", ui-monospace, Menlo, monospace';
  g.fillStyle = '#c9d0d4';
  g.textBaseline = 'middle';
  const text = 'EPIC OPTIX   ·   CQB50°   ·   50° FOV   ·   P45   ·   ';
  let x = 20;
  while (x < c.width) { g.fillText(text, x, 50); x += g.measureText(text).width; }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

function buildPointCloud(root, meshes, total) {
  root.updateMatrixWorld(true);
  const samplers = meshes.map((m) => {
    const mesh = new THREE.Mesh(m.geometry.index ? m.geometry.toNonIndexed() : m.geometry);
    const s = new MeshSurfaceSampler(mesh).build();
    const area = s.distribution[s.distribution.length - 1];
    return { s, area, matrix: m.matrix.clone() };
  });
  const sum = samplers.reduce((a, b) => a + b.area, 0);
  const positions = [];
  const rand = [];
  const tmp = new THREE.Vector3();
  for (const { s, area, matrix } of samplers) {
    const n = Math.round(total * area / sum);
    for (let i = 0; i < n; i++) {
      s.sample(tmp);
      tmp.applyMatrix4(matrix);
      positions.push(tmp.x, tmp.y, tmp.z);
      rand.push(Math.random());
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('aRand', new THREE.Float32BufferAttribute(rand, 1));

  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: {
      uPlane: { value: Y_TOP },
      uTime: { value: 0 },
      uSize: { value: 18 },
      uVis: { value: 1 },
      uInk: { value: new THREE.Color('#26313a') },
      uAccent: { value: new THREE.Color('#1f9be0') },
    },
    vertexShader: /* glsl */`
      uniform float uPlane, uTime, uSize, uVis;
      attribute float aRand;
      varying float vA;
      varying float vBand;
      void main() {
        vec3 p = position;
        float d = p.y - uPlane;
        float band = exp(-pow(d / 0.045, 2.0));
        p.xz *= 1.0 + band * 0.035;
        float show = smoothstep(-0.01, 0.04, d);
        float flicker = 0.72 + 0.28 * sin(uTime * 2.4 + aRand * 60.0);
        vA = show * (0.28 + 0.5 * aRand) * flicker * uVis;
        vBand = band * uVis;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_PointSize = uSize * (0.75 + 0.5 * aRand + band * 1.6) / -mv.z;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */`
      uniform vec3 uInk, uAccent;
      varying float vA;
      varying float vBand;
      void main() {
        vec2 c = gl_PointCoord - 0.5;
        if (dot(c, c) > 0.25) discard;
        float a = max(vA, vBand * 0.95);
        if (a < 0.01) discard;
        vec3 col = mix(uInk, uAccent, clamp(vBand * 1.4, 0.0, 1.0));
        gl_FragColor = vec4(col, a);
      }`,
  });
  const pts = new THREE.Points(geo, mat);
  pts.frustumCulled = false;
  return pts;
}
