// Real sky from the NASA Deep Star Maps 2020 panorama.
//
// Two ways to draw it:
//  - catalogue (preferred): the panorama is split by tools/build-sky.py into a star-free Milky Way glow map and a
//    catalogue of its stars. The stars are drawn as points at their true positions, so they stay sharp however far
//    a long lens or a dense screen magnifies the sky; the glow map only carries the soft light.
//  - panorama: the whole map as one texture, with random point stars on top. Every real star in it is a blur as
//    soon as the map is magnified.
import * as THREE from 'three';
import { best, TEXTURES } from './formats.js';

const TEX = TEXTURES;

function mulberry32(a) {
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * @param {object} o
 * @param {THREE.LoadingManager} [o.manager]
 * @param {'4k'|'8k'} [o.resolution='4k']
 * @param {number} [o.starCount=5000]
 * @param {number} [o.radius=2000]
 * @param {boolean} [o.catalogue=false]  draw the real stars as points (see above)
 * @param {number} [o.starLimit=120000]  catalogue only: how many stars to draw, brightest first
 * @param {boolean} [o.eager=false]      catalogue only: make the loading manager wait for every star, not just the
 *                                       brightest (for captures, which must not change while the rest arrives)
 * @returns {{ group: THREE.Group, panorama: THREE.Mesh, stars: THREE.Points, setExposure: Function, setStreak: Function, follow: Function }}
 */
export function createSky({ manager, resolution = '4k', ext = 'jpg', starCount = 5000, radius = 2000, seed = 7, catalogue = false, starLimit = 120000, eager = false } = {}) {
  const group = new THREE.Group();
  const tex = new THREE.TextureLoader(manager).load(catalogue ? TEX + best('sky_glow_4k.webp') : `${TEX}starmap_nasa_${resolution}.${ext}`);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  const panoUniforms = { uMap: { value: tex }, uExposure: { value: 1.0 }, uTint: { value: new THREE.Color(1, 1, 1) } };
  const panorama = new THREE.Mesh(
    new THREE.SphereGeometry(radius, 64, 32),
    new THREE.ShaderMaterial({
      uniforms: panoUniforms,
      side: THREE.BackSide,
      depthWrite: false,
      depthTest: false,
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
      `,
      fragmentShader: /* glsl */ `
        uniform sampler2D uMap; uniform float uExposure; uniform vec3 uTint; varying vec2 vUv;
        void main() {
          vec3 c = texture2D(uMap, vec2(1.0 - vUv.x, vUv.y)).rgb;
          // Lift the faint Milky Way structure without blowing out bright stars.
          c = pow(c, vec3(0.9)) * uExposure * uTint;
          gl_FragColor = vec4(c, 1.0);
        }
      `,
    })
  );
  panorama.renderOrder = -10;
  // The map is in galactic coordinates; tilt it so the Milky Way crosses the frame on a diagonal.
  panorama.rotation.set(1.05, 0.3, 0.5);
  group.add(panorama);

  function randomStars() {
    // Point stars: random directions, power-law brightness, blackbody-like tints.
    const rand = mulberry32(seed);
    const pos = new Float32Array(starCount * 3);
    const col = new Float32Array(starCount * 3);
    const mag = new Float32Array(starCount);
    const c = new THREE.Color();
    for (let i = 0; i < starCount; i++) {
      const z = rand() * 2 - 1, a = rand() * Math.PI * 2, r = Math.sqrt(1 - z * z);
      pos[i * 3] = r * Math.cos(a) * radius * 0.98;
      pos[i * 3 + 1] = z * radius * 0.98;
      pos[i * 3 + 2] = r * Math.sin(a) * radius * 0.98;
      const m = Math.pow(rand(), 7); // most stars faint, a few bright
      mag[i] = 0.25 + m * 2.6;
      const t = rand();
      c.setRGB(1, 1, 1).lerp(t < 0.5 ? new THREE.Color(0.72, 0.82, 1.0) : new THREE.Color(1.0, 0.86, 0.7), Math.abs(t - 0.5) * 1.1);
      col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    geo.setAttribute('aMag', new THREE.BufferAttribute(mag, 1));
    const starUniforms = {
      uExposure: { value: 1.0 },
      uSize: { value: 1.5 },
      uPixelRatio: { value: Math.min(devicePixelRatio, 2) },
      uStreak: { value: 0.0 },
    };
    const stars = new THREE.Points(
      geo,
      new THREE.ShaderMaterial({
        uniforms: starUniforms,
        transparent: true,
        depthWrite: false,
        depthTest: false,
        blending: THREE.AdditiveBlending,
        vertexShader: /* glsl */ `
          attribute float aMag; attribute vec3 color;
          uniform float uSize, uPixelRatio, uStreak;
          varying vec3 vColor; varying float vMag;
          void main() {
            vColor = color; vMag = aMag;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
            gl_PointSize = uSize * uPixelRatio * (0.7 + aMag * 0.55) * (1.0 + uStreak * 2.0);
          }
        `,
        fragmentShader: /* glsl */ `
          uniform float uExposure; varying vec3 vColor; varying float vMag;
          void main() {
            vec2 p = gl_PointCoord - 0.5;
            float d = length(p);
            float core = smoothstep(0.5, 0.0, d);
            float a = pow(core, 2.4);
            gl_FragColor = vec4(vColor * vMag * uExposure * a, 1.0);
          }
        `,
      })
    );
    return { stars, starUniforms };
  }

  // The catalogue: 6 bytes a star (see tools/build-sky.py), brightest first, in two files so that the first screen
  // only waits for the brightest.
  function catalogueStars() {
    const FIRST = 40000, REC = 6;
    const max = Math.max(1000, Math.min(starLimit, 120000));
    const pos = new Float32Array(max * 3), mag = new Float32Array(max), tint = new Float32Array(max);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('aMag', new THREE.BufferAttribute(mag, 1));
    geo.setAttribute('aTint', new THREE.BufferAttribute(tint, 1));
    geo.setDrawRange(0, 0);
    let have = 0;
    const add = (buf) => {
      const dv = new DataView(buf), n = Math.min(Math.floor(buf.byteLength / REC), max - have);
      for (let k = 0; k < n; k++) {
        const o = k * REC, i = have + k;
        // Same mapping as the glow map on the sphere: the map is mirrored in u, and its rows run pole to pole.
        const phi = (1 - dv.getUint16(o, true) / 65535) * Math.PI * 2, theta = (dv.getUint16(o + 2, true) / 65535) * Math.PI;
        const st = Math.sin(theta), r = radius * 0.98;
        pos[i * 3] = -Math.cos(phi) * st * r; pos[i * 3 + 1] = Math.cos(theta) * r; pos[i * 3 + 2] = Math.sin(phi) * st * r;
        const m = dv.getUint8(o + 4) / 255;
        mag[i] = m * m;                       // stored on a square-root scale; 1 is the brightest star in the sky
        tint[i] = dv.getUint8(o + 5) / 255;   // 0 blue, 0.5 white, 1 red
      }
      have += n;
      for (const a of Object.values(geo.attributes)) a.needsUpdate = true;
      geo.setDrawRange(0, have);
    };
    const get = (file, blocking) => {
      const url = TEX + file;
      if (blocking) manager?.itemStart(url);
      return fetch(url).then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(`${r.status} ${url}`))))
        .then(add, (e) => { console.warn('sky: stars missing', e); if (blocking) manager?.itemError(url); })
        .finally(() => { if (blocking) manager?.itemEnd(url); });
    };
    // The faint stars come in a second file, usually after the first frame. They fade in over a second and a half,
    // so the sky fills in quietly; a capture that waited for them (eager) shows them at once.
    let lateAt = 0;
    get('sky_stars_a.bin', true)
      .then(() => { if (max > FIRST) return get('sky_stars_b.bin', eager); })
      .then(() => { if (eager) starUniforms.uLate.value = 1; else lateAt = performance.now(); });

    const starUniforms = {
      uExposure: { value: 1.0 },
      uPixelRatio: { value: Math.min(devicePixelRatio, 2) },
      uStreak: { value: 0.0 },
      uFirst: { value: FIRST },
      uLate: { value: 0.0 },
    };
    const stars = new THREE.Points(
      geo,
      new THREE.ShaderMaterial({
        uniforms: starUniforms,
        // Not flagged transparent on purpose: the stars are then drawn with the sky, before every planet and moon,
        // which paint over them. (Flagged transparent they would be drawn last, on top of a planet's night side.)
        transparent: false,
        depthWrite: false,
        depthTest: false,
        blending: THREE.AdditiveBlending,
        vertexShader: /* glsl */ `
          attribute float aMag, aTint;
          uniform float uPixelRatio, uStreak, uFirst, uLate;
          varying vec3 vColor;
          void main() {
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
            float s = sqrt(aMag);
            // Size in CSS pixels grows gently with brightness. In device pixels it never drops below 2.4: a
            // smaller dot flickers as the sky drifts. A star held at that floor is dimmed by the area it gained.
            float want = (1.3 + 5.2 * s) * uPixelRatio;
            float size = max(want, 2.4);
            gl_PointSize = size * (1.0 + uStreak * 2.0);
            // Most stars are faint and a few are brilliant: a steep curve keeps that contrast, where a flat one
            // turns the sky into evenly sprinkled dots.
            float peak = 6.5 * pow(aMag, 0.82) * (want * want) / (size * size);
            // The map's star colours are faint; widen them a little so blue and orange stars read as such.
            float t = clamp((aTint - 0.5) * 5.0, -1.0, 1.0);
            vec3 tintCol = t < 0.0 ? mix(vec3(1.0), vec3(0.62, 0.76, 1.0), -t) : mix(vec3(1.0), vec3(1.0, 0.8, 0.58), t);
            vColor = tintCol * peak * (float(gl_VertexID) < uFirst ? 1.0 : uLate);
          }
        `,
        fragmentShader: /* glsl */ `
          uniform float uExposure; varying vec3 vColor;
          void main() {
            vec2 p = gl_PointCoord - 0.5;
            // A round Gaussian that reaches zero at the edge of the point, so no square ever shows.
            float a = exp(-dot(p, p) * 17.0) - 0.0143;
            gl_FragColor = vec4(vColor * uExposure * max(a, 0.0), 1.0);
          }
        `,
      })
    );
    stars.onBeforeRender = () => {
      if (lateAt && starUniforms.uLate.value < 1) starUniforms.uLate.value = Math.min(1, (performance.now() - lateAt) / 1500);
    };
    return { stars, starUniforms };
  }

  const { stars, starUniforms } = catalogue ? catalogueStars() : randomStars();
  stars.renderOrder = -9;
  stars.frustumCulled = false;
  // In the catalogue the stars belong to the map, so they turn with it.
  (catalogue ? panorama : group).add(stars);

  return {
    group, panorama, stars,
    /** Sky brightness. Drop it when a sunlit surface fills the frame, as a real exposure would. */
    setExposure(v) { panoUniforms.uExposure.value = v; starUniforms.uExposure.value = v; },
    setTint(color) { panoUniforms.uTint.value.set(color); },
    setStreak(v) { starUniforms.uStreak.value = v; },
    /** The renderer's pixel ratio, so that star sizes are in CSS pixels. */
    setPixelRatio(v) { starUniforms.uPixelRatio.value = v; },
    /** Keep the sky centred on the camera so it behaves as if infinitely far away. */
    follow(camera) { camera.getWorldPosition(group.position); },
  };
}
