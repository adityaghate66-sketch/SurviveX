// Coastal District 001 - world contents (no Canvas).
// Extracted from CoastalDistrict.jsx so App can compose the coastal world
// inside the shared game Canvas for Mission 002.

import { Suspense, useEffect, useMemo, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { Sky } from "@react-three/drei";
import * as THREE from "three";

import TerrainMesh from "./TerrainMesh.jsx";
import Beach from "./Beach.jsx";
import River from "./River.jsx";
import Ocean from "./Ocean.jsx";
import Roads from "./Roads.jsx";
import ResidentialArea from "./ResidentialArea.jsx";
import Beachfront from "./Beachfront.jsx";
import CityBuildings from "./CityBuildings.jsx";
import BuildingInteriors from "./BuildingInteriors.jsx";
import FireHazard from "./FireHazard.jsx";
import Vegetation from "./Vegetation.jsx";
import StreetFurniture from "./StreetFurniture.jsx";
import BeachDetails from "./BeachDetails.jsx";
import HarbourDetails from "./HarbourDetails.jsx";
import ResidentialDetails from "./ResidentialDetails.jsx";
import HillRiverDetails from "./HillRiverDetails.jsx";
import DistanceLODGroup from "./DistanceLODGroup.jsx";
import { configurePerformance } from "./LODManager.jsx";
import { WALKABLE_BOUNDS } from "./coastalBounds.js";

const SUN_POSITION = [220, 185, 160];

const CLOUD_PUFFS = [
  [-240, 155, -220, 26, 9, 18],
  [-222, 158, -214, 20, 10, 15],
  [-110, 170, -310, 32, 11, 20],
  [-88, 172, -304, 22, 10, 16],
  [90, 165, -260, 28, 10, 19],
  [112, 168, -252, 21, 9, 15],
  [260, 160, -140, 30, 11, 20],
  [280, 163, -132, 22, 9, 15],
  [-180, 175, 180, 34, 12, 22],
  [-155, 178, 186, 24, 10, 16],
  [60, 180, 240, 30, 11, 20],
  [85, 182, 246, 22, 9, 15],
];

// Single-draw-call instanced coastal clouds that drift gently across the sky.
function CoastalClouds() {
  const meshRef = useRef(null);
  const { geometry, material, dummy } = useMemo(() => {
    return {
      geometry: new THREE.IcosahedronGeometry(1, 1),
      material: new THREE.MeshStandardMaterial({
        color: "#f8fafc",
        emissive: "#fff7ed",
        emissiveIntensity: 0.14,
        roughness: 1,
        transparent: true,
        opacity: 0.78,
        depthWrite: false,
      }),
      dummy: new THREE.Object3D(),
    };
  }, []);

  useEffect(() => {
    return () => {
      geometry.dispose();
      material.dispose();
    };
  }, [geometry, material]);

  useFrame(({ clock }) => {
    const mesh = meshRef.current;
    if (!mesh) return;
    const t = clock.getElapsedTime();
    for (let i = 0; i < CLOUD_PUFFS.length; i++) {
      const [x, y, z, sx, sy, sz] = CLOUD_PUFFS[i];
      const wrappedX = ((x + t * 2.2 + 500) % 1000) - 500;
      dummy.position.set(wrappedX, y + Math.sin(t * 0.25 + i) * 1.2, z);
      dummy.scale.set(sx, sy, sz);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
  });

  return (
    <instancedMesh
      ref={meshRef}
      args={[geometry, material, CLOUD_PUFFS.length]}
      frustumCulled={false}
    />
  );
}

// Debug overlay for the playable map boundary.
function WalkableBounds() {
  const { geometry, center } = useMemo(() => {
    const width = WALKABLE_BOUNDS.maxX - WALKABLE_BOUNDS.minX;
    const depth = WALKABLE_BOUNDS.maxZ - WALKABLE_BOUNDS.minZ;
    const cx = (WALKABLE_BOUNDS.minX + WALKABLE_BOUNDS.maxX) / 2;
    const cz = (WALKABLE_BOUNDS.minZ + WALKABLE_BOUNDS.maxZ) / 2;

    const box = new THREE.BoxGeometry(width, 1, depth);
    const edges = new THREE.EdgesGeometry(box);
    box.dispose();

    return { geometry: edges, center: [cx, 2, cz] };
  }, []);

  return (
    <lineSegments geometry={geometry} position={center}>
      <lineBasicMaterial color="#22c55e" transparent opacity={0.7} />
    </lineSegments>
  );
}

// Dev-only scene statistics, exposed on window.__coastal so the headless render
// check can report draw calls and triangle counts (useful for Phase 8).
export function SceneStats() {
  const { gl, scene, camera } = useThree();

  useEffect(() => {
    const timer = setInterval(() => {
      let meshes = 0;
      let triangles = 0;
      const materials = new Set();

      scene.traverse((object) => {
        if (!object.isMesh) return;
        meshes++;
        const geometry = object.geometry;
        const count = geometry.index
          ? geometry.index.count
          : geometry.attributes.position?.count ?? 0;
        triangles += count / 3;
        if (object.material) materials.add(object.material.uuid);
      });

      window.__coastal = {
        meshes,
        triangles: Math.round(triangles),
        uniqueMaterials: materials.size,
        drawCalls: gl.info.render.calls,
        renderedTriangles: gl.info.render.triangles,
        camera, // live reference, dev-only (lets the render check reframe)
      };
    }, 700);

    return () => clearInterval(timer);
  }, [gl, scene, camera]);

  return null;
}

export default function CoastalWorld({
  showDebug = false,
  showBounds = false,
  debugStats = false,
}) {
  const { gl } = useThree();

  useEffect(() => {
    configurePerformance(gl, { dpr: 1.5 });
  }, [gl]);

  return (
    <>
      <color attach="background" args={["#9ed0eb"]} />
      <fog attach="fog" args={["#cfe5f0", 340, 1450]} />

      <Suspense fallback={null}>
        <Sky
          distance={4500}
          sunPosition={SUN_POSITION}
          turbidity={4.2}
          rayleigh={1.15}
          mieCoefficient={0.005}
          mieDirectionalG={0.82}
        />
        <hemisphereLight args={["#cceeff", "#78694e", 0.85]} />
        <ambientLight intensity={0.22} />

        <directionalLight
          position={SUN_POSITION}
          intensity={2.25}
          color="#fff0d4"
          castShadow
          shadow-mapSize-width={1024}
          shadow-mapSize-height={1024}
          shadow-camera-left={-450}
          shadow-camera-right={450}
          shadow-camera-top={450}
          shadow-camera-bottom={-450}
          shadow-camera-near={1}
          shadow-camera-far={1200}
          shadow-bias={-0.00035}
        />

        <Ocean />
        <CoastalClouds />
        <TerrainMesh showDebug={showDebug} />
        <Beach />
        <River />
        <Roads />
        <Beachfront />
        <ResidentialArea />
        <CityBuildings />
        <BuildingInteriors />
        <Vegetation />
        <StreetFurniture />
        <DistanceLODGroup position={[-50, 0, -260]} maxDistance={280}>
          <BeachDetails />
        </DistanceLODGroup>
        <DistanceLODGroup position={[265, 0, -230]} maxDistance={280}>
          <HarbourDetails />
        </DistanceLODGroup>
        <DistanceLODGroup position={[-30, 12, 200]} maxDistance={300}>
          <ResidentialDetails />
        </DistanceLODGroup>
        <DistanceLODGroup position={[-120, 25, 160]} maxDistance={340}>
          <HillRiverDetails />
        </DistanceLODGroup>
        <FireHazard
          id="coastal-beachfire"
          position={[200, 0.5, -200]}
          intensity={0.7}
        />
        <FireHazard
          id="coastal-harbourfire"
          position={[-150, 0.5, -100]}
          intensity={0.5}
        />

        {showBounds && <WalkableBounds />}
        {debugStats && <SceneStats />}
      </Suspense>
    </>
  );
}