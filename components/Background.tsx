"use client";

import React, { useState, useRef, Suspense } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import { Points, PointMaterial } from "@react-three/drei";
import { random } from "maath";
import type { Points as ThreePoints } from "three";

const StarBackground = () => {
  const ref = useRef<ThreePoints>(null);
  const [sphere] = useState(() =>
    // Length must be a multiple of 3 (xyz per point), otherwise the last point is NaN.
    random.inSphere(new Float32Array(5001), { radius: 1.2 }) as Float32Array
  );

  useFrame((_state, delta) => {
    if (!ref.current) return;
    ref.current.rotation.x -= delta/10;
    ref.current.rotation.y -= delta/15;
  })


  return (
    <group rotation={[0,0, Math.PI / 4]}>
        <Points
        ref={ref}
        positions={sphere}
        stride={3}
        frustumCulled
        >
            <PointMaterial
                transparent
                color="#fff"
                size={0.002}
                sizeAttenuation={true}
                depthWrite={false}
            />
        </Points>
    </group>
  )
};

const StarsCanvas = () => (
    <div className="w-full h-auto fixed inset-0 z-10">
      <Canvas camera={{position: [0, 0, 1]}}>
      <Suspense fallback={null}>
          <StarBackground />
      </Suspense>
      </Canvas>
    </div>
)

export default StarsCanvas;