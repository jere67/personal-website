// Shared stage for the redesign prototypes: renderer, post chain, frame loop, URL params.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { lite } from './formats.js';

const search = new URLSearchParams(location.search);

/** URL switches shared by every prototype.
 *  ?still=1   skip the intro, freeze idle motion and time, for deterministic screenshots
 *  ?intro=1   force the intro even if it already played this session
 *  ?fps=1     show a frame-time readout
 *  ?tier=high|medium   force a quality tier
 *  ?route=... ?station=...   prototype specific, read through params.get()
 */
export const params = {
  still: search.get('still') === '1',
  forceIntro: search.get('intro') === '1',
  fps: search.get('fps') === '1',
  tier: search.get('tier'),
  get: (k, fallback = null) => search.get(k) ?? fallback,
  num: (k, fallback) => (search.has(k) ? parseFloat(search.get(k)) : fallback),
};

// Must match the key the pre-paint script in app/layout.tsx reads.
const INTRO_KEY = 'intro-played';
/** True when the full intro should play: once per browser session, never in still mode or under reduced motion. */
export function introShouldPlay(key = INTRO_KEY) {
  if (params.still) return false;
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return false;
  if (params.forceIntro) return true;
  return sessionStorage.getItem(key) !== '1';
}
export function markIntroPlayed(key = INTRO_KEY) {
  sessionStorage.setItem(key, '1');
}

export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const lerp = (a, b, t) => a + (b - a) * t;
export const smoothstep = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const easeOutExpo = (t) => (t >= 1 ? 1 : 1 - Math.pow(2, -10 * t));
export const easeInOutCubic = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
/** Frame-rate independent exponential damping toward a target. */
export const damp = (current, target, lambda, dt) => lerp(current, target, 1 - Math.exp(-lambda * dt));

const FinalShader = {
  uniforms: {
    tDiffuse: { value: null },
    uTime: { value: 0 },
    uGrain: { value: 0.035 },
    uVignette: { value: 0.3 },
    uAberration: { value: 0.0 },
    uFlash: { value: 0.0 },
    uFlashColor: { value: new THREE.Color(1, 1, 1) },
    uExposure: { value: 1.0 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float uTime, uGrain, uVignette, uAberration, uFlash, uExposure;
    uniform vec3 uFlashColor;
    varying vec2 vUv;
    float hash(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * .1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
    void main() {
      vec2 c = vUv - 0.5;
      float r2 = dot(c, c);
      vec3 col;
      if (uAberration > 0.0001) {
        vec2 off = c * r2 * uAberration;
        col.r = texture2D(tDiffuse, vUv + off).r;
        col.g = texture2D(tDiffuse, vUv).g;
        col.b = texture2D(tDiffuse, vUv - off).b;
      } else {
        col = texture2D(tDiffuse, vUv).rgb;
      }
      col *= uExposure;
      col *= 1.0 - uVignette * smoothstep(0.12, 0.75, r2);
      col += uFlashColor * uFlash;
      // Film grain in scene-linear space, stronger in the mids than in pure black.
      float g = hash(gl_FragCoord.xy + fract(uTime) * 917.0) - 0.5;
      col += g * uGrain * (0.25 + sqrt(max(col.g, 0.0)));
      gl_FragColor = vec4(max(col, 0.0), 1.0);
    }
  `,
};

/**
 * Create the renderer, post chain and frame loop.
 * @param {object} o
 * @param {HTMLElement} o.container  element the canvas fills (it is observed for resize)
 * @param {number} [o.fov=30]        vertical field of view in degrees
 * @param {object} [o.bloom]         { strength, radius, threshold }
 */
export function createStage({ container, fov = 30, near = 0.001, far = 5000, bloom = {} } = {}) {
  const tier = params.tier || (navigator.hardwareConcurrency && navigator.hardwareConcurrency <= 4 ? 'medium' : 'high');
  // How many pixels are drawn. Three limits, the lowest wins:
  //  - the screen's own density, capped at 1.75 (measured: 2x drops frames on a laptop GPU, 1.75x does not);
  //  - a pixel budget, so that a very large window does not cost more than a laptop screen does;
  //  - the governor below, which lowers the resolution on a machine that cannot hold its frame rate.
  const PIXEL_BUDGET = tier === 'high' ? 4.6e6 : 2.4e6;
  let governor = 1; // 1 = full quality; each step down multiplies it by 0.82
  const ratioFor = (w, h) => Math.max(0.75, Math.min(devicePixelRatio, tier === 'high' ? 1.75 : lite ? 1.5 : 1.25, Math.sqrt(PIXEL_BUDGET / (w * h))) * governor);

  const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance', stencil: false });
  renderer.setPixelRatio(ratioFor(innerWidth, innerHeight));
  renderer.toneMapping = THREE.ACESFilmicToneMapping; // applied by OutputPass
  renderer.toneMappingExposure = 1.0;
  renderer.setClearColor(0x000000, 1);
  const canvas = renderer.domElement;
  canvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block';
  canvas.setAttribute('aria-hidden', 'true');
  container.appendChild(canvas);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(fov, 1, near, far);

  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  const bloomPass = new UnrealBloomPass(new THREE.Vector2(1, 1), bloom.strength ?? 0.22, bloom.radius ?? 0.5, bloom.threshold ?? 1.0);
  if (tier !== 'high') bloomPass.resolution.set(512, 512);
  composer.addPass(bloomPass);
  const finalPass = new ShaderPass(FinalShader);
  composer.addPass(finalPass);
  composer.addPass(new OutputPass());

  const size = { w: 1, h: 1 };
  const resize = () => {
    const w = Math.max(1, container.clientWidth), h = Math.max(1, container.clientHeight);
    size.w = w; size.h = h;
    const ratio = ratioFor(w, h);
    if (ratio !== renderer.getPixelRatio()) { renderer.setPixelRatio(ratio); composer.setPixelRatio(ratio); }
    renderer.setSize(w, h, false);
    composer.setSize(w, h);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    for (const cb of resizeCbs) cb(w, h);
  };
  const resizeCbs = new Set();
  new ResizeObserver(resize).observe(container);

  // Governor: when more than a third of the frames over a second and a half run slower than about 40 a second,
  // the resolution steps down, then the judging starts again after a pause. It never steps back up: a machine that
  // could not hold a resolution once will not hold it a minute later, and hunting between two sizes is worse than
  // either. Single slow frames (a texture upload, a shader compile) are far below the threshold.
  // "Slow" is judged against the display's own rhythm (the shortest frame seen), not against 60 a second: a
  // browser that caps drawing at 30 a second, as a phone in low power mode does, is not a slow machine, and a
  // lower resolution would not make it any faster.
  let gSlow = 0, gAll = 0, gHold = 2, cadence = 1 / 30;
  const govern = (rawDt) => {
    if (params.still || document.hidden) return;
    if (rawDt > 0.004) cadence = Math.min(cadence, rawDt / pace);
    if (gHold > 0) { gHold -= rawDt; return; }
    gAll += rawDt;
    if (rawDt > Math.max(0.024, cadence * 1.45) * pace) gSlow += rawDt;
    if (gAll < 1.5) return;
    if (gSlow > gAll * 0.34 && governor > 0.5) {
      governor *= 0.82;
      resize();
      gHold = 2;
    }
    gSlow = gAll = 0;
  };

  // Frame loop. Time is frozen in still mode so screenshots are reproducible.
  const frameCbs = new Set();
  let last = performance.now(), time = 0, running = true, frames = 0;
  const meter = params.fps ? makeMeter() : null;
  let pace = 1, tick = 0;
  const loop = (now) => {
    if (!running) return;
    // Paced down, every other display frame is skipped outright: no callbacks, no render.
    if (pace > 1 && tick++ % pace) return;
    const rawDt = Math.min(0.1, (now - last) / 1000);
    last = now;
    const dt = params.still ? 0 : rawDt;
    time += dt;
    govern(rawDt);
    for (const cb of frameCbs) cb(dt, time);
    finalPass.uniforms.uTime.value = params.still ? 0.37 : time;
    composer.render();
    frames++;
    if (meter) meter.tick(rawDt, renderer);
  };
  renderer.setAnimationLoop(loop);
  // The loop stops while the page is hidden, and while it is paused (the editor pauses its preview when the preview
  // is out of sight; nothing on the public site pauses it).
  let paused = false;
  const syncRunning = () => {
    running = !document.hidden && !paused;
    last = performance.now();
    renderer.setAnimationLoop(running ? loop : null);
  };
  document.addEventListener('visibilitychange', syncRunning);

  // Damped pointer position in -1..1 for parallax.
  const pointer = { x: 0, y: 0, tx: 0, ty: 0 };
  let lastPointerAt = 0;
  addEventListener('pointermove', (e) => {
    lastPointerAt = performance.now();
    pointer.tx = (e.clientX / innerWidth) * 2 - 1;
    pointer.ty = (e.clientY / innerHeight) * 2 - 1;
  });
  frameCbs.add((dt) => {
    pointer.x = damp(pointer.x, params.still ? 0 : pointer.tx, 3, dt || 0.016);
    pointer.y = damp(pointer.y, params.still ? 0 : pointer.ty, 3, dt || 0.016);
  });

  resize();
  return {
    renderer, scene, camera, composer, bloomPass, tier, size, pointer,
    /** 1 at full quality; lower once the governor has stepped the resolution down. */
    get quality() { return governor; },
    /** For tests: step the resolution down as the governor would. */
    stepDown() { governor *= 0.82; resize(); },
    final: finalPass.uniforms,
    onFrame: (cb) => { frameCbs.add(cb); return () => frameCbs.delete(cb); },
    onResize: (cb) => { resizeCbs.add(cb); cb(size.w, size.h); },
    get time() { return time; },
    get frames() { return frames; },
    /** Render every n-th display frame. Use 2 while the picture is at rest, 1 whenever anything moves. */
    setPace(n) { pace = n; },
    setPaused(on) { if (paused !== !!on) { paused = !!on; syncRunning(); } },
    get pace() { return pace; },
    get lastPointerAt() { return lastPointerAt; },
    /** Compile every material now so the first real frame and the first jump do not hitch. */
    warmUp: async () => {
      try { await renderer.compileAsync(scene, camera); } catch { renderer.compile(scene, camera); }
      // Upload every texture now, including those on hidden objects. Otherwise the first frame that shows a
      // large map (the 4k regional tile, the Earth) stalls for a few hundred milliseconds in mid-flight.
      const seen = new Set();
      const upload = (t) => { if (t?.isTexture && t.image && !seen.has(t)) { seen.add(t); renderer.initTexture(t); } };
      scene.traverse((o) => {
        for (const m of [].concat(o.material ?? [])) {
          for (const k in m) upload(m[k]);
          if (m.uniforms) for (const k in m.uniforms) upload(m.uniforms[k]?.value);
        }
      });
      upload(scene.background); upload(scene.environment);
    },
  };
}

function makeMeter() {
  const el = document.createElement('div');
  el.style.cssText = 'position:fixed;left:8px;bottom:8px;z-index:9999;font:11px/1.3 ui-monospace,Menlo,monospace;color:#9f9;background:rgba(0,0,0,.7);padding:4px 6px;pointer-events:none;white-space:pre';
  document.body.appendChild(el);
  const samples = [];
  let acc = 0;
  return {
    tick(dt, renderer) {
      samples.push(dt * 1000);
      if (samples.length > 240) samples.shift();
      acc += dt;
      if (acc < 0.5) return;
      acc = 0;
      const sorted = [...samples].sort((a, b) => a - b);
      const avg = samples.reduce((a, b) => a + b, 0) / samples.length;
      const p95 = sorted[Math.floor(sorted.length * 0.95)];
      const info = renderer.info;
      el.textContent = `${(1000 / avg).toFixed(0)} fps  avg ${avg.toFixed(1)} ms  p95 ${p95.toFixed(1)} ms\ncalls ${info.render.calls}  tris ${(info.render.triangles / 1000).toFixed(0)}k  dpr ${renderer.getPixelRatio().toFixed(2)}`;
      window.__perf = { avg, p95, calls: info.render.calls, triangles: info.render.triangles };
    },
  };
}
