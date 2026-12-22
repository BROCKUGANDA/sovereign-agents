"use client";

import { Suspense, useMemo, useRef } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import { Float, Sparkles, Environment, Lightformer, ContactShadows, OrbitControls, Grid } from "@react-three/drei";
import * as THREE from "three";
import type { AgentForm } from "@/lib/types";

/* ── procedural agent geometry ─────────────────────────── */

function Core({ form }: { form: AgentForm }) {
  const group = useRef<THREE.Group>(null);
  const primary = new THREE.Color(form.primary);
  const secondary = new THREE.Color(form.secondary);
  const emissive = primary.clone().multiplyScalar(0.55 + form.glow * 0.75);

  useFrame((state, dt) => {
    if (group.current) {
      group.current.rotation.y += dt * (0.15 + form.speed * 0.5);
      group.current.rotation.x = Math.sin(state.clock.elapsedTime * 0.4) * 0.08;
    }
  });

  const armorScale = 0.8 + form.armor * 0.45;

  return (
    <group ref={group}>
      {form.type === "oracle" && (
        <>
          <mesh>
            <icosahedronGeometry args={[0.95, 0]} />
            <meshPhysicalMaterial
              color={primary}
              emissive={emissive}
              emissiveIntensity={0.9}
              metalness={0.35}
              roughness={0.15}
              transmission={0.45}
              thickness={1.4}
              clearcoat={1}
            />
          </mesh>
          <mesh scale={0.55}>
            <icosahedronGeometry args={[0.95, 1]} />
            <meshBasicMaterial color={secondary} wireframe transparent opacity={0.55} />
          </mesh>
          <mesh position={[0, 0, 1.18]}>
            <sphereGeometry args={[0.16, 24, 24]} />
            <meshBasicMaterial color={form.secondary} />
          </mesh>
        </>
      )}
      {form.type === "sentinel" && (
        <>
          <mesh>
            <octahedronGeometry args={[1.05, 0]} />
            <meshPhysicalMaterial
              color={primary}
              emissive={emissive}
              emissiveIntensity={0.55}
              metalness={0.85}
              roughness={0.22}
              clearcoat={0.8}
            />
          </mesh>
          <mesh scale={armorScale * 0.62} rotation={[0.6, 0.4, 0]}>
            <octahedronGeometry args={[1.05, 0]} />
            <meshBasicMaterial color={secondary} wireframe transparent opacity={0.4} />
          </mesh>
          <mesh rotation={[Math.PI / 2, 0, 0]}>
            <torusGeometry args={[1.55, 0.028, 12, 90]} />
            <meshStandardMaterial color={form.secondary} emissive={secondary} emissiveIntensity={1.6} metalness={0.9} roughness={0.2} />
          </mesh>
        </>
      )}
      {form.type === "nomad" && (
        <>
          <mesh>
            <torusKnotGeometry args={[0.72, 0.22, 160, 18]} />
            <meshPhysicalMaterial
              color={primary}
              emissive={emissive}
              emissiveIntensity={0.8}
              metalness={0.5}
              roughness={0.18}
              clearcoat={1}
            />
          </mesh>
          <mesh>
            <sphereGeometry args={[0.3, 28, 28]} />
            <meshBasicMaterial color={secondary} />
          </mesh>
        </>
      )}
      {form.type === "warden" && (
        <>
          <mesh>
            <sphereGeometry args={[0.82, 40, 40]} />
            <meshPhysicalMaterial
              color={primary}
              emissive={emissive}
              emissiveIntensity={0.7}
              metalness={0.7}
              roughness={0.28}
              clearcoat={0.6}
            />
          </mesh>
          <mesh rotation={[0.5, 0.3, 0.2]}>
            <boxGeometry args={[1.7, 1.7, 1.7]} />
            <meshBasicMaterial color={secondary} wireframe transparent opacity={0.5} />
          </mesh>
          {[0, 1, 2].map((i) => (
            <mesh key={i} rotation={[Math.PI / 2 + i * 0.9, i * 0.7, 0]}>
              <torusGeometry args={[1.35, 0.05, 10, 60]} />
              <meshStandardMaterial color={i % 2 ? form.primary : form.secondary} emissive={i % 2 ? primary : secondary} emissiveIntensity={0.9} metalness={0.95} roughness={0.25} />
            </mesh>
          ))}
        </>
      )}
    </group>
  );
}

function OrbitSystem({ form }: { form: AgentForm }) {
  const ref = useRef<THREE.Group>(null);
  useFrame((_, dt) => {
    if (ref.current) ref.current.rotation.z += dt * 0.08 * (0.4 + form.speed);
  });
  const primary = new THREE.Color(form.primary);
  const secondary = new THREE.Color(form.secondary);
  return (
    <group ref={ref}>
      <mesh rotation={[Math.PI / 2.15, 0, 0]}>
        <torusGeometry args={[2.15, 0.012, 8, 120]} />
        <meshBasicMaterial color={primary} transparent opacity={0.5} />
      </mesh>
      <mesh rotation={[Math.PI / 2.5, 0.5, 0]}>
        <torusGeometry args={[2.55, 0.01, 8, 120]} />
        <meshBasicMaterial color={secondary} transparent opacity={0.35} />
      </mesh>
      {[0, 1, 2].map((i) => (
        <Orbiter key={i} radius={2.15} speed={0.5 + i * 0.35 + form.speed} offset={(i * Math.PI * 2) / 3} color={i % 2 ? form.secondary : form.primary} tilt={-0.07 + i * 0.045} />
      ))}
    </group>
  );
}

function Orbiter({ radius, speed, offset, color, tilt }: { radius: number; speed: number; offset: number; color: string; tilt: number }) {
  const ref = useRef<THREE.Mesh>(null);
  useFrame((state) => {
    if (!ref.current) return;
    const t = state.clock.elapsedTime * speed * 0.35 + offset;
    ref.current.position.set(Math.cos(t) * radius, Math.sin(t) * radius * tilt * 4, Math.sin(t) * radius * Math.sin(t * 0.15));
  });
  return (
    <mesh ref={ref}>
      <sphereGeometry args={[0.055, 16, 16]} />
      <meshBasicMaterial color={color} />
    </mesh>
  );
}

/* ── full avatar ───────────────────────────────────────── */

export function AgentAvatar3D({
  form,
  className,
  interactive = false,
  showFloor = false,
  sparkleDensity = 90,
}: {
  form: AgentForm;
  className?: string;
  interactive?: boolean;
  showFloor?: boolean;
  sparkleDensity?: number;
}) {
  return (
    <div className={className}>
      <Canvas
        dpr={[1, 1.75]}
        camera={{ position: [0, 0.4, 5.4], fov: 42 }}
        gl={{ antialias: true, alpha: true, powerPreference: "high-performance" }}
        style={{ background: "transparent" }}
      >
        <Suspense fallback={null}>
          <ambientLight intensity={0.35} />
          <directionalLight position={[4, 6, 4]} intensity={1.15} color="#cfe6ff" />
          <directionalLight position={[-5, -2, -3]} intensity={0.5} color={form.secondary} />
          <pointLight position={[0, 0, 3]} intensity={0.7} color={form.primary} />

          <Float speed={1.15 + form.speed} rotationIntensity={0.35} floatIntensity={0.85}>
            <Core form={form} />
          </Float>
          <OrbitSystem form={form} />
          <Sparkles count={sparkleDensity} scale={[5.5, 4, 4]} size={2.1} speed={0.28} color={form.primary} opacity={0.55} />
          <Sparkles count={40} scale={[6, 5, 4]} size={3.4} speed={0.14} color={form.secondary} opacity={0.4} />

          {showFloor && (
            <>
              <ContactShadows position={[0, -2.3, 0]} opacity={0.55} scale={9} blur={2.6} far={4} color={form.primary} />
              <Grid
                position={[0, -2.32, 0]}
                args={[14, 14]}
                cellSize={0.55}
                cellColor="rgba(120,140,190,0.14)"
                sectionSize={2.75}
                sectionColor={form.primary}
                sectionThickness={0.7}
                fadeDistance={17}
                fadeStrength={2.4}
                infiniteGrid
              />
            </>
          )}

          <Environment resolution={128}>
            <Lightformer intensity={2.4} position={[0, 4, 3]} scale={[7, 7, 1]} color="#bfe9ff" />
            <Lightformer intensity={1.5} position={[-5, 1, -2]} scale={[5, 5, 1]} color={form.primary} />
            <Lightformer intensity={1.2} position={[5, -1, -1]} scale={[5, 5, 1]} color={form.secondary} />
          </Environment>

          {interactive && (
            <OrbitControls enablePan={false} minDistance={3.4} maxDistance={9} autoRotate autoRotateSpeed={0.85} enableDamping dampingFactor={0.08} />
          )}
        </Suspense>
      </Canvas>
    </div>
  );
}
