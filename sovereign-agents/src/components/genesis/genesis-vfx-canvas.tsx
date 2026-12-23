"use client";

/**
 * Tier-driven WebGL genesis stage. Loaded lazily (ssr: false) by GenesisStage.
 * Every effect is parameterized by tier color/rank/stage — no per-agent
 * hardcoded animation. Pauses when off-screen or when the tab is hidden.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";

function seeded(seed: string) {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return () => {
    h += 0x6d2b79f5;
    let t = h;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function ParticleField({ color, accent, count, progress, seed }: { color: string; accent: string; count: number; progress: number; seed: string }) {
  const group = useRef<THREE.Group>(null);
  const positions = useMemo(() => {
    const rnd = seeded(seed);
    const arr = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const theta = rnd() * Math.PI * 2;
      const phi = Math.acos(2 * rnd() - 1);
      const r = 1.1 + rnd() * 2.4;
      arr[i * 3] = Math.sin(phi) * Math.cos(theta) * r;
      arr[i * 3 + 1] = Math.cos(phi) * r * 0.85;
      arr[i * 3 + 2] = Math.sin(phi) * Math.sin(theta) * r;
    }
    return arr;
  }, [count, seed]);

  useFrame((state) => {
    if (!group.current) return;
    const t = state.clock.elapsedTime;
    group.current.rotation.y = t * 0.09;
    group.current.rotation.x = Math.sin(t * 0.2) * 0.12;
    const assemble = Math.min(1, 0.35 + progress * 1.25);
    group.current.scale.setScalar(0.7 + assemble * 0.35);
  });

  return (
    <group ref={group}>
      <points>
        <bufferGeometry>
          <bufferAttribute attach="attributes-position" args={[positions, 3]} />
        </bufferGeometry>
        <pointsMaterial size={0.035} color={color} transparent opacity={0.85} sizeAttenuation depthWrite={false} blending={THREE.AdditiveBlending} />
      </points>
      <points>
        <bufferGeometry>
          <bufferAttribute attach="attributes-position" args={[positions.slice(0, Math.floor(count / 3) * 3), 3]} />
        </bufferGeometry>
        <pointsMaterial size={0.06} color={accent} transparent opacity={0.6} sizeAttenuation depthWrite={false} blending={THREE.AdditiveBlending} />
      </points>
    </group>
  );
}

function OrbitalRings({ color, accent, rank, progress }: { color: string; accent: string; rank: number; progress: number }) {
  const group = useRef<THREE.Group>(null);
  useFrame((state) => {
    if (!group.current) return;
    const t = state.clock.elapsedTime;
    group.current.children.forEach((child, i) => {
      child.rotation.x = Math.PI / 2 + Math.sin(t * (0.22 + i * 0.06)) * 0.35;
      child.rotation.y = t * (0.16 + i * 0.07) * (i % 2 ? -1 : 1);
    });
    group.current.scale.setScalar(0.72 + Math.min(1, progress * 1.4) * 0.34);
  });
  const rings = Math.min(5, rank + 1);
  return (
    <group ref={group}>
      {Array.from({ length: rings }, (_, i) => (
        <mesh key={i}>
          <torusGeometry args={[1.25 + i * 0.26, 0.008 + (i === 0 ? 0.006 : 0), 8, 96]} />
          <meshBasicMaterial color={i % 2 ? accent : color} transparent opacity={0.55 - i * 0.07} blending={THREE.AdditiveBlending} depthWrite={false} />
        </mesh>
      ))}
    </group>
  );
}

function Core({ color, accent, stage, rank, progress }: { color: string; accent: string; stage: number; rank: number; progress: number }) {
  const mesh = useRef<THREE.Mesh>(null);
  useFrame((state) => {
    if (!mesh.current) return;
    const t = state.clock.elapsedTime;
    mesh.current.rotation.y = t * 0.25;
    mesh.current.rotation.x = t * 0.12;
    const pulse = 1 + Math.sin(t * 1.7) * 0.035;
    const target = stage >= 3 ? 1.05 : 0.72;
    mesh.current.scale.setScalar(target * pulse * (0.7 + progress * 0.35));
  });
  return (
    <mesh ref={mesh}>
      <icosahedronGeometry args={[0.72 + rank * 0.035, rank >= 4 ? 2 : 1]} />
      <meshStandardMaterial color={color} emissive={accent} emissiveIntensity={0.35 + stage * 0.06} metalness={0.85} roughness={0.22} wireframe={rank >= 4} transparent opacity={0.82} />
    </mesh>
  );
}

function Portal({ accent, progress }: { accent: string; progress: number }) {
  const mesh = useRef<THREE.Mesh>(null);
  useFrame((state) => {
    if (!mesh.current) return;
    const t = state.clock.elapsedTime;
    mesh.current.rotation.z = t * 0.18;
    mesh.current.scale.setScalar(0.8 + progress * 0.6);
  });
  return (
    <mesh ref={mesh} position={[0, 0, -1.3]}>
      <ringGeometry args={[1.75, 2.15, 72]} />
      <meshBasicMaterial color={accent} transparent opacity={0.22 + progress * 0.18} side={THREE.DoubleSide} blending={THREE.AdditiveBlending} depthWrite={false} />
    </mesh>
  );
}

function CameraRig({ rank, camera }: { rank: number; camera: "hold" | "slow_orbit" | "orbit" | "push_in" | "sweep" }) {
  /* R3F's camera is owned by the R3F runtime; mutating it per frame is the
     standard camera-rig pattern (see src/components/three/hero-scene.tsx). */
  const cam = useThree((state) => state.camera);
  useFrame((state) => {
    const t = state.clock.elapsedTime;
    const speed = camera === "orbit" ? 0.22 : camera === "slow_orbit" ? 0.12 : camera === "sweep" ? 0.3 : 0.06;
    const radius = camera === "push_in" ? 4.9 - Math.sin(Math.min(Math.PI, t * 0.35)) * 0.45 : 5.2;
    const angle = t * speed;
    cam.position.set(
      Math.sin(angle) * radius,
      (camera === "sweep" ? 0.9 : 0.35) + Math.sin(t * 0.3) * 0.12,
      Math.cos(angle) * radius
    );
    cam.lookAt(0, 0.05 + rank * 0.01, 0);
  });
  return null;
}

export interface GenesisVfxCanvasProps {
  tierId: string;
  color: string;
  accent: string;
  rank: number;
  stage: number;
  quality: "high" | "medium" | "low";
  camera: "hold" | "slow_orbit" | "orbit" | "push_in" | "sweep";
  seed: string;
  className?: string;
}

export default function GenesisVfxCanvas({ tierId, color, accent, rank, stage, quality, camera, seed, className }: GenesisVfxCanvasProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState(true);
  const [visible, setVisible] = useState(true);

  useEffect(() => {
    const el = hostRef.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver((entries) => setVisible(entries[0]?.isIntersecting ?? true), { threshold: 0.05 });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    const onVis = () => setActive(!document.hidden);
    onVis();
    document.addEventListener("visibilitychange", onVis);
    return () => document.removeEventListener("visibilitychange", onVis);
  }, []);

  const progress = Math.min(1, Math.max(0, stage / 6));
  const particles = quality === "low" ? 420 : quality === "medium" ? 900 : 1500;
  const dpr: [number, number] = quality === "low" ? [1, 1] : quality === "medium" ? [1, 1.4] : [1, 1.8];
  const running = active && visible;

  return (
    <div ref={hostRef} className={className} data-tier={tierId} data-vfx-quality={quality} aria-hidden="true">
      <Canvas
        frameloop={running ? "always" : "demand"}
        dpr={dpr}
        camera={{ position: [0, 0.4, 5.2], fov: 42 }}
        gl={{ antialias: quality !== "low", alpha: true, powerPreference: "low-power" }}
      >
        <ambientLight intensity={0.4} />
        <pointLight position={[3, 3, 4]} intensity={2.2} color={color} />
        <pointLight position={[-3, -2, -3]} intensity={1.4} color={accent} />
        <CameraRig rank={rank} camera={camera} />
        <ParticleField color={color} accent={accent} count={particles} progress={progress} seed={seed} />
        <OrbitalRings color={color} accent={accent} rank={rank} progress={progress} />
        <Core color={color} accent={accent} stage={stage} rank={rank} progress={progress} />
        {rank >= 4 && <Portal accent={accent} progress={progress} />}
      </Canvas>
    </div>
  );
}
