// Sun glare: an additive camera-facing sprite in the sun's direction.
// The kit has no visible sun, so this local module supplies one for the limb crest.
import * as THREE from 'three';

const DIST = 900;

export function createGlare() {
  const uniforms = {
    uIntensity: { value: 0 },
    uColor: { value: new THREE.Color(1.0, 0.95, 0.88) },
  };
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(2, 2),
    new THREE.ShaderMaterial({
      uniforms,
      transparent: true,
      depthTest: false,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexShader: /* glsl */ `
        varying vec2 vP;
        void main() { vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
      `,
      fragmentShader: /* glsl */ `
        uniform float uIntensity; uniform vec3 uColor; varying vec2 vP;
        void main() {
          float r = length(vP);
          float core = smoothstep(0.011, 0.004, r) * 40.0;
          float halo = 0.9 / (1.0 + pow(r / 0.035, 2.2)) + 0.035 / (1.0 + pow(r / 0.3, 2.0));
          // Thin horizontal streak, as from an anamorphic lens.
          float streak = exp(-abs(vP.y) * 150.0) * exp(-abs(vP.x) * 5.5) * 0.5;
          float fade = smoothstep(1.0, 0.55, r);
          gl_FragColor = vec4(uColor * (core + halo + streak) * fade * uIntensity, 1.0);
        }
      `,
    })
  );
  mesh.frustumCulled = false;
  mesh.renderOrder = 40;
  mesh.visible = false;

  return {
    mesh,
    /** Place the sprite. size is its half-height as a fraction of the frame height at the camera's current field of view. */
    update(camera, sunDir, intensity, size = 1.1) {
      mesh.visible = intensity > 0.003;
      if (!mesh.visible) return;
      uniforms.uIntensity.value = intensity;
      mesh.position.copy(camera.position).addScaledVector(sunDir, DIST);
      mesh.quaternion.copy(camera.quaternion);
      mesh.scale.setScalar(DIST * Math.tan((camera.fov * Math.PI) / 360) * 2 * size);
    },
  };
}
