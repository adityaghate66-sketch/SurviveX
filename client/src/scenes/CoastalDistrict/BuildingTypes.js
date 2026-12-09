// Building styles for Coastal District 001
// Milestone 3: Buildings and Architecture
//
// Style palettes are data only. Building.jsx owns the geometry and material
// cache, while buildingCatalog.js chooses a style for each landmark. Keeping
// the palettes here means the city, the existing residential area and future
// interiors can share the same architectural language without duplicating
// colour constants.

import * as THREE from "three";

// Portuguese Colonial Style (common in Goa)
export const PORTUGUESE_COLONIAL = Object.freeze({
  id: "portuguese",
  baseColor: "#cd853f",
  roofColor: "#8b4513",
  accentColor: "#f5deb3",
  trimColor: "#f7efe0",
  wallThickness: 0.5,
  columnRadius: 0.2,
  balconyDepth: 0.6,
  roughness: 0.86,
  metalness: 0.02,
});

// Tropical Modernist Style
export const TROPICAL_MODERN = Object.freeze({
  id: "modern",
  baseColor: "#e0c097",
  roofColor: "#2f4f4f",
  accentColor: "#ff6347",
  trimColor: "#f6f1e7",
  wallThickness: 0.4,
  roughness: 0.76,
  metalness: 0.05,
});

// Goan Church Style (for important civic buildings)
export const GOAN_CHURCH = Object.freeze({
  id: "church",
  baseColor: "#f5f5dc",
  roofColor: "#8b0000",
  accentColor: "#daa520",
  trimColor: "#fffaf0",
  domeRadius: 3,
  bellTowerHeight: 8,
  roughness: 0.84,
  metalness: 0.03,
});

// Harbour Industrial Style
export const HARBOR_INDUSTRIAL = Object.freeze({
  id: "industrial",
  baseColor: "#8b8f8b",
  roofColor: "#48565a",
  accentColor: "#4169e1",
  trimColor: "#d9dedb",
  metalness: 0.35,
  roughness: 0.65,
});

// Residential Portuguese Style
export const RESIDENTIAL_PORTUGUESE = Object.freeze({
  id: "residential",
  baseColor: "#d2b48c",
  roofColor: "#a0522d",
  accentColor: "#deb887",
  trimColor: "#f4ead8",
  balconyRailColor: "#8b4513",
  roughness: 0.86,
  metalness: 0.02,
});

// Tropical Resort Style (hotels/beachfront)
export const TROPICAL_RESORT = Object.freeze({
  id: "resort",
  baseColor: "#f4a460",
  roofColor: "#cd853f",
  accentColor: "#20b2aa",
  trimColor: "#fff7e8",
  whiteTrim: true,
  roughness: 0.78,
  metalness: 0.04,
});

// Commercial Market Style
export const COMMERCIAL_MARKET = Object.freeze({
  id: "market",
  baseColor: "#e2765d",
  roofColor: "#e7c14c",
  accentColor: "#32cd32",
  trimColor: "#fff3d0",
  colorful: true,
  roughness: 0.84,
  metalness: 0.03,
});

// Civic / public institution. Calm, solid and legible at a distance.
export const CIVIC = Object.freeze({
  id: "civic",
  baseColor: "#e3ded0",
  roofColor: "#586269",
  accentColor: "#2c7a78",
  trimColor: "#fbf8ef",
  metalness: 0.1,
  roughness: 0.8,
});

// Emergency services. Warm walls and a strongly coloured apparatus front.
export const EMERGENCY = Object.freeze({
  id: "emergency",
  baseColor: "#efe5d6",
  roofColor: "#6c3430",
  accentColor: "#c94734",
  trimColor: "#fff8ed",
  metalness: 0.08,
  roughness: 0.78,
});

// Maritime / harbour institutional.
export const MARITIME = Object.freeze({
  id: "maritime",
  baseColor: "#d9d5c7",
  roofColor: "#3e5359",
  accentColor: "#e2b53f",
  trimColor: "#f7f4e9",
  metalness: 0.12,
  roughness: 0.74,
});

// Utility buildings: pumping, substations, workshops and outfalls.
export const UTILITY = Object.freeze({
  id: "utility",
  baseColor: "#b9b5a8",
  roofColor: "#4d5353",
  accentColor: "#d5a13b",
  trimColor: "#ddd9cc",
  metalness: 0.32,
  roughness: 0.68,
});

export const BUILDING_STYLES = Object.freeze({
  portuguese: PORTUGUESE_COLONIAL,
  modern: TROPICAL_MODERN,
  church: GOAN_CHURCH,
  industrial: HARBOR_INDUSTRIAL,
  residential: RESIDENTIAL_PORTUGUESE,
  resort: TROPICAL_RESORT,
  market: COMMERCIAL_MARKET,
  civic: CIVIC,
  emergency: EMERGENCY,
  maritime: MARITIME,
  utility: UTILITY,
});

export function getBuildingStyle(styleId) {
  return BUILDING_STYLES[styleId] ?? PORTUGUESE_COLONIAL;
}

// Deterministic colour variation. Callers pass a stable building index so
// reloading the page never reshuffles the city.
export function getVariantColor(baseColor, seed = 0, variance = 0.08) {
  const color = new THREE.Color(baseColor);
  const hsl = {};
  color.getHSL(hsl);
  const offset = (Math.sin(seed * 12.9898) * 0.5) * variance;
  return new THREE.Color().setHSL(hsl.h, hsl.s, THREE.MathUtils.clamp(hsl.l + offset, 0, 1));
}
