// Earth with day and night sides, city lights, clouds and ocean glint. No atmosphere shell or rim glow:
// only the planet itself is drawn. It turns slowly under a fixed sun, so the terminator stays where it was composed
// and the continents and city lights drift through it.
import * as THREE from 'three';
import { best, TEXTURES } from './formats.js';

const TEX = TEXTURES;

/**
 * @param {object} o
 * @param {THREE.LoadingManager} [o.manager]
 * @param {object} [o.deferred]  a deferred loader (lazy.js): the maps then load in the background
 * @param {number} [o.turnMinutes=0]  minutes for one full turn; 0 keeps the globe still
 * @returns {{ group: THREE.Group, update: (camera, sunDirWorld, dt) => void, uniforms: object, ready: Promise<void>, isReady: boolean }}
 * The group has radius 1. Scale and place it yourself.
 */
export function createEarth({ manager, deferred = null, turnMinutes = 0 } = {}) {
  // With a deferred loader the maps arrive after the first screen: check `ready` (or await it) before showing the group.
  const loader = deferred ? null : new THREE.TextureLoader(manager);
  const wanted = [];
  let arrived = 0;
  const tex = (f, isColor) => {
    // The maps wrap around the globe: sampling past the edge while it turns must continue on the other side.
    const setup = (t) => { if (isColor) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.wrapS = THREE.RepeatWrapping; };
    if (!deferred) { const t = loader.load(TEX + best(f)); setup(t); return t; }
    wanted.push((slot) => deferred.load(TEX + best(f), setup, 'earth').then((t) => { slot.value = t; arrived++; }));
    return null;
  };
  const srgb = (f) => tex(f, true);
  const lin = (f) => tex(f, false);
  const group = new THREE.Group();
  const uniforms = {
    uDay: { value: srgb('earth_day_4096.jpg') },
    uNight: { value: srgb('earth_night_4096.jpg') },
    uMisc: { value: lin('earth_bump_roughness_clouds_4096.jpg') }, // r bump, g roughness, b clouds
    uSunDir: { value: new THREE.Vector3(1, 0, 0) },  // object space
    uCamPos: { value: new THREE.Vector3(0, 0, 5) },  // object space
    uCloudShift: { value: 0 },
    uSpin: { value: 0 },           // turns, eastward
    uSunColor: { value: new THREE.Color(1, 0.98, 0.95).multiplyScalar(1.35) },
    uAtmosphere: { value: new THREE.Color(0.32, 0.56, 1.0) },
    uExposure: { value: 1 },
  };
  const surface = new THREE.Mesh(
    new THREE.SphereGeometry(1, 96, 48),
    new THREE.ShaderMaterial({
      uniforms,
      vertexShader: /* glsl */ `
        varying vec3 vN; varying vec3 vPos; varying vec2 vUv;
        void main() { vN = normalize(position); vPos = position; vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
      `,
      fragmentShader: /* glsl */ `
        uniform sampler2D uDay, uNight, uMisc;
        uniform vec3 uSunDir, uCamPos, uSunColor;
        uniform float uCloudShift, uSpin, uExposure;
        varying vec3 vN; varying vec3 vPos; varying vec2 vUv;
        void main() {
          vec3 N = normalize(vN);
          vec3 V = normalize(uCamPos - vPos);
          vec3 L = uSunDir;
          float ndl = dot(N, L);
          // A wide twilight: sunlight wraps well past the geometric terminator and falls off slowly, and the
          // city lights only come up in full night, so day hands over to night across about 40 degrees.
          float wrap = 0.3;
          float lit = clamp((ndl + wrap) / (1.0 + wrap), 0.0, 1.0);
          float day = smoothstep(-0.32, 0.38, ndl);
          float lights = 1.0 - smoothstep(-0.42, -0.02, ndl);
          // The lighting above uses the fixed sphere; only the surface under it turns.
          vec2 uv = vec2(vUv.x - uSpin, vUv.y);
          vec3 misc = texture2D(uMisc, uv).rgb;
          float clouds = texture2D(uMisc, uv + vec2(uCloudShift, 0.0)).b;
          vec3 dayCol = texture2D(uDay, uv).rgb;
          vec3 nightCol = texture2D(uNight, uv).rgb;
          float diff = lit * lit * (3.0 - 2.0 * lit) * mix(0.55, 1.0, smoothstep(0.0, 0.5, ndl));
          // Ocean glint: the roughness map is dark on water.
          float water = 1.0 - smoothstep(0.25, 0.6, misc.g);
          vec3 H = normalize(L + V);
          float spec = pow(max(dot(N, H), 0.0), 90.0) * water * (1.0 - clouds) * 1.6 * smoothstep(0.0, 0.2, ndl);
          vec3 surface = dayCol * uSunColor * diff + uSunColor * spec * diff;
          // Clouds scatter white on the day side and hide city lights on the night side.
          float cloudA = smoothstep(0.12, 0.85, clouds);
          surface = mix(surface, vec3(1.0) * uSunColor * (diff * 0.95 + 0.02), cloudA * 0.9);
          vec3 night = nightCol * vec3(1.0, 0.82, 0.55) * 1.6 * (1.0 - cloudA * 0.85) * lights;
          vec3 col = night + surface * day;
          gl_FragColor = vec4(col * uExposure, 1.0);
        }
      `,
    })
  );
  group.add(surface);

  let isReady = !deferred, ready = null;
  /** Start fetching the maps (deferred only). Safe to call more than once. */
  const fetchMaps = () => {
    if (!ready) {
      const slots = [uniforms.uDay, uniforms.uNight, uniforms.uMisc];
      ready = deferred ? Promise.all(wanted.map((w, i) => w(slots[i]))).then(() => { isReady = true; }) : Promise.resolve();
    }
    return ready;
  };
  if (!deferred) fetchMaps();

  const inv = new THREE.Matrix4(), rot = new THREE.Matrix3(), tmp = new THREE.Vector3();
  let spin = 0;
  return {
    group, uniforms, fetchMaps,
    /** Set how far the globe has turned from its composed position, in turns. */
    setSpin(v) { spin = v; },
    get isReady() { return isReady; },
    /** Share of the deferred maps that are in, 0..1. */
    get progress() { return wanted.length ? arrived / wanted.length : 1; },
    update(camera, sunDirWorld, dt = 0) {
      group.updateMatrixWorld();
      inv.copy(group.matrixWorld).invert();
      rot.setFromMatrix4(inv);
      uniforms.uCamPos.value.copy(camera.getWorldPosition(tmp)).applyMatrix4(inv);
      uniforms.uSunDir.value.copy(sunDirWorld).applyMatrix3(rot).normalize();
      if (turnMinutes > 0) spin = (spin + dt / (turnMinutes * 60)) % 1;
      uniforms.uSpin.value = spin;
      uniforms.uCloudShift.value += dt * 0.0004; // the weather drifts a little against the ground
    },
  };
}
