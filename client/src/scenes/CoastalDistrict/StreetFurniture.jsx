// Street furniture for Coastal District 001 — M4/M7 Instanced City Details
// Streetlights, benches, dustbins, road signs, traffic signs, and electricity poles
// rendered via <instancedMesh> batches snapped to getMeshHeight().

import { useLayoutEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { getMeshHeight } from "./terrain.js";
import {
  ALL_ROADS,
  COASTAL_HIGHWAY,
  TOWN_SPINE,
  MARKET_STREET,
  HARBOUR_ROAD,
} from "./roads.js";

// --- Shared geometries ---
const LAMP_POST = new THREE.CylinderGeometry(0.08, 0.12, 5, 8);
const LAMP_BULB = new THREE.SphereGeometry(0.28, 10, 8);
const BENCH_SEAT = new THREE.BoxGeometry(1.8, 0.2, 0.5);
const BENCH_BACK = new THREE.BoxGeometry(1.6, 0.15, 0.3);
const BENCH_LEG = new THREE.CylinderGeometry(0.08, 0.08, 0.6, 6);
const DUSTBIN = new THREE.BoxGeometry(0.6, 0.9, 0.6);
const SIGN_POST = new THREE.BoxGeometry(0.1, 2.2, 0.1);
const TRAFFIC_SIGN = new THREE.BoxGeometry(0.6, 0.6, 0.04);
const POLE_WIRE = new THREE.BoxGeometry(0.02, 4.5, 0.02);

// --- Shared materials ---
const LAMP_MAT = new THREE.MeshStandardMaterial({ color: "#3a3f42", roughness: 0.6, metalness: 0.4 });
const BULB_MAT = new THREE.MeshStandardMaterial({
  color: "#fff5d6",
  emissive: "#ffe9a8",
  emissiveIntensity: 1.4,
  roughness: 0.35,
});
const WOOD_MAT = new THREE.MeshStandardMaterial({ color: "#8b6b45", roughness: 0.9, metalness: 0 });
const METAL_MAT = new THREE.MeshStandardMaterial({ color: "#53636a", roughness: 0.6, metalness: 0.55 });
const SIGN_MAT = new THREE.MeshStandardMaterial({ color: "#e8e1c8", roughness: 0.85, metalness: 0 });
const WIRE_MAT = new THREE.MeshStandardMaterial({ color: "#475569", roughness: 0.7, metalness: 0.5 });

function InstancedPropBatch({ geometry, material, items, castShadow = true, receiveShadow = true }) {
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

export default function StreetFurniture() {
  const batches = useMemo(() => {
    const lampPosts = [];
    const lampBulbs = [];
    const benchSeats = [];
    const benchBacks = [];
    const benchLegs = [];
    const dustbins = [];
    const signPosts = [];
    const trafficSigns = [];
    const utilityPoles = [];
    const poleWires = [];

    // 1. Streetlights along arterial roads
    const arterialRoads = [COASTAL_HIGHWAY, TOWN_SPINE, MARKET_STREET];
    arterialRoads.forEach((road) => {
      if (!road.waypoints) return;
      for (let i = 0; i < road.waypoints.length - 1; i++) {
        const a = road.waypoints[i];
        const b = road.waypoints[i + 1];
        const count = Math.max(1, Math.floor(Math.hypot(b.x - a.x, b.z - a.z) / 40));
        for (let k = 0; k <= count; k++) {
          const t = k / count;
          const x = a.x + (b.x - a.x) * t;
          const z = a.z + (b.z - a.z) * t;
          const h = getMeshHeight(x, z);
          lampPosts.push({ x, y: h + 2.5, z });
          lampBulbs.push({ x, y: h + 4.95, z });
        }
      }
    });

    // 2. Benches & mid-block lights along residential segment of Town Spine
    if (TOWN_SPINE.waypoints) {
      for (let i = 0; i < TOWN_SPINE.waypoints.length - 1; i++) {
        const a = TOWN_SPINE.waypoints[i];
        const b = TOWN_SPINE.waypoints[i + 1];
        const midX = (a.x + b.x) / 2;
        const midZ = (a.z + b.z) / 2;
        if (midZ > 80 && midZ < 260) {
          const h = getMeshHeight(midX, midZ);
          lampPosts.push({ x: midX, y: h + 2.5, z: midZ });
          lampBulbs.push({ x: midX, y: h + 4.95, z: midZ });

          if (i % 4 === 0) {
            benchSeats.push({ x: midX, y: h + 0.3, z: midZ });
            benchBacks.push({ x: midX, y: h + 0.7, z: midZ + 0.15 });
            for (const sx of [-1, 1]) {
              for (const sz of [-1, 1]) {
                benchLegs.push({ x: midX + sx * 0.45, y: h + 0.15, z: midZ + sz * 0.25 });
              }
            }
          }
        }
      }
    }

    // 3. Dustbins at road segments
    ALL_ROADS.forEach((road) => {
      if (!road.waypoints) return;
      for (let i = 0; i < road.waypoints.length - 1; i++) {
        const a = road.waypoints[i];
        const b = road.waypoints[i + 1];
        const midX = (a.x + b.x) / 2;
        const midZ = (a.z + b.z) / 2;
        const h = getMeshHeight(midX, midZ);
        dustbins.push({ x: midX, y: h + 0.45, z: midZ });
      }
    });

    // 4. Road signs at key junctions
    const signLocations = [
      { x: 0, z: 0 },
      {
        x: MARKET_STREET.waypoints[MARKET_STREET.waypoints.length - 1].x,
        z: MARKET_STREET.waypoints[MARKET_STREET.waypoints.length - 1].z,
      },
      {
        x: HARBOUR_ROAD.waypoints[HARBOUR_ROAD.waypoints.length - 1].x,
        z: HARBOUR_ROAD.waypoints[HARBOUR_ROAD.waypoints.length - 1].z,
      },
    ];
    signLocations.forEach((loc) => {
      const h = getMeshHeight(loc.x, loc.z);
      signPosts.push({ x: loc.x, y: h + 1.1, z: loc.z });
      trafficSigns.push({ x: loc.x, y: h + 2.2, z: loc.z + 0.04 });
    });

    // 5. Electricity poles along coastal highway
    if (COASTAL_HIGHWAY.waypoints) {
      for (let i = 0; i < COASTAL_HIGHWAY.waypoints.length - 1; i++) {
        const a = COASTAL_HIGHWAY.waypoints[i];
        const b = COASTAL_HIGHWAY.waypoints[i + 1];
        const midX = (a.x + b.x) / 2;
        const midZ = (a.z + b.z) / 2;
        const h = getMeshHeight(midX, midZ);
        utilityPoles.push({ x: midX, y: h + 2.5, z: midZ });
        poleWires.push({ x: midX, y: h + 4.5, z: midZ, rz: Math.PI / 4 });
        poleWires.push({ x: midX, y: h + 4.5, z: midZ, rz: -Math.PI / 4 });
      }
    }

    return {
      lampPosts,
      lampBulbs,
      benchSeats,
      benchBacks,
      benchLegs,
      dustbins,
      signPosts,
      trafficSigns,
      utilityPoles,
      poleWires,
    };
  }, []);

  return (
    <group name="street-furniture">
      <InstancedPropBatch geometry={LAMP_POST} material={LAMP_MAT} items={batches.lampPosts} />
      <InstancedPropBatch geometry={LAMP_BULB} material={BULB_MAT} items={batches.lampBulbs} receiveShadow={false} />
      <InstancedPropBatch geometry={BENCH_SEAT} material={WOOD_MAT} items={batches.benchSeats} />
      <InstancedPropBatch geometry={BENCH_BACK} material={WOOD_MAT} items={batches.benchBacks} />
      <InstancedPropBatch geometry={BENCH_LEG} material={LAMP_MAT} items={batches.benchLegs} />
      <InstancedPropBatch geometry={DUSTBIN} material={METAL_MAT} items={batches.dustbins} />
      <InstancedPropBatch geometry={SIGN_POST} material={METAL_MAT} items={batches.signPosts} />
      <InstancedPropBatch geometry={TRAFFIC_SIGN} material={SIGN_MAT} items={batches.trafficSigns} />
      <InstancedPropBatch geometry={LAMP_POST} material={METAL_MAT} items={batches.utilityPoles} />
      <InstancedPropBatch geometry={POLE_WIRE} material={WIRE_MAT} items={batches.poleWires} castShadow={false} receiveShadow={false} />
    </group>
  );
}
