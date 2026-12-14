// Photoreal Moon: a global sphere (4k NASA map) plus an optional high-resolution regional patch
// with real vertex relief and ray-marched terrain shadows for close-range shots.
// Convention: object space is Moon-fixed. +Y is the north pole, longitude 0 (the sub-Earth point) faces -X,
// matching three's SphereGeometry UVs for an equirectangular map centred on longitude 0.
import * as THREE from 'three';
import { best, TEXTURES } from './formats.js';

export const MOON_RADIUS_KM = 1737.4;
const TEX = TEXTURES;

/** Unit direction (object space) for a longitude and latitude in degrees. */
export function lonLatToDir(lonDeg, latDeg, target = new THREE.Vector3()) {
  const phi = ((lonDeg + 180) / 360) * Math.PI * 2;
  const theta = ((90 - latDeg) / 180) * Math.PI;
  return target.set(-Math.cos(phi) * Math.sin(theta), Math.cos(theta), Math.sin(phi) * Math.sin(theta));
}

const COMMON = /* glsl */ `
  uniform sampler2D uMap;
  uniform sampler2D uNormalMap;
  uniform vec3 uSunDir;        // object space, toward the sun
  uniform vec3 uCamPos;        // object space
  uniform vec3 uSunColor;      // colour times intensity
  uniform vec3 uFillDir;       // object space, toward the fill source (Earth or a planet)
  uniform vec3 uFillColor;     // colour times intensity
  uniform float uNormalDecode; // 1 / gain used when the normal map was baked
  uniform float uRelief;       // slope exaggeration
  uniform float uLambertMix;   // 0 = pure Lommel-Seeliger, 1 = Lambert
  uniform float uExposure;
  uniform vec3 uTint;
  varying vec3 vDir;           // unit sphere direction, object space
  varying vec3 vPos;           // object space position
  varying vec2 vUv;

  vec3 moonShade(vec3 albedo, vec3 tn, float shadow) {
    vec3 n = normalize(vDir);
    vec3 east = normalize(cross(vec3(0.0, 1.0, 0.0), n));
    vec3 north = cross(n, east);
    tn.xy *= uNormalDecode * uRelief;
    vec3 N = normalize(tn.x * east + tn.y * north + max(tn.z, 0.05) * n);
    vec3 V = normalize(uCamPos - vPos);
    vec3 L = uSunDir;
    float mu0 = max(dot(N, L), 0.0);
    float mu = max(dot(N, V), 0.0);
    // Lommel-Seeliger: no limb darkening, which is what makes regolith read as the Moon and not a grey ball.
    float ls = 2.0 * mu0 / (mu0 + mu + 1e-3);
    float diffuse = mix(ls, mu0, uLambertMix);
    // Opposition surge: a gentle brightening when the sun is behind the viewer.
    float opp = pow(max(dot(V, L), 0.0), 6.0) * 0.18;
    // Geometric terminator so normal-mapped slopes on the night side cannot catch light.
    float geo = smoothstep(-0.015, 0.05, dot(n, L));
    vec3 lit = albedo * uSunColor * (diffuse + opp) * geo * shadow;
    float fill = max(dot(N, uFillDir) * 0.6 + 0.4, 0.0) * smoothstep(-0.2, 0.2, dot(n, uFillDir));
    vec3 col = lit + albedo * uFillColor * fill;
    return col * uTint * uExposure;
  }
`;

function baseUniforms() {
  return {
    uMap: { value: null },
    uNormalMap: { value: null },
    uSunDir: { value: new THREE.Vector3(1, 0, 0) },
    uCamPos: { value: new THREE.Vector3() },
    uSunColor: { value: new THREE.Color(1, 0.98, 0.95).multiplyScalar(1.25) },
    uFillDir: { value: new THREE.Vector3(-1, 0, 0) },
    uFillColor: { value: new THREE.Color(0.55, 0.68, 1.0).multiplyScalar(0.012) },
    uNormalDecode: { value: 1 },
    uRelief: { value: 1 },
    uLambertMix: { value: 0.3 },
    uExposure: { value: 1 },
    uTint: { value: new THREE.Color(1, 1, 1) },
  };
}

function loadTex(loader, file, { srgb = false, aniso = 8 } = {}) {
  const t = loader.load(TEX + best(file));
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = aniso;
  t.wrapS = THREE.RepeatWrapping;
  return t;
}

/**
 * @param {object} o
 * @param {THREE.LoadingManager} [o.manager]
 * @param {'4k'|'2k'} [o.resolution='4k']  global map resolution
 * @param {object|null} [o.tile]  tile metadata (the parsed moon_tile_<name>.json) for the close-range patch
 * @param {number} [o.tileSegments=384]  patch tessellation along longitude
 * @param {number} [o.terrainRelief=1.5] vertical exaggeration of the patch geometry and its shadows
 * @param {boolean} [o.staged=false]  start on the 2k global maps with no patch, which is all a distant view needs;
 *                                    call upgrade(deferredLoader) to bring in the 4k maps and the patch afterwards
 * @param {'jpg'|'webp'} [o.colorExt='jpg']  file type of the colour maps (normal maps stay JPEG 4:4:4)
 * @returns {{ group: THREE.Group, sphere: THREE.Mesh, patch: THREE.Mesh|null, uniforms: object[], update: Function }}
 *
 * The group has radius 1 (scale it as you like). Call update(camera, sunDirWorld, fillDirWorld) every frame.
 */
export function createMoon({ manager, resolution = '4k', tile = null, tileSegments = 384, terrainRelief = 1.5, staged = false, colorExt = 'jpg' } = {}) {
  const loader = new THREE.TextureLoader(manager);
  const group = new THREE.Group();

  const sphereUniforms = {
    ...baseUniforms(),
    uMap: { value: loadTex(loader, `moon_color_${staged ? '2k' : resolution}.${colorExt}`, { srgb: true }) },
    uNormalMap: { value: loadTex(loader, `moon_normal_${staged ? '2k' : resolution}.jpg`) },
    uTileBounds: { value: new THREE.Vector4(2, 2, 2, 2) }, // uv rectangle to cut out, disabled by default
    uTileMix: { value: 1 },   // 0..1: how much of the rectangle has been handed over to the patch
    uMapB: { value: null }, uNormalMapB: { value: null }, uBlend: { value: 0 }, // sharper maps being faded in
  };
  sphereUniforms.uMapB.value = sphereUniforms.uMap.value;
  sphereUniforms.uNormalMapB.value = sphereUniforms.uNormalMap.value;
  sphereUniforms.uNormalDecode.value = 1; // baked at 3x strength, used as is
  sphereUniforms.uRelief.value = 0.8;
  const sphere = new THREE.Mesh(
    new THREE.SphereGeometry(1, 192, 96),
    new THREE.ShaderMaterial({
      uniforms: sphereUniforms,
      vertexShader: /* glsl */ `
        varying vec3 vDir; varying vec3 vPos; varying vec2 vUv;
        void main() {
          vDir = normalize(position); vPos = position; vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        ${COMMON}
        uniform vec4 uTileBounds; // u0, v0, u1, v1
        uniform float uTileMix, uBlend;
        uniform sampler2D uMapB, uNormalMapB;
        float hash12(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * .1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
        void main() {
          // The patch takes the rectangle over as a dissolve: each pixel belongs to the sphere or to the patch.
          if (vUv.x > uTileBounds.x && vUv.x < uTileBounds.z && vUv.y > uTileBounds.y && vUv.y < uTileBounds.w
              && hash12(gl_FragCoord.xy) < uTileMix) discard;
          vec3 albedo = texture2D(uMap, vUv).rgb;
          vec3 tn = texture2D(uNormalMap, vUv).xyz;
          if (uBlend > 0.0) {
            albedo = mix(albedo, texture2D(uMapB, vUv).rgb, uBlend);
            tn = mix(tn, texture2D(uNormalMapB, vUv).xyz, uBlend);
          }
          tn = tn * 2.0 - 1.0;
          gl_FragColor = vec4(moonShade(albedo, tn, 1.0), 1.0);
        }
      `,
    })
  );
  group.add(sphere);

  let patch = null;
  let tileBounds = null, tileSetup = null;
  const uniformSets = [sphereUniforms];
  if (tile) {
    const u0 = (tile.lon0 + 180) / 360, u1 = (tile.lon1 + 180) / 360;
    const v0 = (tile.lat0 + 90) / 180, v1 = (tile.lat1 + 90) / 180;
    // Cut the patch area out of the sphere, slightly inset so the two overlap by a hair.
    const eps = 0.0006;
    tileBounds = [u0 + eps, v0 + eps, u1 - eps, v1 - eps];
    sphereUniforms.uTileBounds.value.set(...tileBounds);
    sphereUniforms.uTileMix.value = staged ? 0 : 1;

    const segX = tileSegments;
    const segY = Math.max(8, Math.round(segX * (tile.lat1 - tile.lat0) / (tile.lon1 - tile.lon0)));
    const pos = new Float32Array((segX + 1) * (segY + 1) * 3);
    const uv = new Float32Array((segX + 1) * (segY + 1) * 2);
    const dir = new THREE.Vector3();
    let p = 0, q = 0;
    for (let j = 0; j <= segY; j++) {
      const ty = j / segY;
      for (let i = 0; i <= segX; i++) {
        const tx = i / segX;
        lonLatToDir(tile.lon0 + (tile.lon1 - tile.lon0) * tx, tile.lat0 + (tile.lat1 - tile.lat0) * ty, dir);
        pos[p++] = dir.x; pos[p++] = dir.y; pos[p++] = dir.z;
        uv[q++] = tx; uv[q++] = ty;
      }
    }
    const idx = [];
    for (let j = 0; j < segY; j++) for (let i = 0; i < segX; i++) {
      const a = j * (segX + 1) + i, b = a + 1, c = a + segX + 1, d = c + 1;
      idx.push(a, b, c, b, d, c);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    geo.setIndex(idx);
    geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1.02);

    const lonSpan = THREE.MathUtils.degToRad(tile.lon1 - tile.lon0);
    const latSpan = THREE.MathUtils.degToRad(tile.lat1 - tile.lat0);
    tileSetup = {
      height: (t) => { t.anisotropy = 8; t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; },
      color: (t) => { t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 16; t.wrapS = THREE.ClampToEdgeWrapping; },
      normal: (t) => { t.anisotropy = 16; t.wrapS = THREE.ClampToEdgeWrapping; },
    };
    const tileFile = { height: `moon_tile_${tile.name}_height.png`, color: `moon_tile_${tile.name}_color.${colorExt}`, normal: `moon_tile_${tile.name}_normal.jpg` };
    tileSetup.file = tileFile;
    const tileTex = (k) => { if (staged) return null; const t = loader.load(TEX + best(tileFile[k])); tileSetup[k](t); return t; };
    const heightTex = tileTex('height'), colorTex = tileTex('color'), normalTex = tileTex('normal');

    const patchUniforms = {
      ...baseUniforms(),
      uMap: { value: colorTex },
      uNormalMap: { value: normalTex },
      uHeightMap: { value: heightTex },
      uHeightMinKm: { value: tile.heightMinKm },
      uHeightRangeKm: { value: tile.heightMaxKm - tile.heightMinKm },
      uTerrain: { value: terrainRelief },
      uUvPerKm: { value: new THREE.Vector2(1 / (lonSpan * MOON_RADIUS_KM), 1 / (latSpan * MOON_RADIUS_KM)) },
      uShadowReach: { value: 1 },
      uTileMix: sphereUniforms.uTileMix,
    };
    patchUniforms.uNormalDecode.value = 1 / tile.normalGain;
    patchUniforms.uRelief.value = terrainRelief;
    const steps = 20;
    patch = new THREE.Mesh(
      geo,
      new THREE.ShaderMaterial({
        uniforms: patchUniforms,
        vertexShader: /* glsl */ `
          uniform sampler2D uHeightMap;
          uniform float uHeightMinKm, uHeightRangeKm, uTerrain;
          varying vec3 vDir; varying vec3 vPos; varying vec2 vUv;
          void main() {
            vDir = normalize(position); vUv = uv;
            float hKm = texture2D(uHeightMap, uv).r * uHeightRangeKm + uHeightMinKm;
            // Fade relief to the reference sphere at the tile border so it meets the global sphere.
            float edge = smoothstep(0.0, 0.035, min(min(uv.x, 1.0 - uv.x), min(uv.y, 1.0 - uv.y)));
            vPos = vDir * (1.0 + hKm * uTerrain * edge / ${MOON_RADIUS_KM.toFixed(1)});
            gl_Position = projectionMatrix * modelViewMatrix * vec4(vPos, 1.0);
          }
        `,
        fragmentShader: /* glsl */ `
          ${COMMON}
          uniform sampler2D uHeightMap;
          uniform float uHeightMinKm, uHeightRangeKm, uTerrain, uShadowReach, uTileMix;
          uniform vec2 uUvPerKm;
          float heightKm(vec2 uv) { return (texture2D(uHeightMap, uv).r * uHeightRangeKm + uHeightMinKm) * uTerrain; }
          float hash12(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * .1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
          // March the height field toward the sun. This is what produces the long terminator shadows.
          float terrainShadow() {
            vec3 n = normalize(vDir);
            float sU = dot(uSunDir, n);
            if (sU > 0.45 || sU < -0.05) return 1.0;
            vec3 east = normalize(cross(vec3(0.0, 1.0, 0.0), n));
            vec3 north = cross(n, east);
            float cosLat = max(sqrt(1.0 - n.y * n.y), 0.05);
            vec2 dirUv = vec2(dot(uSunDir, east) * uUvPerKm.x / cosLat, dot(uSunDir, north) * uUvPerKm.y);
            float h0 = heightKm(vUv);
            float shadow = 1.0;
            float t = 0.0;
            float stepKm = 1.2 * uShadowReach;
            float jitter = hash12(gl_FragCoord.xy);
            t += stepKm * jitter;
            for (int i = 0; i < ${steps}; i++) {
              vec2 uv = vUv + dirUv * t;
              // Ray height above the reference sphere: rises with sun elevation and with the planet curving away.
              float ray = h0 + sU * t + t * t / (2.0 * ${MOON_RADIUS_KM.toFixed(1)}) + 0.05;
              float d = heightKm(uv) - ray;
              shadow = min(shadow, 1.0 - smoothstep(0.0, 0.02 * t + 0.03, d));
              stepKm *= 1.16;
              t += stepKm;
            }
            return shadow;
          }
          void main() {
            if (uTileMix < 1.0 && hash12(gl_FragCoord.xy) >= uTileMix) discard;
            vec3 albedo = texture2D(uMap, vUv).rgb;
            vec3 tn = texture2D(uNormalMap, vUv).xyz * 2.0 - 1.0;
            gl_FragColor = vec4(moonShade(albedo, tn, terrainShadow()), 1.0);
          }
        `,
      })
    );
    patch.frustumCulled = false;
    patch.visible = !staged;
    group.add(patch);
    uniformSets.push(patchUniforms);
  }

  const inv = new THREE.Matrix4();
  const tmp = new THREE.Vector3();
  const rot = new THREE.Matrix3();
  // Fades for the staged upgrade, advanced from update() on the wall clock.
  const tweens = [];
  const fade = (uniform, ms) => new Promise((resolve) => tweens.push({ uniform, ms, t0: performance.now(), resolve }));
  function runTweens() {
    const now = performance.now();
    for (let i = tweens.length - 1; i >= 0; i--) {
      const w = tweens[i], k = Math.min(1, (now - w.t0) / w.ms);
      w.uniform.value = k * k * (3 - 2 * k);
      if (k >= 1) { tweens.splice(i, 1); w.resolve(); }
    }
  }
  /** Push camera, sun and fill directions (world space) into the shaders. */
  function update(camera, sunDirWorld, fillDirWorld = null) {
    if (tweens.length) runTweens();
    group.updateMatrixWorld();
    inv.copy(group.matrixWorld).invert();
    rot.setFromMatrix4(inv);
    for (const u of uniformSets) {
      u.uCamPos.value.copy(camera.getWorldPosition(tmp)).applyMatrix4(inv);
      u.uSunDir.value.copy(sunDirWorld).applyMatrix3(rot).normalize();
      if (fillDirWorld) u.uFillDir.value.copy(fillDirWorld).applyMatrix3(rot).normalize();
    }
  }
  /** Set a uniform on both the sphere and the patch. */
  function set(name, fn) { for (const u of uniformSets) if (u[name]) fn(u[name].value, u[name]); }

  /**
   * Staged only. upgradeTile() brings in the regional patch, upgradeGlobal() the 4k global maps; upgrade() does
   * both, patch first, because close range needs the patch long before a distant view can tell 2k from 4k.
   * Every texture is on the GPU before it is used and is then faded in, so nothing pops and no frame stalls.
   */
  let tileDone = !staged || !patch, globalDone = !staged;
  let tileJob = null, globalJob = null, tileIn = tileDone;
  function upgradeTile(deferred, fadeMs = 900) {
    if (tileDone) return Promise.resolve();
    tileJob ??= Promise.all(['height', 'color', 'normal'].map((k) => deferred.load(TEX + best(tileSetup.file[k]), tileSetup[k], 'tile'))).then(([h, c, n]) => {
      const pu = patch.material.uniforms;
      pu.uHeightMap.value = h; pu.uMap.value = c; pu.uNormalMap.value = n;
      patch.visible = true;
      tileIn = true;
      return fade(sphereUniforms.uTileMix, fadeMs);
    }).then(() => { tileDone = true; });
    return tileJob;
  }
  function upgradeGlobal(deferred, fadeMs = 900) {
    if (globalDone) return Promise.resolve();
    const setup = (srgb) => (t) => { if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.wrapS = THREE.RepeatWrapping; };
    globalJob ??= Promise.all([
      deferred.load(TEX + best(`moon_color_${resolution}.${colorExt}`), setup(true), 'global'),
      deferred.load(TEX + best(`moon_normal_${resolution}.jpg`), setup(false), 'global'),
    ]).then(([c4, n4]) => {
      sphereUniforms.uMapB.value = c4; sphereUniforms.uNormalMapB.value = n4;
      return fade(sphereUniforms.uBlend, fadeMs).then(() => {
        const old = [sphereUniforms.uMap.value, sphereUniforms.uNormalMap.value];
        sphereUniforms.uMap.value = c4; sphereUniforms.uNormalMap.value = n4;
        sphereUniforms.uBlend.value = 0;
        for (const t of old) t.dispose();
        globalDone = true;
      });
    });
    return globalJob;
  }
  const upgrade = (deferred) => upgradeTile(deferred).then(() => upgradeGlobal(deferred));

  return {
    group, sphere, patch, uniforms: uniformSets, update, set, upgrade, upgradeTile, upgradeGlobal,
    get upgraded() { return tileDone && globalDone; },
    get tileReady() { return tileDone; },
    /** The patch is drawn (it may still be dissolving in). Close range is safe to show from here on. */
    get tileShown() { return tileIn; },
  };
}

/** Fetch tile metadata written by the bake script. */
export async function loadTileMeta(name) {
  const r = await fetch(`${TEX}moon_tile_${name}.json`);
  return r.json();
}
