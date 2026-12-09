// Declarative R3F distance-culling wrapper for Coastal District interiors & details.
import { useRef } from "react";
import { useBuildingInteriorLOD } from "./LODManager.jsx";

export default function DistanceLODGroup({
  position = [0, 0, 0],
  maxDistance = 160,
  children,
}) {
  const groupRef = useRef(null);
  useBuildingInteriorLOD({
    targetRef: groupRef,
    position,
    fadeStart: maxDistance * 0.6,
    fadeEnd: maxDistance,
  });

  return <group ref={groupRef}>{children}</group>;
}
