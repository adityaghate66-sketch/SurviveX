// Vegetation for Coastal District 001 — M4/M7 Instanced Environment Details
// Generates coconut palms, residential trees, hillside vegetation, and riverbank plants
// using single-draw-call <instancedMesh> batches snapped to getMeshHeight().

import { useLayoutEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { getMeshHeight } from "./terrain.js";
import { RIVER } from "./roads.js";

// --- Shared geometries & materials ---
const PALM_TRUNK = new THREE.CylinderGeometry(0.28, 0.55, 8, 10);
const PALM_LEAF = new THREE.SphereGeometry(2.1, 12, 10);
PALM_LEAF.scale(1.15, 0.45, 1.15);

const TREE_TRUNK = new THREE.CylinderGeometry(0.32, 0.48, 6, 10);
const TREE_CANOPY = new THREE.SphereGeometry(3.2, 14, 12);
const BUSH = new THREE.SphereGeometry(1.1, 10, 8);
const GRASS_PLOT = new THREE.PlaneGeometry(1.4, 1.4, 1, 1);

const TRUNK_MAT = new THREE.MeshStandardMaterial({ color: "#8b5a2b", roughness: 0.85, metalness: 0.03 });
const LEAF_MAT = new THREE.MeshStandardMaterial({ color: "#4d7840", roughness: 0.65, metalness: 0.02 });
const CANOPY_MAT = new THREE.MeshStandardMaterial({ color: "#3d6b3f", roughness: 0.72, metalness: 0.02 });
const BUSH_MAT = new THREE.MeshStandardMaterial({ color: "#6b8c5a", roughness: 0.82, metalness: 0 });
const GRASS_MAT = new THREE.MeshStandardMaterial({
  color: "#76ab38",
  roughness: 0.92,
  metalness: 0,
  side: THREE.DoubleSide,
});

function createRng(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

function InstancedGroup({ geometry, material, items, castShadow = true, receiveShadow = true }) {
  const meshRef = useRef(null);

  useLayoutEffect(() => {
    const mesh = meshRef.current;
    if (!mesh || items.length === 0) return;

    const dummy = new THREE.Object3D();
    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      dummy.position.set(item.x, item.y, item.z);
      dummy.rotation.set(item.rx ?? 0, item.ry ?? 0, item.rz ?? 0);
      dummy.scale.set(item.sx ?? 1, item.sy ?? 1, item.sz ?? 1);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
  }, [items]);

  if (items.length === 0) return null;

  return (
    <instancedMesh
      ref={meshRef}
      args={[geometry, material, items.length]}
      castShadow={castShadow}
      receiveShadow={receiveShadow}
      frustumCulled={false}
    />
  );
}

export default function Vegetation() {
  const batches = useMemo(() => {
    const rng = createRng(202641);
    const palmTrunks = [];
    const palmLeaves = [];
    const treeTrunks = [];
    const treeCanopies = [];
    const bushes = [];
    const grassPlots = [];

    // 1. Beach & promenade coconut palms (D01)
    for (let x = -280; x <= 200; x += 30) {
      for (let z = -260; z <= -240; z += 8) {
        for (let offset = -5; offset <= 5; offset += 4) {
          const px = x + offset;
          const pz = z;
          if (px >= -350 && px <= 175 && pz >= -300 && pz <= -250) {
            const h = getMeshHeight(px, pz);
            const lean = (rng() - 0.5) * 0.14;
            const scale = 0.85 + rng() * 0.3;
            palmTrunks.push({ x: px, y: h + 4 * scale, z: pz, rz: lean, sx: scale, sy: scale, sz: scale });
            palmLeaves.push({ x: px - Math.sin(lean) * 3.5, y: h + 7.6 * scale, z: pz, ry: rng() * Math.PI * 2, sx: scale, sy: scale, sz: scale });
          }
        }
      }
    }

    // 2. Residential area trees (D02)
    for (let x = -130; x <= 60; x += 25) {
      for (let z = 120; z <= 280; z += 30) {
        if (x >= -150 && x <= 80 && z >= 100 && z <= 300) {
          const h = getMeshHeight(x, z);
          const scale = 0.9 + rng() * 0.25;
          treeTrunks.push({ x, y: h + 3 * scale, z, sx: scale, sy: scale, sz: scale });
          treeCanopies.push({ x, y: h + 6.4 * scale, z, sx: scale, sy: scale, sz: scale });
        }
      }
    }

    // 3. Hillside vegetation (D06)
    for (let i = 0; i < 20; i++) {
      const x = -280 + (rng() - 0.5) * 180;
      const z = 250 + (rng() - 0.5) * 120;
      if (x >= -350 && x <= -150 && z >= 100 && z <= 400) {
        const h = getMeshHeight(x, z);
        const scale = 0.85 + rng() * 0.4;
        treeTrunks.push({ x, y: h + 3 * scale, z, sx: scale, sy: scale, sz: scale });
        treeCanopies.push({ x, y: h + 6.4 * scale, z, sx: scale, sy: scale, sz: scale });
      }
    }

    // 4. Riverbank vegetation (D07)
    for (let i = 0; i < RIVER.PATH.length - 1; i++) {
      const a = RIVER.PATH[i];
      const b = RIVER.PATH[i + 1];
      const mid = { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 };
      for (let j = 0; j < 3; j++) {
        const angle = Math.PI / 2 + (rng() - 0.5) * 0.5;
        const dist = 15 + rng() * 10;
        const bx = mid.x + Math.cos(angle) * dist;
        const bz = mid.z + Math.sin(angle) * dist;
        if (bx >= -350 && bx <= 350 && bz >= -300 && bz <= 400) {
          const h = getMeshHeight(bx, bz);
          const s = 0.8 + rng() * 0.4;
          bushes.push({ x: bx, y: h + 0.6 * s, z: bz, sx: s, sy: s, sz: s });

          const gx = bx + (rng() - 0.5) * 3;
          const gz = bz + (rng() - 0.5) * 3;
          if (gx >= -350 && gx <= 350 && gz >= -300 && gz <= 400) {
            const gh = getMeshHeight(gx, gz);
            grassPlots.push({ x: gx, y: gh + 0.04, z: gz, rx: -Math.PI / 2, ry: rng() * Math.PI });
          }
        }
      }
    }

    return { palmTrunks, palmLeaves, treeTrunks, treeCanopies, bushes, grassPlots };
  }, []);

  return (
    <group name="vegetation">
      <InstancedGroup geometry={PALM_TRUNK} material={TRUNK_MAT} items={batches.palmTrunks} />
      <InstancedGroup geometry={PALM_LEAF} material={LEAF_MAT} items={batches.palmLeaves} />
      <InstancedGroup geometry={TREE_TRUNK} material={TRUNK_MAT} items={batches.treeTrunks} />
      <InstancedGroup geometry={TREE_CANOPY} material={CANOPY_MAT} items={batches.treeCanopies} />
      <InstancedGroup geometry={BUSH} material={BUSH_MAT} items={batches.bushes} />
      <InstancedGroup
        geometry={GRASS_PLOT}
        material={GRASS_MAT}
        items={batches.grassPlots}
        castShadow={false}
      />
    </group>
  );
}
