"use client";
import { useEffect, useMemo, useRef } from "react";
import { Color, Scene, Fog, PerspectiveCamera, Vector3, Mesh, SphereGeometry, MeshBasicMaterial, Object3D } from "three";
import ThreeGlobe from "three-globe";
import { useThree, ThreeElement, Canvas, extend } from "@react-three/fiber";
import { OrbitControls } from "@react-three/drei";
import countries from "@/data/globe.json";
declare module "@react-three/fiber" {
  interface ThreeElements {
    threeGlobe: ThreeElement<typeof ThreeGlobe>;
  }
}

extend({ ThreeGlobe });

const RING_PROPAGATION_SPEED = 3;
const aspect = 1.2;
const cameraZ = 300;

export type Position = {
  order: number;
  startLat: number;
  startLng: number;
  endLat: number;
  endLng: number;
  arcAlt: number;
  color: string;
};

export type GlobeConfig = {
  pointSize?: number;
  globeColor?: string;
  showAtmosphere?: boolean;
  atmosphereColor?: string;
  atmosphereAltitude?: number;
  emissive?: string;
  emissiveIntensity?: number;
  shininess?: number;
  polygonColor?: string;
  ambientLight?: string;
  directionalLeftLight?: string;
  directionalTopLight?: string;
  pointLight?: string;
  arcTime?: number;
  arcLength?: number;
  rings?: number;
  maxRings?: number;
  initialPosition?: {
    lat: number;
    lng: number;
  };
  autoRotate?: boolean;
  autoRotateSpeed?: number;
};

interface WorldProps {
  globeConfig: GlobeConfig;
  data: Position[];
}

type RingPoint = {
  size: number;
  order: number;
  color: (t: number) => string;
  lat: number;
  lng: number;
};

type MarkerData = {
  lat: number;
  lng: number;
  color: string;
  radius: number;
  height: number;
};

// ~~ HERE IS THE PLACE TO ADJUST PIN AS NECESSARY ~~
const MARKERS: MarkerData[] = [
  { lat: 42.2808, lng: -83.743, color: "white", radius: 1.5, height: 0 },
];

const ARC_STROKES = [0.32, 0.28, 0.3];

export function Globe({ globeConfig, data }: WorldProps) {
  const globeRef = useRef<ThreeGlobe | null>(null);

  const settings = useMemo(
    () => ({
      pointSize: 1,
      atmosphereColor: "#ffffff",
      showAtmosphere: true,
      atmosphereAltitude: 0.1,
      polygonColor: "rgba(255,255,255,0.7)",
      globeColor: "#1d072e",
      emissive: "#000000",
      emissiveIntensity: 0.1,
      shininess: 0.9,
      arcTime: 2000,
      arcLength: 0.9,
      rings: 1,
      maxRings: 3,
      ...globeConfig,
    }),
    [globeConfig]
  );

  // One ring point per unique arc endpoint, fading out as the ring propagates.
  const ringPoints = useMemo<RingPoint[]>(() => {
    const points: RingPoint[] = [];
    for (const arc of data) {
      const rgb = hexToRgb(arc.color) ?? { r: 255, g: 255, b: 255 };
      const color = (t: number) => `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, ${1 - t})`;
      points.push({ size: settings.pointSize, order: arc.order, color, lat: arc.startLat, lng: arc.startLng });
      points.push({ size: settings.pointSize, order: arc.order, color, lat: arc.endLat, lng: arc.endLng });
    }
    return points.filter(
      (p, i, all) => all.findIndex((q) => q.lat === p.lat && q.lng === p.lng) === i
    );
  }, [data, settings.pointSize]);

  useEffect(() => {
    const globe = globeRef.current;
    if (!globe) return;

    const material = globe.globeMaterial() as unknown as {
      color: Color;
      emissive: Color;
      emissiveIntensity: number;
      shininess: number;
    };
    material.color = new Color(settings.globeColor);
    material.emissive = new Color(settings.emissive);
    material.emissiveIntensity = settings.emissiveIntensity;
    material.shininess = settings.shininess;

    globe
      .hexPolygonsData(countries.features)
      .hexPolygonResolution(3)
      .hexPolygonMargin(0.7)
      .showAtmosphere(settings.showAtmosphere)
      .atmosphereColor(settings.atmosphereColor)
      .atmosphereAltitude(settings.atmosphereAltitude)
      .hexPolygonColor(() => settings.polygonColor);

    globe
      .customLayerData(MARKERS)
      .customThreeObject((d: object) => {
        const marker = d as MarkerData;
        const sphere = new Mesh(
          new SphereGeometry(marker.radius),
          new MeshBasicMaterial({ color: marker.color })
        );
        sphere.position.set(0, 0, marker.height);
        return sphere;
      })
      .customThreeObjectUpdate((obj: Object3D, d: object) => {
        const marker = d as MarkerData;
        const coords = globe.getCoords(marker.lat, marker.lng, marker.height);
        if (coords) Object.assign(obj.position, coords);
      });

    globe
      .arcsData(data)
      .arcStartLat((d) => (d as Position).startLat)
      .arcStartLng((d) => (d as Position).startLng)
      .arcEndLat((d) => (d as Position).endLat)
      .arcEndLng((d) => (d as Position).endLng)
      .arcColor((d: object) => (d as Position).color)
      .arcAltitude((d) => (d as Position).arcAlt)
      .arcStroke(() => ARC_STROKES[Math.round(Math.random() * 2)])
      .arcDashLength(settings.arcLength)
      .arcDashInitialGap((d) => (d as Position).order)
      .arcDashGap(15)
      .arcDashAnimateTime(() => settings.arcTime);

    globe
      .ringsData([])
      .ringColor((d: object) => (t: number) => (d as RingPoint).color(t))
      .ringMaxRadius(settings.maxRings)
      .ringPropagationSpeed(RING_PROPAGATION_SPEED)
      .ringRepeatPeriod((settings.arcTime * settings.arcLength) / settings.rings);

    // Pulse rings on a random ~80% of the endpoints every 2 seconds.
    const interval = setInterval(() => {
      const picked = genRandomNumbers(0, data.length, Math.floor((data.length * 4) / 5));
      globe.ringsData(ringPoints.filter((_, i) => picked.includes(i)));
    }, 2000);

    return () => clearInterval(interval);
  }, [data, ringPoints, settings]);

  return <threeGlobe ref={globeRef} />;
}

export function WebGLRendererConfig() {
  const { gl, size } = useThree();

  useEffect(() => {
    gl.setPixelRatio(window.devicePixelRatio);
    gl.setSize(size.width, size.height);
    gl.setClearColor(0xffaaff, 0);
  }, [gl, size.width, size.height]);

  return null;
}

export function World(props: WorldProps) {
  const { globeConfig } = props;
  const scene = useMemo(() => {
    const s = new Scene();
    s.fog = new Fog(0xffffff, 400, 2000);
    return s;
  }, []);
  const camera = useMemo(() => new PerspectiveCamera(50, aspect, 180, 1800), []);

  return (
    <Canvas scene={scene} camera={camera}>
      <WebGLRendererConfig />
      <ambientLight color={globeConfig.ambientLight} intensity={0.6} />
      <directionalLight
        color={globeConfig.directionalLeftLight}
        position={new Vector3(-400, 100, 400)}
      />
      <directionalLight
        color={globeConfig.directionalTopLight}
        position={new Vector3(-200, 500, 200)}
      />
      <pointLight
        color={globeConfig.pointLight}
        position={new Vector3(-200, 500, 200)}
        intensity={0.8}
      />
      <Globe {...props} />
      <OrbitControls
        enablePan={false}
        enableZoom={false}
        minDistance={cameraZ}
        maxDistance={cameraZ}
        autoRotateSpeed={1}
        autoRotate={true}
        minPolarAngle={Math.PI / 3.5}
        maxPolarAngle={Math.PI - Math.PI / 3}
      />
    </Canvas>
  );
}

export function hexToRgb(hex: string) {
  const shorthandRegex = /^#?([a-f\d])([a-f\d])([a-f\d])$/i;
  const full = hex.replace(shorthandRegex, (_m, r, g, b) => r + r + g + g + b + b);

  const result = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(full);
  return result
    ? {
        r: parseInt(result[1], 16),
        g: parseInt(result[2], 16),
        b: parseInt(result[3], 16),
      }
    : null;
}

export function genRandomNumbers(min: number, max: number, count: number) {
  const arr: number[] = [];
  while (arr.length < count) {
    const r = Math.floor(Math.random() * (max - min)) + min;
    if (!arr.includes(r)) arr.push(r);
  }
  return arr;
}
