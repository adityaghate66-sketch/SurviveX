// Shared building geometry helpers for Coastal District 001.
// Milestone 3: Buildings and Architecture.
//
// Kept separate from Building.jsx so the React component only exports React
// components (Vite fast refresh), while the catalog checks and the special
// landmark renderers can share the same terrain sampler and material cache.

import * as THREE from "three";

import { getMeshHeight } from "./terrain.js";
import { getFootprintCorners } from "./buildingCatalog.js";

export const PAD_TOP = 0.2;

const MATERIAL_CACHE = new Map();

/** Shared MeshStandardMaterial cache keyed by colour and finish options. */
export function getMaterial(name, color, options = {}) {
  const colorKey = color instanceof THREE.Color ? color.getHexString() : String(color);
  const key = `${name}:${colorKey}:${JSON.stringify(options)}`;
  let material = MATERIAL_CACHE.get(key);
  if (!material) {
    material = new THREE.MeshStandardMaterial({
      color: colorKey,
      roughness: 0.82,
      metalness: 0.04,
      envMapIntensity: 0.9,
      ...options,
    });
    MATERIAL_CACHE.set(key, material);
  }
  return material;
}

function worldPosition(position) {
  if (Array.isArray(position)) {
    return { x: position[0], z: position[2] ?? position[1] ?? 0 };
  }
  return { x: position?.x ?? 0, z: position?.z ?? 0 };
}

/**
 * Terrain envelope under a rotated footprint. The visible terrain mesh and the
 * building must use the same sampler, which is why this uses getMeshHeight().
 */
export function getSiteProfile(position, footprint, rotation = 0) {
  const { x, z } = worldPosition(position);
  const [width, depth] = footprint;
  const divisions = width > 12 || depth > 12 ? 4 : 2;
  const heights = [];

  for (let ix = 0; ix <= divisions; ix += 1) {
    for (let iz = 0; iz <= divisions; iz += 1) {
      const localX = -width / 2 + (width * ix) / divisions;
      const localZ = -depth / 2 + (depth * iz) / divisions;
      const c = Math.cos(rotation);
      const s = Math.sin(rotation);
      heights.push(getMeshHeight(x + localX * c - localZ * s, z + localX * s + localZ * c));
    }
  }

  // Include exact corners as well; a rotated rectangle's bounding box can
  // otherwise miss the lowest point of a slope.
  for (const corner of getFootprintCorners({ position: { x, z }, footprint, rotation })) {
    heights.push(getMeshHeight(corner.x, corner.z));
  }

  const low = Math.min(...heights);
  const high = Math.max(...heights);

  return {
    x,
    z,
    width,
    depth,
    rotation,
    low,
    high,
    relief: high - low,
    centre: getMeshHeight(x, z),
  };
}
