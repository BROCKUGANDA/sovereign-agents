"use client";

import { Suspense, useMemo, useRef } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import { Float, Sparkles, Stars } from "@react-three/drei";
import * as THREE from "three";
import { hashSeed } from "@/lib/utils";

function ConstellationNetwork({ count = 26 }: { count?: number }) {
  const group = useRef<THREE.Group>(null);

  const nodes = useMemo(() => {
    const rnd = (i: number, salt: string) => {
      const h = hashSeed(`node-${i}-${salt}`);
      return (h % 1000) / 1000;
    };
    return Array.from({ length: count }, (_, i) => {
      const r = 3.4 + rnd(i, "r") * 3.4;
      const theta = rnd(i, "t") * Math.PI * 2;
      const phi = (rnd(i, "p") - 0.5) * Math.PI * 0.85;
      return new THREE.Vector3(
        r * Math.cos(theta) * Math.cos(phi),
        r * Math.sin(phi) * 0.75,
        r * Math.sin(theta) * Math.cos(phi) * 0.6 - 1
      );
    });
  }, [count]);

  const lines = useMemo(() => {
    const segs: THREE.Vector3[][] = [];
    for (let i = 0; i < nodes.length; i++) {
      for (let j = i + 1; j < nodes.length; j++) {
        if (nodes[i].distanceTo(nodes[j]) < 2.9) segs.push([nodes[i], nodes[j]]);
      }
    }
    return segs;
  }, [nodes]);

  useFrame((state) => {
    if (group.current) {
      group.current.rotation.y = state.clock.elapsedTime * 0.021;
      group.current.rotation.x = Math.sin(state.clock.elapsedTime * 0.07) * 0.05;
    }
  });

  const lineGeo = useMemo(() => {
    const geo = new THREE.BufferGeometry();
    const pos: number[] = [];
    for (const [a, b] of lines) pos.push(a.x, a.y, a.z, b.x, b.y, b.z);
    geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    return geo;
  }, [lines]);

  return (
    <group ref={group}>
      <lineSegments geometry={lineGeo}>
        <lineBasicMaterial color="#2ee6a8" transparent opacity={0.13} />
      </lineSegments>
      {nodes.map((n, i) => (
        <mesh key={i} position={n}>
          <sphereGeometry args={[i % 5 === 0 ? 0.055 : 0.032, 12, 12]} />
          <meshBasicMaterial color={i % 3 === 0 ? "#3fd9ff" : i % 3 === 1 ? "#2ee6a8" : "#8f7bff"} />
        </mesh>
      ))}
    </group>
  );
}

function FloatingCore({ position, color, secondary, shape }: { position: [number, number, number]; color: string; secondary: string; shape: number }) {
  const ref = useRef<THREE.Mesh>(null);
  useFrame((state, dt) => {
    if (ref.current) {
      ref.current.rotation.y += dt * 0.4;
      ref.current.rotation.x = Math.sin(state.clock.elapsedTime * 0.5) * 0.2;
    }
  });
  return (
    <Float speed={1.4} rotationIntensity={0.5} floatIntensity={1.4}>
      <mesh ref={ref} position={position}>
        {shape === 0 ? (
          <icosahedronGeometry args={[0.34, 0]} />
        ) : shape === 1 ? (
          <octahedronGeometry args={[0.36, 0]} />
        ) : (
          <torusKnotGeometry args={[0.2, 0.065, 100, 14]} />
        )}
        <meshPhysicalMaterial color={color} emissive={color} emissiveIntensity={0.85} metalness={0.6} roughness={0.2} clearcoat={1} />
      </mesh>
      <mesh position={position} scale={1.75}>
        {shape === 1 ? <octahedronGeometry args={[0.36, 0]} /> : <icosahedronGeometry args={[0.34, 0]} />}
        <meshBasicMaterial color={secondary} wireframe transparent opacity={0.28} />
      </mesh>
    </Float>
  );
}

function CameraDrift() {
  useFrame((state) => {
    const { clock, camera } = state;
    camera.position.x = Math.sin(clock.elapsedTime * 0.1) * 0.55;
    camera.position.y = 0.25 + Math.sin(clock.elapsedTime * 0.13) * 0.28;
    camera.lookAt(0, 0, 0);
  });
  return null;
}

export function HeroScene({ className }: { className?: string }) {
  return (
    <div className={className}>
      <Canvas dpr={[1, 1.6]} camera={{ position: [0, 0.25, 7.6], fov: 46 }} gl={{ antialias: true, alpha: true }}>
        <Suspense fallback={null}>
          <ambientLight intensity={0.4} />
          <directionalLight position={[4, 6, 4]} intensity={1.1} color="#dff3ff" />
          <ConstellationNetwork />
          <FloatingCore position={[-2.6, 0.9, 0.4]} color="#2ee6a8" secondary="#3fd9ff" shape={0} />
          <FloatingCore position={[2.7, -0.7, 0.2]} color="#8f7bff" secondary="#e879f9" shape={1} />
          <FloatingCore position={[1.9, 1.6, -1.2]} color="#3fd9ff" secondary="#2ee6a8" shape={2} />
          <FloatingCore position={[-2.2, -1.5, -0.8]} color="#e879f9" secondary="#8f7bff" shape={0} />
          <Stars radius={34} depth={40} count={1700} factor={3.2} saturation={0.4} fade speed={0.6} />
          <Sparkles count={120} scale={[11, 7, 5]} size={1.8} speed={0.22} color="#2ee6a8" opacity={0.5} />
          <CameraDrift />
        </Suspense>
      </Canvas>
    </div>
  );
}
