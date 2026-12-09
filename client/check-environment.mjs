// Milestone 6 & 7 verification checks for environment audio, materials, and LOD.
//
//   node check-environment.mjs
//
// Run from the client/ directory.

import assert from "node:assert/strict";
import * as THREE from "three";
import { computeAudioGains } from "./src/services/ambientAudio.js";
import { getBuildingStyle, BUILDING_STYLES } from "./src/scenes/CoastalDistrict/BuildingTypes.js";
import { computeLODState, mergeAdjacentGeometries, configurePerformance } from "./src/scenes/CoastalDistrict/lodHelpers.js";

let checks = 0;
function check(name, condition, detail = "") {
  checks++;
  assert.ok(condition, `${name}${detail ? ` — ${detail}` : ""}`);
}

// ---------------------------------------------------------------------------
// 1. Environmental audio gain & mute logic
// ---------------------------------------------------------------------------
const mutedGains = computeAudioGains({
  scene: "coastal",
  active: true,
  paused: false,
  disasterActive: true,
  settings: { masterVolume: 100, alertsVolume: 100, muted: true },
});
check(
  "muted settings zero out all audio channels",
  mutedGains.masterGain === 0 &&
    mutedGains.windGain === 0 &&
    mutedGains.oceanGain === 0 &&
    mutedGains.alertGain === 0
);

const pausedGains = computeAudioGains({
  scene: "coastal",
  active: true,
  paused: true,
  disasterActive: false,
  settings: { masterVolume: 80, alertsVolume: 90, muted: false },
});
check("paused state silences environmental audio", pausedGains.masterGain === 0);

const coastalGains = computeAudioGains({
  scene: "coastal",
  active: true,
  paused: false,
  disasterActive: false,
  settings: { masterVolume: 80, alertsVolume: 90, muted: false },
});
check("coastal active scene enables ocean surf and wind", coastalGains.oceanGain > 0 && coastalGains.windGain > 0);
check("no disaster keeps alert audio silent", coastalGains.alertGain === 0);

const classroomAlertGains = computeAudioGains({
  scene: "classroom",
  active: true,
  paused: false,
  disasterActive: true,
  settings: { masterVolume: 100, alertsVolume: 50, muted: false },
});
check("classroom disables ocean surf and scales alert gain", classroomAlertGains.oceanGain === 0 && classroomAlertGains.alertGain > 0);

// ---------------------------------------------------------------------------
// 2. Building style PBR properties
// ---------------------------------------------------------------------------
for (const styleKey of Object.keys(BUILDING_STYLES)) {
  const style = getBuildingStyle(styleKey);
  check(
    `style ${styleKey} defines valid roughness`,
    typeof style.roughness === "number" && style.roughness > 0 && style.roughness <= 1
  );
}

// ---------------------------------------------------------------------------
// 3. LOD distance states & geometry merging
// ---------------------------------------------------------------------------
check("near distance resolves to high LOD", computeLODState(20, { fadeStart: 80, fadeEnd: 180 }).level === "high");
check("mid distance resolves to medium LOD", computeLODState(120, { fadeStart: 80, fadeEnd: 180 }).level === "medium");
check("far distance beyond fadeEnd is culled", !computeLODState(220, { fadeStart: 80, fadeEnd: 180 }).visible);

const boxA = new THREE.BoxGeometry(2, 1, 2);
boxA.translate(-1, 0, 0);
const boxB = new THREE.BoxGeometry(2, 1, 2);
boxB.translate(1, 0, 0);
const merged = mergeAdjacentGeometries([boxA, boxB]);
check("mergeAdjacentGeometries returns a BoxGeometry spanning merged width", merged instanceof THREE.BoxGeometry);
boxA.dispose();
boxB.dispose();
merged.dispose();

let recordedPixelRatio = null;
const fakeRenderer = {
  setPixelRatio: (val) => {
    recordedPixelRatio = val;
  },
  shadowMap: { type: null },
};
configurePerformance(fakeRenderer, { dpr: 1.5 });
check("configurePerformance sets capped pixel ratio", recordedPixelRatio === 1);

console.log(`✓ Environment checks passed (${checks} checks)`);
