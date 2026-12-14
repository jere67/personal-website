// The ringed gas giant: a cloud map baked once on the GPU, an analytic ray-ellipsoid planet
// and a ring annulus with a generated density profile. Planet and rings shadow each other.
// Local frame: +Y is the rotation axis and the ring plane normal; lengths are in planet radii.
import * as THREE from 'three';

export const RING_INNER = 1.25;
export const RING_OUTER = 2.1;
const TAU_MAX = 3.0;
const OBLATE = 0.07;

/* ------------------------------------------------------------------ ring profile */

function mulberry32(a) {
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** 1D value noise with a fixed lattice, for repeatable ring structure. */
function makeNoise1(seed) {
  const rand = mulberry32(seed);
  const table = new Float32Array(4096);
  for (let i = 0; i < table.length; i++) table[i] = rand();
  return (x) => {
    const i = Math.floor(x), f = x - i;
    const u = f * f * (3 - 2 * f);
    const a = table[((i % 4096) + 4096) % 4096], b = table[(((i + 1) % 4096) + 4096) % 4096];
    return a + (b - a) * u;
  };
}

const sstep = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const gauss = (x, c, w) => Math.exp(-((x - c) * (x - c)) / (w * w));
const box = (x, a, b, e) => sstep(a - e, a + e, x) * (1 - sstep(b - e, b + e, x));

/**
 * Radial profile across the rings, x in 0..1 from the inner to the outer edge.
 * Returns optical depth, a warm/bright index and the share of fine dust (which forward-scatters).
 * The layout follows how real ring systems are built: a thin translucent inner ring, a dense
 * main ring full of irregular structure, a near-empty division, a smoother outer ring with
 * sharp shepherded gaps, and one narrow strand beyond the edge.
 */
function ringSample(x, n) {
  const fine = 0.55 * n.a(x * 190) + 0.3 * n.b(x * 520) + 0.15 * n.c(x * 1050);
  const med = 0.6 * n.b(x * 34) + 0.4 * n.c(x * 83);
  let tau = 0, warm = 0.5, dust = 0.2;

  // Inner translucent ring: faint sheet with brighter plateaus and a few clean gaps.
  const inner = box(x, 0.012, 0.232, 0.004);
  const plateaus = sstep(0.6, 0.72, n.a(x * 61 + 9)) * 0.26;
  const innerTau = (0.05 + 0.07 * med + plateaus * (0.6 + 0.8 * fine)) * (0.55 + 0.75 * sstep(0.0, 0.23, x));
  tau += inner * innerTau;

  // Main ring: dense, strongly structured at every scale, densest toward its middle.
  const main = box(x, 0.236, 0.552, 0.0016);
  const core = 0.75 + 1.75 * sstep(0.26, 0.40, x) * (1 - 0.35 * sstep(0.47, 0.55, x));
  const mainTau = core * (0.45 + 0.75 * med) * (0.62 + 0.76 * fine);
  tau += main * mainTau;

  // Division: almost empty, with a handful of thin ringlets.
  const div = box(x, 0.553, 0.612, 0.0012);
  const ringlets = 0.22 * gauss(x, 0.566, 0.0022) + 0.16 * gauss(x, 0.578, 0.0035) + 0.2 * gauss(x, 0.5935, 0.0018) + 0.12 * gauss(x, 0.604, 0.003);
  tau += div * (0.035 + 0.03 * fine + ringlets);

  // Outer ring: smoother, with density waves and two sharp gaps.
  const outer = box(x, 0.613, 0.872, 0.0012);
  let outerTau = (0.46 + 0.2 * n.a(x * 17 + 3) + 0.1 * fine + 0.22 * gauss(x, 0.63, 0.012)) * (1 - 0.25 * sstep(0.8, 0.872, x));
  outerTau *= 1 - box(x, 0.8035, 0.8105, 0.0007);
  outerTau *= 1 - 0.95 * box(x, 0.8575, 0.8592, 0.0005);
  tau += outer * outerTau;

  // The narrow strand outside the main system, with a faint dusty skirt.
  const strand = 0.3 * gauss(x, 0.942, 0.0021) + 0.035 * gauss(x, 0.942, 0.014);
  tau += strand;

  // Brightness follows the fine structure even where the ring is opaque, as it does in photographs.
  const grooves = 0.5 * n.c(x * 300 + 7) + 0.3 * n.a(x * 760 + 3) + 0.2 * n.b(x * 37 + 1);
  warm = inner * (0.22 + 0.2 * fine) + main * (0.4 + 0.2 * med + 0.6 * grooves) * (0.86 + 0.14 * sstep(0.24, 0.3, x))
    + div * 0.3 + outer * (0.36 + 0.16 * grooves + 0.1 * med) + (strand > 0.002 ? 0.5 : 0);
  dust = Math.min(1, 0.1 + 0.75 * Math.exp(-tau * 5) + (strand > 0.002 ? 0.5 : 0));
  return [Math.min(tau, TAU_MAX), Math.min(1, warm), dust];
}

function makeRingProfile(width = 2048) {
  const n = { a: makeNoise1(11), b: makeNoise1(29), c: makeNoise1(53) };
  const data = new Uint8Array(width * 4);
  for (let i = 0; i < width; i++) {
    // Supersample so the sharp gap edges are band-limited at the base mip.
    let t = 0, w = 0, d = 0;
    for (let s = 0; s < 4; s++) {
      const r = ringSample((i + (s + 0.5) / 4) / width, n);
      t += r[0]; w += r[1]; d += r[2];
    }
    data[i * 4] = Math.round(Math.sqrt(t / 4 / TAU_MAX) * 255); // sqrt keeps precision in the faint rings
    data[i * 4 + 1] = Math.round((w / 4) * 255);
    data[i * 4 + 2] = Math.round((d / 4) * 255);
    data[i * 4 + 3] = 255;
  }
  const tex = new THREE.DataTexture(data, width, 1, THREE.RGBAFormat);
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = true;
  tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.needsUpdate = true;
  return tex;
}

/* ------------------------------------------------------------------ cloud map bake */

const NOISE = /* glsl */ `
  float hash11(float p) { p = fract(p * .1031); p *= p + 33.33; p *= p + p; return fract(p); }
  vec3 hash33(vec3 p3) {
    p3 = fract(p3 * vec3(.1031, .1030, .0973));
    p3 += dot(p3, p3.yxz + 33.33);
    return fract((p3.xxy + p3.yxx) * p3.zyx);
  }
  float gnoise(vec3 x) {
    vec3 i = floor(x), f = fract(x);
    vec3 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
    float a = dot(hash33(i) * 2.0 - 1.0, f);
    float b = dot(hash33(i + vec3(1, 0, 0)) * 2.0 - 1.0, f - vec3(1, 0, 0));
    float c = dot(hash33(i + vec3(0, 1, 0)) * 2.0 - 1.0, f - vec3(0, 1, 0));
    float d = dot(hash33(i + vec3(1, 1, 0)) * 2.0 - 1.0, f - vec3(1, 1, 0));
    float e = dot(hash33(i + vec3(0, 0, 1)) * 2.0 - 1.0, f - vec3(0, 0, 1));
    float g = dot(hash33(i + vec3(1, 0, 1)) * 2.0 - 1.0, f - vec3(1, 0, 1));
    float h = dot(hash33(i + vec3(0, 1, 1)) * 2.0 - 1.0, f - vec3(0, 1, 1));
    float k = dot(hash33(i + vec3(1, 1, 1)) * 2.0 - 1.0, f - vec3(1, 1, 1));
    return mix(mix(mix(a, b, u.x), mix(c, d, u.x), u.y), mix(mix(e, g, u.x), mix(h, k, u.x), u.y), u.z);
  }
  float fbm(vec3 p) {
    float a = 0.5, s = 0.0;
    for (int i = 0; i < 5; i++) { s += a * gnoise(p); p = p * 2.03 + vec3(17.1, 3.7, 9.2); a *= 0.5; }
    return s;
  }
  float n1(float x) { float i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f); return mix(hash11(i), hash11(i + 1.0), f); }
`;

const BAKE_FRAG = /* glsl */ `
  precision highp float;
  varying vec2 vUv;
  #define PI 3.141592653589793
  #define NS 10
  uniform vec4 uStorm[NS];   // longitude, latitude, radius (radians), signed strength
  uniform vec3 uStormTint[NS];
  uniform vec3 uTurb;        // displacement per step for the large, medium and fine eddies
  ${NOISE}

  // Belt and zone selector: 0 in a dark belt, 1 in a bright zone. About seven pairs pole to pole.
  float broad(float lat) { return n1(lat * 4.6 + 3.1); }

  float bandIndex(float lat) {
    float b0 = smoothstep(0.22, 0.78, broad(lat));
    float s = b0 * 0.42 + 0.19 * n1(lat * 11.3 + 11.7) + 0.14 * n1(lat * 26.0 + 5.3)
            + 0.11 * n1(lat * 58.0 + 1.9) + 0.08 * n1(lat * 131.0 + 7.7) + 0.06 * n1(lat * 283.0 + 2.3);
    // A broad pale equatorial zone, as on every banded giant.
    float eq = exp(-pow(lat / 0.13, 2.0));
    return mix(s, 0.8 + 0.12 * n1(lat * 44.0) + 0.05 * n1(lat * 120.0), eq * 0.85);
  }

  // Turbulent stream function. It varies faster in latitude than in longitude, so eddies come out
  // stretched east to west the way real ones are.
  float psi(vec3 P, float F, float seed, float aniso) {
    vec3 q = vec3(P.x, P.y * aniso, P.z) * F + seed;
    return gnoise(q) + 0.5 * gnoise(q * 2.07 + 13.1);
  }
  // Surface curl of the stream function: a divergence-free flow tangent to the sphere.
  vec3 flow(vec3 P, float F, float seed, float aniso) {
    vec3 e = normalize(cross(vec3(0.0, 1.0, 0.0), P) + vec3(1e-5, 0.0, 0.0));
    vec3 n = cross(P, e);
    float eps = 0.3 / F;
    float p0 = psi(P, F, seed, aniso);
    float pe = psi(normalize(P + e * eps), F, seed, aniso);
    float pn = psi(normalize(P + n * eps), F, seed, aniso);
    return (-(pn - p0) * e + (pe - p0) * n) / eps;
  }

  // Oval storms: an elliptical distance, then solid rotation in the core that dies away outside.
  float stormDist(vec3 P, vec4 s) {
    float lat = asin(clamp(P.y, -1.0, 1.0));
    float lon = atan(P.z, P.x);
    float dlon = mod(lon - s.x + PI, 2.0 * PI) - PI;
    return length(vec2(dlon * cos(s.y) / 1.7, lat - s.y)) / s.z;
  }
  vec3 stormFlow(vec3 P) {
    vec3 v = vec3(0.0);
    for (int i = 0; i < NS; i++) {
      vec4 s = uStorm[i];
      float d = stormDist(P, s);
      vec3 C = vec3(cos(s.y) * cos(s.x), sin(s.y), cos(s.y) * sin(s.x));
      v += normalize(cross(C, P) + 1e-6) * s.w * s.z * d * exp(-d * d * 1.3);
    }
    return v;
  }

  // A narrow range, as on Saturn: cream and sand zones, ochre and umber belts, greying toward the
  // poles with only a trace of rose and slate. Wider colour than this reads as painted.
  vec3 zoneCol(float la) {
    float a = abs(la);
    vec3 c = mix(vec3(0.80, 0.72, 0.58), vec3(0.75, 0.655, 0.555), smoothstep(0.14, 0.55, a)); // cream to sand
    c = mix(c, vec3(0.585, 0.565, 0.56), smoothstep(0.62, 1.02, a));                            // warm grey
    return mix(c, vec3(0.40, 0.41, 0.45), smoothstep(1.05, 1.42, a));                           // slate cap
  }
  vec3 beltCol(float la) {
    float a = abs(la);
    vec3 c = mix(vec3(0.50, 0.355, 0.24), vec3(0.475, 0.335, 0.275), smoothstep(0.14, 0.55, a)); // ochre to umber rose
    c = mix(c, vec3(0.385, 0.35, 0.345), smoothstep(0.62, 1.02, a));
    return mix(c, vec3(0.24, 0.245, 0.285), smoothstep(1.05, 1.42, a));
  }

  void main() {
    float lon0 = (vUv.x - 0.5) * 2.0 * PI, lat0 = (vUv.y - 0.5) * PI;
    vec3 P0 = vec3(cos(lat0) * cos(lon0), sin(lat0), cos(lat0) * sin(lon0));
    vec3 P = P0;

    // Trace each texel back through the flow: large meanders, then the curls they carry, then fine
    // filaments, with the zonal jets shearing everything a little further at every step.
    for (int i = 0; i < 15; i++) {
      float la = asin(clamp(P.y, -1.0, 1.0));
      float shear = clamp(abs(broad(la + 0.012) - broad(la - 0.012)) / 0.024 / 4.5, 0.0, 1.0);
      float eq = exp(-pow(la / 0.15, 2.0));
      float polar = smoothstep(0.95, 1.3, abs(la));
      // Some stretches of a band edge run calm for a long way, others boil: without that the
      // turbulence repeats at one size and gives the map away as procedural.
      float region = smoothstep(-0.28, 0.3, gnoise(vec3(P0.x * 1.6, lat0 * 8.0, P0.z * 1.6) + 31.0));
      float amp = mix(0.32, 1.0, shear) * (1.0 - 0.5 * eq) * mix(0.25, 1.55, region);
      float aniso = mix(2.6, 1.0, polar);
      vec3 v;
      if (i < 6) v = flow(P, 4.3, 1.7, aniso) * uTurb.x * amp;
      else if (i < 11) v = flow(P, 12.5, 7.3, aniso) * uTurb.y * amp * (1.0 + polar);
      else v = flow(P, 33.0, 3.9, aniso) * uTurb.z * amp * (1.0 + 2.0 * polar);
      v += stormFlow(P) * 0.2;
      P = normalize(P - v);
      float a = (broad(la) - 0.5) * 0.034 * (1.0 - polar);
      float c = cos(a), s = sin(a);
      P = vec3(c * P.x - s * P.z, P.y, s * P.x + c * P.z);
    }

    float lat = asin(clamp(P.y, -1.0, 1.0));
    // Streaks carried along the flow, far longer east to west than north to south.
    float streak = fbm(vec3(P.x * 6.0, lat * 80.0, P.z * 6.0));
    float streak2 = gnoise(vec3(P.x * 15.0, lat * 260.0, P.z * 15.0));
    float b = bandIndex(lat) + 0.16 * streak + 0.06 * streak2;
    float zone = smoothstep(0.22, 0.8, b);
    vec3 col = mix(beltCol(lat), zoneCol(lat), zone);

    // The hemisphere tilted away from the sun reads cooler on real giants; a small asymmetry is enough.
    col *= mix(vec3(1.03, 0.99, 0.95), vec3(0.95, 0.99, 1.06), smoothstep(-0.5, 0.7, lat));

    col *= 1.0 + 0.2 * streak + 0.08 * streak2;
    col = mix(col, col * vec3(1.07, 0.98, 0.9), clamp(streak * 1.6 + 0.3, 0.0, 1.0) * 0.35);

    // Convective mottling inside the belts and toward the poles.
    float mottle = fbm(P * 46.0 + 4.0);
    float polar = smoothstep(0.95, 1.35, abs(lat));
    col *= 1.0 + mottle * (0.2 * (1.0 - zone) + 0.25 * polar);

    // Storm cores: a tinted oval with a paler collar.
    float height = b;
    for (int i = 0; i < NS; i++) {
      float d = stormDist(P0, uStorm[i]);
      float core = exp(-d * d * 2.2);
      float collar = exp(-pow((d - 1.25) / 0.38, 2.0));
      float swirl = gnoise(vec3(P * 90.0)) * 0.12;
      col = mix(col, uStormTint[i] * (1.0 + swirl + 0.25 * streak), core * 0.55);
      col = mix(col, col * 1.12 + 0.02, collar * 0.4);
      height += core * 0.3;
    }

    col = clamp(col, 0.0, 1.0);
    // Stored with a square-root curve; the planet shader squares it back.
    gl_FragColor = vec4(sqrt(col), clamp(height + 0.3 * streak, 0.0, 1.0));
  }
`;

const FULLSCREEN_VERT = /* glsl */ `
  varying vec2 vUv;
  void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }
`;

/** Storm table: longitude and latitude in degrees, radius in degrees, strength, tint (linear albedo). */
const STORMS = [
  [38, -21, 5.2, 1.5, [0.52, 0.30, 0.25]],   // the one large oval, a muted rose umber
  [-20, -38, 1.1, -1.1, [0.72, 0.66, 0.60]], // a string of pale ovals along one latitude
  [2, -38.5, 0.9, -1.1, [0.70, 0.65, 0.60]],
  [22, -37.6, 1.2, -1.1, [0.73, 0.67, 0.61]],
  [47, -38.2, 0.9, -1.1, [0.70, 0.66, 0.60]],
  [-110, 29, 2.3, 1.2, [0.84, 0.78, 0.68]],
  [150, 43, 1.7, -1.0, [0.60, 0.63, 0.72]],
  [-150, -52, 2.0, 1.0, [0.36, 0.38, 0.50]],
  [95, 12, 1.4, 1.0, [0.86, 0.80, 0.68]],
  [-60, -12, 1.8, -1.2, [0.44, 0.29, 0.22]],
];

/**
 * Bake the cloud map in horizontal strips so no single frame stalls.
 * @returns {{ texture: THREE.Texture, step: () => boolean, strips: number }} call step() until it returns true
 */
function createCloudBake(renderer, { width = 4096, height = 2048, strips = 16, turbulence = [0.0005, 0.0005, 0.0001] } = {}) {
  const target = new THREE.WebGLRenderTarget(width, height, {
    type: THREE.UnsignedByteType, format: THREE.RGBAFormat, depthBuffer: false,
    minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: true,
  });
  target.texture.wrapS = THREE.RepeatWrapping;
  target.texture.wrapT = THREE.ClampToEdgeWrapping;
  target.texture.anisotropy = Math.min(16, renderer.capabilities.getMaxAnisotropy());
  const rad = THREE.MathUtils.degToRad;
  const material = new THREE.ShaderMaterial({
    uniforms: {
      uStorm: { value: STORMS.map((s) => new THREE.Vector4(rad(s[0]), rad(s[1]), rad(s[2]), s[3])) },
      uStormTint: { value: STORMS.map((s) => new THREE.Vector3(...s[4])) },
      uTurb: { value: new THREE.Vector3(...turbulence) },
    },
    vertexShader: FULLSCREEN_VERT,
    fragmentShader: BAKE_FRAG,
    depthTest: false, depthWrite: false,
  });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material);
  quad.frustumCulled = false;
  const scene = new THREE.Scene();
  scene.add(quad);
  const cam = new THREE.Camera();
  let done = 0;
  const stripH = Math.ceil(height / strips);
  return {
    texture: target.texture,
    strips,
    step() {
      if (done >= strips) return true;
      const prevTarget = renderer.getRenderTarget();
      const prevAuto = renderer.autoClear;
      renderer.autoClear = false;
      target.scissorTest = true;
      target.scissor.set(0, done * stripH, width, Math.min(stripH, height - done * stripH));
      renderer.setRenderTarget(target);
      renderer.render(scene, cam);
      renderer.setRenderTarget(prevTarget);
      renderer.autoClear = prevAuto;
      done++;
      if (done >= strips) { material.dispose(); quad.geometry.dispose(); }
      return done >= strips;
    },
  };
}

/* ------------------------------------------------------------------ shared shader pieces */

const RING_COMMON = /* glsl */ `
  #define RIN ${RING_INNER.toFixed(4)}
  #define ROUT ${RING_OUTER.toFixed(4)}
  #define TAU_MAX ${TAU_MAX.toFixed(2)}
  const vec3 SQUASH = vec3(1.0, ${(1 / (1 - OBLATE)).toFixed(6)}, 1.0);
  uniform sampler2D uProfile;

  // Optical depth, warm index and dust share at a ring radius. bias blurs the profile, for penumbrae.
  vec3 ringAt(float r, float bias) {
    float x = (r - RIN) / (ROUT - RIN);
    vec3 s = texture2D(uProfile, vec2(clamp(x, 0.0, 1.0), 0.5), bias).rgb;
    float inside = step(0.0, x) * step(x, 1.0);
    return vec3(s.r * s.r * TAU_MAX * inside, s.g, s.b);
  }

  // How much of the sun reaches a point, past the oblate planet. Red light is bent a little further
  // into the shadow by the atmosphere, so the edge of the umbra is warm.
  vec3 planetShadow(vec3 p, vec3 L) {
    vec3 ps = p * SQUASH;
    vec3 Ls = normalize(L * SQUASH);
    float t = -dot(ps, Ls);
    float b = length(ps + Ls * t);
    float pen = 0.006 + 0.009 * max(t, 0.0);
    vec3 s = vec3(smoothstep(1.0 - pen * 1.7, 1.0 + pen, b), smoothstep(1.0 - pen * 1.3, 1.0 + pen, b), smoothstep(1.0 - pen, 1.0 + pen, b));
    return mix(vec3(1.0), s, step(0.0, t));
  }
`;

/* ------------------------------------------------------------------ planet */

const PLANET_VERT = /* glsl */ `
  uniform vec3 uCenter;
  uniform float uRadius;
  varying vec3 vWorld;
  void main() {
    // A camera-facing quad wide enough for the silhouette and a thin shell of atmosphere.
    vec3 toCam = cameraPosition - uCenter;
    float d = length(toCam);
    vec3 f = toCam / d;
    vec3 r = normalize(cross(abs(f.y) > 0.99 ? vec3(1.0, 0.0, 0.0) : vec3(0.0, 1.0, 0.0), f));
    vec3 u = cross(f, r);
    float s = uRadius * 1.07 * d / sqrt(max(d * d - uRadius * uRadius, 1e-3));
    vWorld = uCenter + (r * position.x + u * position.y) * s;
    gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.0);
  }
`;

const PLANET_FRAG = /* glsl */ `
  precision highp float;
  #define PI 3.141592653589793
  uniform vec3 uCenter;
  uniform float uRadius;
  uniform mat3 uWorldToLocal;
  uniform vec3 uSunDir;       // local, toward the sun
  uniform vec3 uSunColor;
  uniform sampler2D uMap;
  uniform float uSpin;        // turns
  uniform float uExposure;
  uniform float uRingShine;
  uniform float uShadowSoft;
  uniform float uIce;         // 0 keeps the baked ringed-giant colours, 1 regrades the same clouds as an ice giant
  uniform float uRings;       // 0 removes the ring shadow and ringshine
  varying vec3 vWorld;
  ${RING_COMMON}

  float hash13(vec3 p3) { p3 = fract(p3 * .1031); p3 += dot(p3, p3.zyx + 31.32); return fract((p3.x + p3.y) * p3.z); }

  void main() {
    vec3 ro = uWorldToLocal * (cameraPosition - uCenter) / uRadius;
    vec3 rd = normalize(uWorldToLocal * (vWorld - cameraPosition));
    vec3 L = uSunDir;

    // Ray against the oblate spheroid, done in a space squashed so that it becomes a unit sphere.
    vec3 ros = ro * SQUASH;
    vec3 rds = normalize(rd * SQUASH);
    float tca = -dot(ros, rds);
    float b2 = dot(ros, ros) - tca * tca;
    float b = sqrt(max(b2, 0.0));
    float aa = max(fwidth(b), 1e-5);
    float cover = (1.0 - smoothstep(1.0 - aa, 1.0 + aa, b)) * step(0.0, tca);

    vec3 ps = normalize(ros + rds * (tca - sqrt(max(1.0 - b2, 0.0))));
    vec3 p = ps / SQUASH;
    vec3 n = normalize(ps * SQUASH);
    vec3 V = -rd;
    float mu0 = dot(n, L);
    float mu = max(dot(n, V), 0.0);

    // Cloud map. Longitude wraps, so pick whichever of two parameterisations has clean derivatives.
    float sinLat = clamp(ps.y, -1.0, 1.0);
    float lat = asin(sinLat);
    // Differential rotation: the equatorial jet runs ahead of the rest.
    float spin = uSpin * (1.0 + 0.12 * exp(-pow(lat / 0.2, 2.0)) + 0.025 * sin(lat * 13.0));
    float ua = atan(ps.z, ps.x) / (2.0 * PI) + spin;
    float ub = fract(ua + 0.5) - 0.5;
    float u = fwidth(ua) < fwidth(ub) + 1e-6 ? ua : ub;
    vec2 uv = vec2(u + 0.5, lat / PI + 0.5);
    vec4 tex = texture2D(uMap, uv);
    vec3 albedo = tex.rgb * tex.rgb;
    if (uIce > 0.0) {
      // Ice giant: methane absorbs red, so the same bands read as deep azure with pale high cloud.
      // Band contrast is kept low, as on Neptune, and the brightest cloud tops stay near white.
      float l = dot(albedo, vec3(0.3, 0.5, 0.2));
      float band = smoothstep(0.12, 0.56, l);
      vec3 ice = mix(vec3(0.040, 0.115, 0.43), vec3(0.085, 0.235, 0.66), band);
      ice = mix(ice, vec3(0.55, 0.72, 0.95), smoothstep(0.58, 0.78, l) * 0.35);
      albedo = mix(albedo, ice, uIce);
    }
    // Below the map's resolution, keep a trace of grain so close views do not go glassy.
    float micro = hash13(floor(vec3(uv * vec2(8192.0, 4096.0), 1.0)));
    albedo *= 1.0 + (micro - 0.5) * 0.03 * smoothstep(0.00012, 0.00002, fwidth(uv.y));

    // Looking through more haze toward the limb, cloud detail loses contrast and colour.
    float hazePath = pow(1.0 - mu, 3.0);
    albedo = mix(albedo, vec3(dot(albedo, vec3(0.3, 0.5, 0.2))) * vec3(1.02, 1.0, 0.98), hazePath * 0.4);

    // Sunlight. The atmosphere carries light a few degrees past the geometric terminator, deep
    // cloud decks darken toward the limb, and the long slant path near the terminator reddens.
    float wrap = 0.085;
    float lit = clamp((mu0 + wrap) / (1.0 + wrap), 0.0, 1.0);
    float diffuse = pow(lit, 1.2) * pow(max(mu, 0.015), 0.16);
    vec3 ext = mix(vec3(0.03, 0.075, 0.17), vec3(0.05, 0.05, 0.06), uIce);
    vec3 slant = exp(-ext / (max(mu0, 0.0) + 0.055)) / exp(-ext / 1.055);

    // Ring shadows on the cloud tops, blurred with distance from the ring.
    float shadow = 1.0;
    float ts = -p.y / (abs(L.y) > 1e-4 ? L.y : 1e-4);
    vec3 q = p + L * max(ts, 0.0);
    vec3 ring = ringAt(length(q.xz), 0.8 + log2(1.0 + max(ts, 0.0) * uShadowSoft));
    shadow = mix(1.0, exp(-ring.x / max(abs(L.y), 0.03)), step(0.0, ts) * step(1e-4, abs(L.y)));
    // Light scattered sideways inside the atmosphere keeps the shadows from going fully black.
    shadow = mix(shadow, 1.0, 0.07);
    shadow = mix(1.0, shadow, uRings);

    vec3 col = albedo * uSunColor * diffuse * slant * shadow;

    // High haze: a thin, slightly cool brightening toward the sunlit limb.
    float rim = pow(1.0 - mu, 5.0);
    vec3 haze = mix(vec3(0.62, 0.68, 0.9), vec3(0.42, 0.62, 1.0), uIce) * uSunColor;
    col += haze * rim * lit * 0.2 * mix(shadow, 1.0, 0.5);

    // Twilight: a faint cool band just past the terminator.
    float tw = smoothstep(-0.26, -0.02, mu0) * (1.0 - smoothstep(-0.02, 0.2, mu0));
    col += vec3(0.16, 0.21, 0.46) * uSunColor * tw * 0.014 * (0.5 + albedo.b);

    // Ringshine: the night hemisphere facing the lit face of the rings is not black.
    float side = sign(L.y);
    float lonP = atan(p.z, p.x);
    float shine = 0.0;
    for (int i = 0; i < 5; i++) {
      float a = lonP + (float(i) - 2.0) * 0.55;
      vec3 rq = vec3(cos(a), 0.0, sin(a)) * 1.72;
      vec3 d = rq - p;
      float dl = length(d);
      d /= dl;
      float facing = max(dot(n, d), 0.0) * abs(d.y) / (dl * dl);
      shine += facing * planetShadow(rq, L).g;
    }
    float towardLitFace = smoothstep(-0.05, 0.3, n.y * side);
    col += albedo * uSunColor * vec3(1.0, 0.93, 0.82) * shine * uRingShine * uRings * mix(0.22, 1.0, towardLitFace);

    // Outside the silhouette: the same haze seen edge on, scale height a fraction of a percent.
    vec3 pc = normalize(ros + rds * tca);
    vec3 nc = normalize(pc * SQUASH);
    float alt = max(b - 1.0, 0.0);
    float litC = smoothstep(-0.12, 0.3, dot(nc, L));
    float fwd = 0.6 + 1.6 * pow(max(dot(rd, L), 0.0), 3.0);
    vec3 glow = haze * exp(-alt / 0.0045) * litC * fwd * 0.3 * step(0.0, tca);

    vec3 outCol = col * cover + glow * (1.0 - cover);
    gl_FragColor = vec4(outCol * uExposure, cover);
  }
`;

/* ------------------------------------------------------------------ rings */

const RING_VERT = /* glsl */ `
  varying vec3 vLocal;
  void main() {
    vLocal = position;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const RING_FRAG = /* glsl */ `
  precision highp float;
  #define PI 3.141592653589793
  uniform vec3 uSunDir;     // local
  uniform vec3 uCamPos;     // local, planet radii
  uniform vec3 uSunColor;
  uniform float uExposure;
  uniform float uOpacity;
  varying vec3 vLocal;
  ${RING_COMMON}

  void main() {
    vec3 q = vec3(vLocal.x, 0.0, vLocal.z);
    float r = length(q.xz);
    vec3 ring = ringAt(r, 0.0);
    float tau = ring.x;

    vec3 L = uSunDir;
    vec3 toCam = uCamPos - q;
    float dist = length(toCam);
    vec3 V = toCam / dist;
    float mu0 = max(abs(L.y), 0.03);
    float mu = max(abs(V.y), 0.012);

    // Single scattering in a thin slab: reflection when the camera is on the sunlit face,
    // diffuse transmission when it looks at the unlit one.
    float refl = mu0 / (mu0 + mu) * (1.0 - exp(-tau * (1.0 / mu0 + 1.0 / mu)));
    float dm = mu0 - mu;
    float trans = abs(dm) < 2e-3
      ? tau / mu0 * exp(-tau / mu0)
      : mu0 / dm * (exp(-tau / mu0) - exp(-tau / mu));
    float sameSide = step(0.0, L.y * V.y);
    float scatter = mix(trans, refl, sameSide);

    // Icy boulders scatter back toward the sun; fine dust scatters forward, so the faint rings
    // light up at high phase while the dense ones dim.
    float cosA = dot(L, V);
    float alpha = acos(clamp(cosA, -1.0, 1.0));
    float back = max((sin(alpha) + (PI - alpha) * cosA) / PI, 0.0);
    float g = 0.62;
    float fwd = (1.0 - g * g) / pow(1.0 + g * g + 2.0 * g * cosA, 1.5);
    float dust = ring.z;
    float phase = (1.0 - dust) * (0.22 + 0.78 * back) + dust * 0.55 * fwd;
    // Light that has bounced between particles: only matters where the ring is dense.
    float multi = 0.16 * (1.0 - exp(-tau * 1.5)) * mu0 * sameSide;

    vec3 albedo = mix(vec3(0.46, 0.40, 0.37), vec3(0.97, 0.89, 0.76), ring.y);
    albedo = mix(albedo, vec3(0.86, 0.72, 0.68), 0.22 * (1.0 - ring.y) * ring.y * 4.0);
    vec3 col = albedo * uSunColor * (scatter * phase + multi) * planetShadow(q, L);

    // Hidden behind the planet: an analytic test with an antialiased edge.
    vec3 ros = uCamPos * SQUASH;
    vec3 rds = normalize((q - uCamPos) * SQUASH);
    float tca = -dot(ros, rds);
    float b = sqrt(max(dot(ros, ros) - tca * tca, 0.0));
    float aa = max(fwidth(b), 1e-5);
    float qd = dot(q * SQUASH - ros, rds);
    float behind = step(tca, qd);
    float visible = mix(1.0, smoothstep(1.0 - aa, 1.0 + aa, b), behind);

    float opacity = 1.0 - exp(-tau / mu);
    gl_FragColor = vec4(col * uExposure * visible * uOpacity, opacity * visible * uOpacity);
  }
`;

function ringGeometry(segments = 256) {
  const inner = RING_INNER - 0.02, outer = RING_OUTER + 0.02;
  const pos = new Float32Array((segments + 1) * 2 * 3);
  const idx = [];
  for (let i = 0; i <= segments; i++) {
    const a = (i / segments) * Math.PI * 2;
    const c = Math.cos(a), s = Math.sin(a);
    // The outer ring of vertices is pushed out so the chords still cover the true circle.
    const k = 1 / Math.cos(Math.PI / segments);
    pos.set([c * inner, 0, s * inner, c * outer * k, 0, s * outer * k], i * 6);
    if (i < segments) {
      const o = i * 2;
      idx.push(o, o + 1, o + 2, o + 1, o + 3, o + 2);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setIndex(idx);
  geo.computeBoundingSphere();
  return geo;
}

/* ------------------------------------------------------------------ assembly */

/**
 * @param {object} o
 * @param {THREE.WebGLRenderer} o.renderer
 * @param {number} [o.radius=60]      equatorial radius in world units
 * @param {'high'|'medium'} [o.tier]
 * @returns {{ group, planet, rings, bake, uniforms, ringUniforms, update, setSunColor }}
 *
 * group.position places the planet, group.quaternion orients its axis (local +Y).
 * Call bake.step() until it returns true, then update(camera, sunDirWorld, dt) every frame.
 */
export function createGiant({ renderer, radius = 60, tier = 'high', turbulence, turnMinutes = 37 } = {}) {
  const group = new THREE.Group();
  group.scale.setScalar(radius);

  const profile = makeRingProfile(2048);
  profile.anisotropy = Math.min(16, renderer.capabilities.getMaxAnisotropy());
  const bake = createCloudBake(renderer, { ...(tier === 'high' ? { width: 4096, height: 2048, strips: 16 } : { width: 2048, height: 1024, strips: 8 }), turbulence });

  const sunColor = new THREE.Color(1, 0.9, 0.74).multiplyScalar(1.5);
  const uniforms = {
    uCenter: { value: new THREE.Vector3() },
    uRadius: { value: radius },
    uWorldToLocal: { value: new THREE.Matrix3() },
    uSunDir: { value: new THREE.Vector3(1, 0, 0) },
    uSunColor: { value: sunColor },
    uMap: { value: bake.texture },
    uProfile: { value: profile },
    uSpin: { value: 0 },
    uExposure: { value: 1 },
    uRingShine: { value: 0.05 },
    uShadowSoft: { value: 3.0 },
    uIce: { value: 0 },
    uRings: { value: 1 },
  };
  const blend = {
    transparent: true, depthWrite: false, depthTest: true,
    blending: THREE.CustomBlending, blendEquation: THREE.AddEquation,
    blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
  };
  const planet = new THREE.Mesh(
    new THREE.PlaneGeometry(2, 2),
    new THREE.ShaderMaterial({ uniforms, vertexShader: PLANET_VERT, fragmentShader: PLANET_FRAG, ...blend })
  );
  planet.frustumCulled = false;
  planet.renderOrder = -5;
  group.add(planet); // drawn from uniforms in world space; parented only so it shares the group's visibility

  const ringUniforms = {
    uSunDir: uniforms.uSunDir,
    uCamPos: { value: new THREE.Vector3() },
    uSunColor: uniforms.uSunColor,
    uProfile: uniforms.uProfile,
    uExposure: { value: 1 },
    uOpacity: { value: 1 },
  };
  const rings = new THREE.Mesh(
    ringGeometry(256),
    new THREE.ShaderMaterial({ uniforms: ringUniforms, vertexShader: RING_VERT, fragmentShader: RING_FRAG, side: THREE.DoubleSide, ...blend })
  );
  rings.frustumCulled = false;
  rings.renderOrder = -4;
  group.add(rings);

  const inv = new THREE.Matrix4(), q = new THREE.Quaternion(), tmp = new THREE.Vector3();
  let spin = 0.0;
  return {
    group, planet, rings, bake, uniforms, ringUniforms, radius,
    /** Set where the cloud map sits, in turns. */
    setSpin(v) { spin = v; },
    setRadius(r) { group.scale.setScalar(r); uniforms.uRadius.value = r; },
    /** 'ringed' is the baked look. 'ice' regrades the same cloud map blue and removes the rings. */
    setLook(look) {
      const ice = look === 'ice';
      uniforms.uIce.value = ice ? 1 : 0;
      uniforms.uRings.value = ice ? 0 : 1;
      rings.visible = !ice;
      sunColor.setRGB(1, ice ? 0.97 : 0.9, ice ? 0.95 : 0.74).multiplyScalar(1.5);
    },
    update(camera, sunDirWorld, dt = 0) {
      group.updateMatrixWorld();
      group.getWorldPosition(uniforms.uCenter.value);
      group.getWorldQuaternion(q).invert();
      inv.makeRotationFromQuaternion(q);
      uniforms.uWorldToLocal.value.setFromMatrix4(inv);
      uniforms.uSunDir.value.copy(sunDirWorld).applyQuaternion(q).normalize();
      camera.getWorldPosition(tmp).sub(uniforms.uCenter.value).applyQuaternion(q).divideScalar(uniforms.uRadius.value);
      ringUniforms.uCamPos.value.copy(tmp);
      // The equator runs about a tenth ahead of the rest (see uSpin in the shader), so the bands shear past each other.
      spin += dt / (turnMinutes * 60);
      uniforms.uSpin.value = spin;
    },
  };
}
