// LOD manager for Coastal District — M7/M8 Performance and Visual Optimization.
// Provides real camera-distance LOD toggling and culling helpers for building
// interiors, vegetation, and large environmental props.

import * as THREE from "three";
import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { createFrameThrottle } from "../../game/performance.js";
import {
  computeLODState,
  mergeAdjacentGeometries,
  configurePerformance,
} from "./lodHelpers.js";

export { computeLODState, mergeAdjacentGeometries, configurePerformance };

const scratchVec = new THREE.Vector3();

/**
 * Toggles an interior Object3D's visibility based on camera distance.
 */
export function useBuildingInteriorLOD({
  targetRef = null,
  position = [0, 0, 0],
  fadeStart = 80,
  fadeEnd = 160,
  nearClip = 0,
} = {}) {
  const shouldCheck = useMemo(() => createFrameThrottle(6), []);
  const px = Array.isArray(position) ? position[0] : (position?.x ?? 0);
  const py = Array.isArray(position) ? (position[1] ?? 0) : (position?.y ?? 0);
  const pz = Array.isArray(position) ? (position[2] ?? 0) : (position?.z ?? 0);

  useFrame(({ camera }, delta) => {
    if (!shouldCheck(delta)) return;
    const obj = targetRef?.current;
    if (!obj) return;
    scratchVec.set(px, py, pz);
    const dist = camera.position.distanceTo(scratchVec);
    obj.visible = computeLODState(dist, { fadeStart, fadeEnd, nearClip }).visible;
  });
}

/**
 * Switches between close-range detailed mesh and medium-range instanced mesh,
 * culling both beyond `fadeEnd`.
 */
export function useVegetationLOD({
  instancedMesh = null,
  singleMesh = null,
  position = [0, 0, 0],
  fadeStart = 60,
  fadeEnd = 220,
} = {}) {
  const shouldCheck = useMemo(() => createFrameThrottle(6), []);
  const px = Array.isArray(position) ? position[0] : (position?.x ?? 0);
  const py = Array.isArray(position) ? (position[1] ?? 0) : (position?.y ?? 0);
  const pz = Array.isArray(position) ? (position[2] ?? 0) : (position?.z ?? 0);

  useFrame(({ camera }, delta) => {
    if (!shouldCheck(delta)) return;
    scratchVec.set(px, py, pz);
    const dist = camera.position.distanceTo(scratchVec);
    const state = computeLODState(dist, { fadeStart, fadeEnd });
    if (singleMesh) singleMesh.visible = state.level === "high";
    if (instancedMesh) instancedMesh.visible = state.visible;
  });
}

/**
 * Distance-culls large environmental props beyond `fadeEnd`.
 */
export function usePropLOD({
  prop = null,
  position = [0, 0, 0],
  fadeStart = 40,
  fadeEnd = 160,
} = {}) {
  const shouldCheck = useMemo(() => createFrameThrottle(6), []);
  const px = Array.isArray(position) ? position[0] : (position?.x ?? 0);
  const py = Array.isArray(position) ? (position[1] ?? 0) : (position?.y ?? 0);
  const pz = Array.isArray(position) ? (position[2] ?? 0) : (position?.z ?? 0);

  useFrame(({ camera }, delta) => {
    if (!prop || !shouldCheck(delta)) return;
    scratchVec.set(px, py, pz);
    const dist = camera.position.distanceTo(scratchVec);
    prop.visible = computeLODState(dist, { fadeStart, fadeEnd }).visible;
  });
}

export function useCoastalPerformance(dpr = 1.5) {
  const configuredRef = useRef(false);
  useEffect(() => {
    configuredRef.current = true;
    return () => {
      configuredRef.current = false;
    };
  }, [dpr]);
  return configuredRef;
}

export default {
  computeLODState,
  mergeAdjacentGeometries,
  configurePerformance,
  useVegetationLOD,
  usePropLOD,
  useBuildingInteriorLOD,
};
