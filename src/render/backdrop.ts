import * as THREE from "three";
import { createRng, type Rng } from "../core";

/**
 * The view past the edge of the loaded world for photo mode: a sky with a sun and a scatter of clouds. It is
 * drawn first, centred on the camera and scaled to sit just inside the far plane, so it never parallaxes. Its colours are its own (it takes no light and no fog); the ground's haze meets
 * it at the horizon because both end in `haze`.
 */
export interface Backdrop {
  readonly root: THREE.Group;
  /** Keeps the backdrop centred on the camera and inside its far plane. */
  update(camera: THREE.Camera, far: number, dt: number): void;
}

/** Everything is built at this radius, then scaled to the camera. */
const BASE = 100;
/** Where the sun sits in the sky: the same side as the game's light, but low enough to be seen. */
const SUN_AZIMUTH = Math.atan2(11, -14);
const SUN_ELEVATION = THREE.MathUtils.degToRad(22);
const SUN_DIR = new THREE.Vector3(
  Math.cos(SUN_ELEVATION) * Math.cos(SUN_AZIMUTH),
  Math.sin(SUN_ELEVATION),
  Math.cos(SUN_ELEVATION) * Math.sin(SUN_AZIMUTH),
);

const TAU = Math.PI * 2;

function buildSky(haze: THREE.Color): THREE.Mesh {
  const srgb = haze.clone().convertLinearToSRGB();
  const material = new THREE.ShaderMaterial({
    side: THREE.BackSide, fog: false, depthTest: false, depthWrite: false,
    uniforms: { uHaze: { value: new THREE.Vector3(srgb.r, srgb.g, srgb.b) }, uSun: { value: SUN_DIR.clone() } },
    vertexShader: `
      varying vec3 vDir;
      void main() {
        vDir = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `
      uniform vec3 uHaze;
      uniform vec3 uSun;
      varying vec3 vDir;
      void main() {
        vec3 dir = normalize(vDir);
        float e = max(dir.y, 0.0);
        // Cream at the horizon, through a pale clear blue, to a deeper blue overhead. The middle stop keeps the
        // blend from passing through a muddy green.
        vec3 mid = vec3(0.66, 0.83, 0.97);
        vec3 low = vec3(0.44, 0.69, 0.94);
        vec3 high = vec3(0.26, 0.55, 0.90);
        vec3 col = mix(uHaze, mid, smoothstep(0.0, 0.05, e));
        col = mix(col, low, smoothstep(0.03, 0.22, e));
        col = mix(col, high, smoothstep(0.15, 0.85, e));
        float s = max(dot(dir, uSun), 0.0);
        float glow = pow(s, 5.0) * 0.16 + pow(s, 40.0) * 0.30 + pow(s, 400.0) * 0.5;
        col += vec3(1.0, 0.88, 0.66) * glow * (1.0 - 0.4 * smoothstep(0.0, 0.3, e));
        float disc = smoothstep(0.99935, 0.99965, s);
        col = mix(col, vec3(1.0, 0.98, 0.9), disc);
        gl_FragColor = vec4(col, 1.0);
      }`,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(BASE * 1.05, 48, 24), material);
  mesh.renderOrder = -10;
  mesh.frustumCulled = false;
  return mesh;
}

/** One cumulus: a flat-bottomed heap of faceted puffs, lit from above, with a blue-grey underside. */
function buildCloud(rng: Rng, white: THREE.Color, under: THREE.Color, haze: THREE.Color, fade: number): THREE.Group {
  const cloud = new THREE.Group();
  const material = new THREE.MeshBasicMaterial({ vertexColors: true, fog: false, depthTest: false, depthWrite: false });
  const parts = rng.int(5, 9);
  const length = rng.range(10, 20);
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const c = new THREE.Vector3();
  for (let k = 0; k < parts; k++) {
    const u = parts === 1 ? 0 : k / (parts - 1) - 0.5;
    // Tall in the middle, trailing off at both ends.
    const heap = 1 - Math.abs(u) * 1.2;
    const geometry = new THREE.IcosahedronGeometry(1, 1);
    const p = geometry.getAttribute("position");
    const colors: number[] = [];
    for (let v = 0; v < p.count; v += 3) {
      a.fromBufferAttribute(p, v);
      b.fromBufferAttribute(p, v + 1);
      c.fromBufferAttribute(p, v + 2);
      const n = b.clone().sub(a).cross(c.clone().sub(a)).normalize();
      const lift = THREE.MathUtils.clamp(n.y * 0.55 + 0.5 + (n.x * SUN_DIR.x + n.z * SUN_DIR.z) * 0.25, 0, 1);
      const col = under.clone().lerp(white, lift).lerp(haze, fade);
      for (let i = 0; i < 3; i++) colors.push(col.r, col.g, col.b);
    }
    geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
    // Flatten the underside.
    for (let v = 0; v < p.count; v++) if (p.getY(v) < -0.35) p.setY(v, -0.35);
    const mesh = new THREE.Mesh(geometry, material);
    const size = rng.range(0.85, 1.2) * (0.4 + 0.9 * Math.max(heap, 0.1));
    mesh.scale.set(size * length * 0.15, size * length * 0.1 * (0.6 + heap), size * length * 0.11);
    // Every puff sits on the same flat base (the underside is cut at -0.35 of its height).
    mesh.position.set(u * length, mesh.scale.y * 0.35, rng.range(-0.8, 0.8));
    mesh.renderOrder = -9;
    mesh.frustumCulled = false;
    cloud.add(mesh);
  }
  return cloud;
}

function buildClouds(rng: Rng, haze: THREE.Color): THREE.Group {
  const group = new THREE.Group();
  const white = new THREE.Color(0xffffff);
  const under = new THREE.Color(0xc4d3e6);
  // Low clouds are fewer, longer and fainter; high ones are the big bright heaps.
  const count = 40;
  for (let n = 0; n < count; n++) {
    const azimuth = (n / count) * TAU + rng.range(-0.1, 0.1);
    const elevation = 4 + Math.pow(rng.next(), 1.8) * 36;
    const fade = THREE.MathUtils.clamp(1 - elevation / 12, 0, 1) * 0.55;
    const cloud = buildCloud(rng.fork(`cloud-${n}`), white, under, haze, fade);
    cloud.scale.setScalar(0.8 + 0.6 * (elevation / 39) + rng.range(0, 0.5));
    const e = THREE.MathUtils.degToRad(elevation);
    const r = BASE * 0.9;
    cloud.position.set(Math.cos(e) * Math.cos(azimuth) * r, Math.sin(e) * r, Math.cos(e) * Math.sin(azimuth) * r);
    // Length runs along the horizon, seen from the centre.
    cloud.lookAt(0, cloud.position.y, 0);
    group.add(cloud);
  }
  return group;
}

export function createBackdrop(seed: string, hazeHex: number): Backdrop {
  const rng = createRng(seed).fork("backdrop");
  const haze = new THREE.Color(hazeHex);
  const root = new THREE.Group();
  root.add(buildSky(haze));
  const clouds = buildClouds(rng.fork("clouds"), haze);
  root.add(clouds);
  root.visible = false;
  return {
    root,
    update(camera, far, dt) {
      root.position.copy(camera.position);
      root.scale.setScalar((far * 0.95) / (BASE * 1.05));
      clouds.rotation.y += dt * 0.003;
    },
  };
}
