// Pure LOD & Three.js performance helpers for Coastal District (Node-testable).
import * as THREE from "three";

/**
 * Pure distance-to-LOD helper for tests and frame-loop checks.
 */
export function computeLODState(
  distance,
  { fadeStart = 80, fadeEnd = 180, nearClip = 0 } = {}
) {
  if (!Number.isFinite(distance) || distance < nearClip || distance > fadeEnd) {
    return { visible: false, level: "culled" };
  }
  if (distance <= fadeStart) {
    return { visible: true, level: "high" };
  }
  return { visible: true, level: "medium" };
}

/**
 * Merges two or more BoxGeometries into one bounding box geometry to reduce draw calls.
 */
export function mergeAdjacentGeometries(geometries) {
  if (!Array.isArray(geometries) || geometries.length === 0) return undefined;
  if (geometries.length === 1) return geometries[0];

  if (!geometries.every((g) => g instanceof THREE.BoxGeometry)) {
    return geometries[0];
  }

  let minX = Infinity;
  let minZ = Infinity;
  let maxX = -Infinity;
  let maxZ = -Infinity;

  for (const geom of geometries) {
    if (!geom.boundingBox) geom.computeBoundingBox();
    const box = geom.boundingBox;
    if (!box) continue;
    minX = Math.min(minX, box.min.x);
    minZ = Math.min(minZ, box.min.z);
    maxX = Math.max(maxX, box.max.x);
    maxZ = Math.max(maxZ, box.max.z);
  }

  if (minX !== Infinity && maxX > minX && maxZ > minZ) {
    return new THREE.BoxGeometry(maxX - minX, 1, maxZ - minZ);
  }

  return geometries[0];
}

/**
 * Configures Three.js WebGLRenderer settings for balanced coastal performance.
 */
export function configurePerformance(
  renderer,
  { dpr = 1.5, shadowMapType = THREE.PCFShadowMap } = {}
) {
  if (!renderer) return renderer;
  const deviceDpr = typeof window !== "undefined" ? (window.devicePixelRatio || 1) : 1;
  renderer.setPixelRatio(Math.min(deviceDpr, dpr));
  if (renderer.shadowMap) {
    renderer.shadowMap.type = shadowMapType;
  }
  return renderer;
}
