// The route jump: star streaks that stretch along the view axis, a field-of-view kick and a short glare.
import * as THREE from 'three';
import { clamp, smoothstep, lerp } from './core.js';

const smootherstep = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * t * (t * (t * 6 - 15) + 10); };

/**
 * Streak field attached to the camera. One draw call.
 * @param {THREE.Camera} camera
 * @param {object} [o]
 * @param {number} [o.count=1400]
 * @param {THREE.ColorRepresentation} [o.color]
 */
export function createWarp(camera, { count = 1400, color = 0xdfe8ff } = {}) {
  // Each streak is a line segment: both vertices share an origin, the second is pushed back along z by uStretch.
  const pos = new Float32Array(count * 2 * 3);
  const end = new Float32Array(count * 2);
  const seed = new Float32Array(count * 2);
  let s = 1234567;
  const rand = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
  for (let i = 0; i < count; i++) {
    const a = rand() * Math.PI * 2;
    const r = 0.6 + Math.pow(rand(), 0.7) * 9.0;
    const z = -rand() * 60;
    const k = rand();
    for (let v = 0; v < 2; v++) {
      const o = (i * 2 + v) * 3;
      pos[o] = Math.cos(a) * r; pos[o + 1] = Math.sin(a) * r; pos[o + 2] = z;
      end[i * 2 + v] = v;
      seed[i * 2 + v] = k;
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('aEnd', new THREE.BufferAttribute(end, 1));
  geo.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1));
  const uniforms = {
    uProgress: { value: 0 },  // travels the streaks toward the camera
    uStretch: { value: 0 },   // streak length
    uOpacity: { value: 0 },
    uColor: { value: new THREE.Color(color) },
    uCentred: { value: new THREE.Matrix4() }, // the camera's projection with any view offset taken out
  };
  const lines = new THREE.LineSegments(
    geo,
    new THREE.ShaderMaterial({
      uniforms,
      transparent: true,
      depthWrite: false,
      depthTest: false,
      blending: THREE.AdditiveBlending,
      vertexShader: /* glsl */ `
        attribute float aEnd, aSeed;
        uniform float uProgress, uStretch;
        uniform mat4 uCentred;
        varying float vA;
        void main() {
          vec3 p = position;
          p.z = mod(p.z + uProgress * (40.0 + aSeed * 50.0), 60.0) - 60.0;
          p.z -= aEnd * uStretch * (0.4 + aSeed);
          vA = (1.0 - aEnd * 0.85) * smoothstep(-60.0, -45.0, p.z) * (0.35 + aSeed * 0.65);
          gl_Position = uCentred * modelViewMatrix * vec4(p, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uOpacity; uniform vec3 uColor; varying float vA;
        void main() { gl_FragColor = vec4(uColor * vA * uOpacity * 2.2, 1.0); }
      `,
    })
  );
  // The streaks always converge on the middle of the screen. A page may show an off-centre window of the camera's
  // frame (a view offset, as the narrow layout does to put a planet above the text); drawn with the camera's own
  // projection the streaks would then converge on a point off to one side, or off the screen altogether.
  lines.onBeforeRender = () => {
    const v = camera.view;
    if (!v || !v.enabled) { uniforms.uCentred.value.copy(camera.projectionMatrix); return; }
    const top = camera.near * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2) / camera.zoom * (v.height / v.fullHeight);
    const right = top * (v.width / v.height);
    uniforms.uCentred.value.makePerspective(-right, right, top, -top, camera.near, camera.far, camera.coordinateSystem);
  };
  lines.frustumCulled = false;
  lines.renderOrder = 50;
  lines.visible = false;
  camera.add(lines);

  let active = null;
  /**
   * Play a jump. Call tick(dt) each frame (returned by createWarp).
   * @param {object} o
   * @param {number} [o.duration=0.9]
   * @param {number} [o.fovKick=26]      degrees added at the peak
   * @param {Function} [o.onMid]         called once at the midpoint: swap the scene here, hidden by the glare
   * @param {Function} [o.onDone]
   * @param {object} [o.final]           stage.final uniforms, for the glare and aberration
   * @param {number} [o.flash=0.35]
   * @param {number} [o.aberration=0.06] peak colour fringing; much above 0.1 reads as a glitch, not as light
   * @param {number} [o.streak=1]        peak streak opacity
   * @param {number} [o.attack=0.22]     fraction of the duration spent accelerating
   * @param {number} [o.midAt=0.36]      when the scene swap happens
   * @param {number} [o.exitFrom=0.36]   when the deceleration starts; it runs to the end
   * @param {Function} [o.ready]         if given, the jump holds at full speed just before the swap until it returns true
   */
  function jump({ duration = 0.9, fovKick = 26, onMid, onDone, final = null, flash = 0.35, aberration = 0.06, streak = 1, attack = 0.22, midAt = 0.36, exitFrom = 0.36, ready = null } = {}) {
    if (active) return false;
    active = { t: 0, duration, fovKick, onMid, onDone, final, flash, aberration, streak, attack, midAt, exitFrom, ready, baseFov: camera.fov, mid: false, holding: false, held: 0 };
    lines.visible = true;
    return true;
  }
  function tick(dt) {
    if (!active) return;
    const a = active;
    const next = a.t + dt / a.duration;
    a.holding = !a.mid && next >= a.midAt && !!a.ready && !a.ready();
    if (a.holding) { a.t = a.midAt * 0.999; a.held += dt; } else a.t = next;
    const t = clamp(a.t);
    // Envelope: fast attack, then a long deceleration. Coming out, the streaks shorten first (quadratically,
    // so the last of the length goes slowly), they only fade once they are nearly points, and the lens
    // closes last of all. Nothing stops in the same frame as anything else.
    const attack = smoothstep(0.0, a.attack, t);
    const out = 1.0 - smootherstep(a.exitFrom, 1.0, t);
    const env = attack * out;
    uniforms.uStretch.value = attack * out * out * 22;
    uniforms.uOpacity.value = attack * (1.0 - smootherstep(lerp(a.exitFrom, 1.0, 0.45), 1.0, t)) * a.streak;
    uniforms.uProgress.value += dt * (0.4 + env * 3.2);
    camera.fov = a.baseFov + a.fovKick * attack * Math.pow(out, 1.5);
    camera.updateProjectionMatrix();
    if (a.final) {
      a.final.uAberration.value = env * a.aberration;
      a.final.uFlash.value = a.flash * Math.exp(-Math.pow((t - a.midAt) / 0.07, 2));
    }
    if (!a.mid && t >= a.midAt) { a.mid = true; a.onMid?.(); a.baseFov = a.targetFov ?? a.baseFov; }
    if (a.t >= 1) {
      camera.fov = a.baseFov; camera.updateProjectionMatrix();
      uniforms.uOpacity.value = 0; lines.visible = false;
      if (a.final) { a.final.uAberration.value = 0; a.final.uFlash.value = 0; }
      const done = a.onDone; active = null; done?.();
    }
  }
  return {
    lines, uniforms, jump, tick,
    get busy() { return !!active; },
    /** Tell the running jump which field of view to land on (call inside onMid). */
    landOnFov(fov) { if (active) active.targetFov = fov; },
    /** Position in the running jump, 0..1, or -1 when none is running. */
    get progress() { return active ? clamp(active.t) : -1; },
    /** Seconds the running jump has spent waiting for its destination. */
    get held() { return active && active.holding ? active.held : 0; },
    /** Drive the streaks by hand, for an intro. speed 0..1 sets travel; length and opacity follow it unless given. */
    setManual(speed, dt, { stretch = speed, opacity = speed } = {}) {
      lines.visible = opacity > 0.001 && stretch > 0.0005;
      uniforms.uStretch.value = lerp(0, 22, stretch);
      uniforms.uOpacity.value = opacity;
      uniforms.uProgress.value += dt * (0.4 + speed * 3.2);
    },
  };
}
