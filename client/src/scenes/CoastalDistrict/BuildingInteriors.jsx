// Building-specific interiors for Coastal District — M5 Building Interiors and Interactions.
// Maps priority building IDs to their interior layouts with appropriate furniture and interactable objects.

import { useMemo } from "react";
import * as THREE from "three";
import { getMeshHeight } from "./terrain.js";
import { getBuildingById } from "./buildingCatalog.js";
import { LANDMARKS } from "./cityLayout.js";
import DistanceLODGroup from "./DistanceLODGroup.jsx";

// --- Shared geometries ---
const WALL = new THREE.BoxGeometry(2, 3, 0.3);
const FLOOR = new THREE.PlaneGeometry(1, 1, 4, 4);
const BED = new THREE.BoxGeometry(2, 0.5, 1.8);
const DESK = new THREE.BoxGeometry(1.6, 0.8, 1.6);
const SHELF = new THREE.BoxGeometry(1.2, 2.2, 0.2);
const CABINET = new THREE.BoxGeometry(0.8, 2.2, 0.4);
const TABLE = new THREE.BoxGeometry(1.2, 0.8, 0.8);
const CHAIR = new THREE.BoxGeometry(0.5, 0.08, 0.5);
const FIRST_AID = new THREE.BoxGeometry(0.6, 0.4, 0.3);
const FIRE_EXTINGUISHER = new THREE.CylinderGeometry(0.15, 0.15, 0.8, 8);
const COMPUTER = new THREE.BoxGeometry(0.6, 0.3, 0.4);
const SUPPLY_BOX = new THREE.BoxGeometry(1, 0.6, 0.6);
const EVAC_INFO = new THREE.BoxGeometry(1.2, 0.8, 0.1);
const WATER_DISPENSER = new THREE.BoxGeometry(0.4, 1.2, 0.4);
const FOOD_BOX = new THREE.BoxGeometry(0.8, 0.5, 0.6);

// Materials
const WOOD_MAT = new THREE.MeshStandardMaterial({ color: "#8b6b45", roughness: 0.9, metalness: 0 });
const METAL_MAT = new THREE.MeshStandardMaterial({ color: "#5d8046", roughness: 0.7, metalness: 0.55 });
const CARPET_MAT = new THREE.MeshStandardMaterial({ color: "#5d8046", roughness: 0.9, metalness: 0 });
const WHITE_MAT = new THREE.MeshStandardMaterial({ color: "#ece7dc", roughness: 0.78, metalness: 0.02 });
const RED_MAT = new THREE.MeshStandardMaterial({ color: "#b84132", roughness: 0.72, metalness: 0.05 });
const GREEN_MAT = new THREE.MeshStandardMaterial({ color: "#22c55e", roughness: 0.7, metalness: 0 });
const BLUE_MAT = new THREE.MeshStandardMaterial({ color: "#2563EB", roughness: 0.7, metalness: 0 });
const GLASS_MAT = new THREE.MeshStandardMaterial({ color: "#b7d8dc", roughness: 0.18, metalness: 0.18, transparent: true, opacity: 0.7 });


function createRng(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

// Helper: create interior shell (floor + 4 walls with door opening)
function createInteriorShell(width, depth, height, position, els) {
  const floorY = 0.02;
  const wallHeight = height - 0.1;
  const wallThickness = 0.3;
  const doorWidth = 2.2;
  const doorHeight = 2.5;

  // Floor
  const floor = new THREE.Mesh(FLOOR, CARPET_MAT);
  floor.position.set(position.x, floorY, position.z);
  floor.receiveShadow = true;
  els.push(floor);

  // Front wall (with door opening)
  const frontWall = new THREE.Mesh(WALL, new THREE.MeshStandardMaterial({ color: "#d2b48c", roughness: 0.8, metalness: 0 }));
  frontWall.position.set(position.x, wallHeight / 2, position.z + depth / 2 + wallThickness / 2);
  frontWall.scale.set(width + doorWidth + 0.5, wallHeight, wallThickness);
  frontWall.castShadow = true;
  frontWall.receiveShadow = true;
  els.push(frontWall);

  // Back wall
  const backWall = new THREE.Mesh(WALL, new THREE.MeshStandardMaterial({ color: "#d2b48c", roughness: 0.8, metalness: 0 }));
  backWall.position.set(position.x, wallHeight / 2, position.z - depth / 2 - wallThickness / 2);
  backWall.scale.set(width + doorWidth + 0.5, wallHeight, wallThickness);
  backWall.castShadow = true;
  backWall.receiveShadow = true;
  els.push(backWall);

  // Left wall
  const leftWall = new THREE.Mesh(WALL, new THREE.MeshStandardMaterial({ color: "#d2b48c", roughness: 0.8, metalness: 0 }));
  leftWall.position.set(position.x - width / 2 - wallThickness / 2, wallHeight / 2, position.z);
  leftWall.scale.set(wallThickness, wallHeight, depth + doorWidth + 0.5);
  leftWall.castShadow = true;
  leftWall.receiveShadow = true;
  els.push(leftWall);

  // Right wall
  const rightWall = new THREE.Mesh(WALL, new THREE.MeshStandardMaterial({ color: "#d2b48c", roughness: 0.8, metalness: 0 }));
  rightWall.position.set(position.x + width / 2 + wallThickness / 2, wallHeight / 2, position.z);
  rightWall.scale.set(wallThickness, wallHeight, depth + doorWidth + 0.5);
  rightWall.castShadow = true;
  rightWall.receiveShadow = true;
  els.push(rightWall);

  // Door (functional - visual)
  const door = new THREE.Mesh(
    new THREE.BoxGeometry(doorWidth, doorHeight, wallThickness),
    new THREE.MeshStandardMaterial({ color: "#8b6b45", roughness: 0.8, metalness: 0 })
  );
  door.position.set(position.x, doorHeight / 2, position.z + depth / 2 + wallThickness / 2 + doorWidth / 2 + 0.01);
  door.castShadow = true;
  door.receiveShadow = true;
  els.push(door);

  // Door frame
  const frameTop = new THREE.Mesh(new THREE.BoxGeometry(doorWidth + 0.4, 0.2, wallThickness + 0.2), new THREE.MeshStandardMaterial({ color: "#d2b48c", roughness: 0.8, metalness: 0 }));
  frameTop.position.set(position.x, doorHeight + 0.1, position.z + depth / 2 + wallThickness / 2 + doorWidth / 2 + 0.01);
  frameTop.castShadow = true;
  frameTop.receiveShadow = true;
  els.push(frameTop);

  // Window (glass panel)
  const window = new THREE.Mesh(new THREE.BoxGeometry(1.5, 1.2, 0.08), GLASS_MAT);
  window.position.set(position.x, wallHeight / 2 + 0.6, position.z + depth / 2 + 0.1);
  window.castShadow = true;
  window.receiveShadow = true;
  els.push(window);

  return els;
}

// --- Hospital Interior ---
function HospitalInterior(position, width, depth, height, rng) {
  const els = [];
  createInteriorShell(width, depth, height, position, els);

  // Beds (2 rows of 3 beds each)
  for (let i = 0; i < 3; i++) {
    for (let j = 0; j < 2; j++) {
      const bedX = position.x + (i - 1) * 3 + (rng() - 0.5) * 0.5;
      const bedZ = position.z + (j - 0.5) * 3;
      const h = getMeshHeight(bedX, bedZ);
      const bed = new THREE.Mesh(BED, new THREE.MeshStandardMaterial({ color: "#f5f5dc", roughness: 0.7, metalness: 0 }));
      bed.position.set(bedX, h + 0.25, bedZ);
      bed.castShadow = true;
      bed.receiveShadow = true;
      els.push(bed);

      // Pillow
      const pillow = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.2, 0.4), WHITE_MAT);
      pillow.position.set(bedX, h + 1.2, bedZ);
      pillow.castShadow = false;
      pillow.receiveShadow = true;
      els.push(pillow);
    }
  }

  // Medical cabinets
  for (let i = 0; i < 2; i++) {
    const x = position.x + (i === 0 ? -width / 2 + 1.5 : width / 2 - 1.5);
    const z = position.z - depth / 2 + 1;
    const h = getMeshHeight(x, z);
    const cabinet = new THREE.Mesh(CABINET, METAL_MAT);
    cabinet.position.set(x, h + 1.1, z);
    cabinet.castShadow = true;
    cabinet.receiveShadow = true;
    els.push(cabinet);
  }

  // First-aid supplies (interactable)
  for (let i = 0; i < 3; i++) {
    const x = position.x + (rng() - 0.5) * width / 2;
    const z = position.z + (rng() - 0.5) * depth / 2;
    const h = getMeshHeight(x, z);
    const firstAid = new THREE.Mesh(FIRST_AID, RED_MAT);
    firstAid.position.set(x, h + 0.2, z);
    firstAid.castShadow = true;
    firstAid.receiveShadow = true;
    els.push(firstAid);
  }

  // Medical desk
  const deskX = position.x;
  const deskZ = position.z + depth / 2 - 3;
  const hDesk = getMeshHeight(deskX, deskZ);
  const desk = new THREE.Mesh(DESK, WOOD_MAT);
  desk.position.set(deskX, hDesk + 0.4, deskZ);
  desk.castShadow = true;
  desk.receiveShadow = true;
  els.push(desk);

  // Chair
  const chair = new THREE.Mesh(CHAIR, WOOD_MAT);
  chair.position.set(deskX - 0.8, hDesk + 0.05, deskZ);
  chair.castShadow = true;
  chair.receiveShadow = true;
  els.push(chair);

  // Water dispenser
  const wdX = position.x + width / 2 - 1;
  const wdZ = position.z + depth / 2 - 2;
  const hWd = getMeshHeight(wdX, wdZ);
  const wd = new THREE.Mesh(WATER_DISPENSER, BLUE_MAT);
  wd.position.set(wdX, hWd + 0.6, wdZ);
  wd.castShadow = true;
  wd.receiveShadow = true;
  els.push(wd);

  return els;
}

// --- Fire Station Interior ---
function FireStationInterior(position, width, depth, height, rng) {
  const els = [];
  createInteriorShell(width, depth, height, position, els);

  // Apparatus bay (large doors area)
  for (let i = 0; i < 2; i++) {
    const x = position.x + (i === 0 ? -width / 4 : width / 4);
    const z = position.z - depth / 2 + 3;
    const h = getMeshHeight(x, z);
    const truck = new THREE.Mesh(new THREE.BoxGeometry(4, 2.5, 8), RED_MAT);
    truck.position.set(x, h + 1.25, z);
    truck.castShadow = true;
    truck.receiveShadow = true;
    els.push(truck);
  }

  // Fire equipment lockers
  for (let i = 0; i < 3; i++) {
    const x = position.x + (i - 1) * 3;
    const z = position.z + depth / 2 - 2;
    const h = getMeshHeight(x, z);
    const locker = new THREE.Mesh(CABINET, METAL_MAT);
    locker.position.set(x, h + 1.1, z);
    locker.castShadow = true;
    locker.receiveShadow = true;
    els.push(locker);
  }

  // Fire extinguishers (interactable)
  for (let i = 0; i < 3; i++) {
    const x = position.x + (rng() - 0.5) * width / 2;
    const z = position.z + (rng() - 0.5) * depth / 2;
    const h = getMeshHeight(x, z);
    const ext = new THREE.Mesh(FIRE_EXTINGUISHER, RED_MAT);
    ext.position.set(x, h + 0.4, z);
    ext.castShadow = true;
    ext.receiveShadow = true;
    els.push(ext);
  }

  // Supply crates
  for (let i = 0; i < 2; i++) {
    const x = position.x + (rng() - 0.5) * width / 2;
    const z = position.z + (rng() - 0.5) * depth / 2;
    const h = getMeshHeight(x, z);
    const crate = new THREE.Mesh(SUPPLY_BOX, WOOD_MAT);
    crate.position.set(x, h + 0.3, z);
    crate.castShadow = true;
    crate.receiveShadow = true;
    els.push(crate);
  }

  // Desk area
  const deskX = position.x;
  const deskZ = position.z + depth / 2 - 3;
  const hDesk = getMeshHeight(deskX, deskZ);
  const desk = new THREE.Mesh(DESK, WOOD_MAT);
  desk.position.set(deskX, hDesk + 0.4, deskZ);
  desk.castShadow = true;
  desk.receiveShadow = true;
  els.push(desk);

  return els;
}

// --- Police Station Interior ---
function PoliceStationInterior(position, width, depth, height, rng) {
  const els = [];
  createInteriorShell(width, depth, height, position, els);

  // Desks (2 rows)
  for (let i = 0; i < 2; i++) {
    for (let j = 0; j < 2; j++) {
      const x = position.x + (i - 0.5) * 3;
      const z = position.z + (j - 0.5) * 3;
      const h = getMeshHeight(x, z);
      const desk = new THREE.Mesh(DESK, WOOD_MAT);
      desk.position.set(x, h + 0.4, z);
      desk.castShadow = true;
      desk.receiveShadow = true;
      els.push(desk);

      const chair = new THREE.Mesh(CHAIR, WOOD_MAT);
      chair.position.set(x - 0.8, h + 0.05, z);
      chair.castShadow = true;
      chair.receiveShadow = true;
      els.push(chair);
    }
  }

  // Filing cabinets
  for (let i = 0; i < 2; i++) {
    const x = position.x + (i === 0 ? -width / 2 + 1 : width / 2 - 1);
    const z = position.z - depth / 2 + 1;
    const h = getMeshHeight(x, z);
    const cabinet = new THREE.Mesh(CABINET, METAL_MAT);
    cabinet.position.set(x, h + 1.1, z);
    cabinet.castShadow = true;
    cabinet.receiveShadow = true;
    els.push(cabinet);
  }

  // Emergency information terminal (interactable)
  const termX = position.x;
  const termZ = position.z - depth / 2 + 2;
  const hTerm = getMeshHeight(termX, termZ);
  const terminal = new THREE.Mesh(COMPUTER, BLUE_MAT);
  terminal.position.set(termX, hTerm + 0.8, termZ);
  terminal.castShadow = true;
  terminal.receiveShadow = true;
  els.push(terminal);

  // Supply crates
  for (let i = 0; i < 2; i++) {
    const x = position.x + (rng() - 0.5) * width / 2;
    const z = position.z + (rng() - 0.5) * depth / 2;
    const h = getMeshHeight(x, z);
    const crate = new THREE.Mesh(SUPPLY_BOX, WOOD_MAT);
    crate.position.set(x, h + 0.3, z);
    crate.castShadow = true;
    crate.receiveShadow = true;
    els.push(crate);
  }

  return els;
}

// --- Emergency Response Centre Interior ---
function ResponseCentreInterior(position, width, depth, height, rng) {
  const els = [];
  createInteriorShell(width, depth, height, position, els);

  // Coordination table (large table in centre)
  const tableX = position.x;
  const tableZ = position.z;
  const hTable = getMeshHeight(tableX, tableZ);
  const table = new THREE.Mesh(new THREE.BoxGeometry(width * 0.6, 0.8, depth * 0.4), WOOD_MAT);
  table.position.set(tableX, hTable + 0.4, tableZ);
  table.castShadow = true;
  table.receiveShadow = true;
  els.push(table);

  // Chairs around table
  for (let i = 0; i < 6; i++) {
    const angle = (Math.PI * 2 * i) / 6;
    const cx = tableX + Math.cos(angle) * (width * 0.3);
    const cz = tableZ + Math.sin(angle) * (depth * 0.25);
    const h = getMeshHeight(cx, cz);
    const chair = new THREE.Mesh(CHAIR, WOOD_MAT);
    chair.position.set(cx, h + 0.05, cz);
    chair.castShadow = true;
    chair.receiveShadow = true;
    els.push(chair);
  }

  // Communication equipment (shelves with equipment)
  for (let i = 0; i < 2; i++) {
    const x = position.x + (i === 0 ? -width / 2 + 1 : width / 2 - 1);
    const z = position.z - depth / 2 + 1;
    const h = getMeshHeight(x, z);
    const shelf = new THREE.Mesh(SHELF, METAL_MAT);
    shelf.position.set(x, h + 1.1, z);
    shelf.castShadow = true;
    shelf.receiveShadow = true;
    els.push(shelf);
  }

  // Computer terminals
  for (let i = 0; i < 2; i++) {
    const x = position.x + (i === 0 ? -2 : 2);
    const z = position.z + depth / 2 - 2;
    const h = getMeshHeight(x, z);
    const computer = new THREE.Mesh(COMPUTER, BLUE_MAT);
    computer.position.set(x, h + 0.8, z);
    computer.castShadow = true;
    computer.receiveShadow = true;
    els.push(computer);
  }

  // Supply crates
  for (let i = 0; i < 2; i++) {
    const x = position.x + (rng() - 0.5) * width / 2;
    const z = position.z + (rng() - 0.5) * depth / 2;
    const h = getMeshHeight(x, z);
    const crate = new THREE.Mesh(SUPPLY_BOX, WOOD_MAT);
    crate.position.set(x, h + 0.3, z);
    crate.castShadow = true;
    crate.receiveShadow = true;
    els.push(crate);
  }

  return els;
}

// --- Market Interior ---
function MarketInterior(position, width, depth, height, rng) {
  const els = [];
  createInteriorShell(width, depth, height, position, els);

  // Market stalls (2 rows of 3 stalls each)
  for (let i = 0; i < 3; i++) {
    for (let j = 0; j < 2; j++) {
      const x = position.x + (i - 1) * 3.5;
      const z = position.z + (j - 0.5) * 3;
      const h = getMeshHeight(x, z);
      const stall = new THREE.Mesh(new THREE.BoxGeometry(3, 1.2, 2), WOOD_MAT);
      stall.position.set(x, h + 0.6, z);
      stall.castShadow = true;
      stall.receiveShadow = true;
      els.push(stall);

      // Goods on stall
      const goods = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.3, 1.5), new THREE.MeshStandardMaterial({ color: "#e2765d", roughness: 0.8, metalness: 0 }));
      goods.position.set(x, h + 1.35, z);
      goods.castShadow = false;
      goods.receiveShadow = true;
      els.push(goods);
    }
  }

  // Vendor counters (against walls)
  for (let i = 0; i < 2; i++) {
    const x = position.x + (i === 0 ? -width / 2 + 2 : width / 2 - 2);
    const z = position.z;
    const h = getMeshHeight(x, z);
    const counter = new THREE.Mesh(TABLE, WOOD_MAT);
    counter.position.set(x, h + 0.4, z);
    counter.castShadow = true;
    counter.receiveShadow = true;
    els.push(counter);
  }

  // Food boxes (interactable - survival resources)
  for (let i = 0; i < 4; i++) {
    const x = position.x + (rng() - 0.5) * width / 2;
    const z = position.z + (rng() - 0.5) * depth / 2;
    const h = getMeshHeight(x, z);
    const food = new THREE.Mesh(FOOD_BOX, GREEN_MAT);
    food.position.set(x, h + 0.25, z);
    food.castShadow = true;
    food.receiveShadow = true;
    els.push(food);
  }

  // Water dispensers
  for (let i = 0; i < 2; i++) {
    const x = position.x + (i === 0 ? -width / 2 + 1.5 : width / 2 - 1.5);
    const z = position.z + depth / 2 - 2;
    const h = getMeshHeight(x, z);
    const wd = new THREE.Mesh(WATER_DISPENSER, BLUE_MAT);
    wd.position.set(x, h + 0.6, z);
    wd.castShadow = true;
    wd.receiveShadow = true;
    els.push(wd);
  }

  return els;
}

// --- Commercial Shop Interior ---
function ShopInterior(position, width, depth, height, rng) {
  const els = [];
  createInteriorShell(width, depth, height, position, els);

  // Shelves (against walls)
  for (let i = 0; i < 3; i++) {
    const x = position.x + (i - 1) * 2.5;
    const z = position.z - depth / 2 + 1;
    const h = getMeshHeight(x, z);
    const shelf = new THREE.Mesh(SHELF, METAL_MAT);
    shelf.position.set(x, h + 1.1, z);
    shelf.castShadow = true;
    shelf.receiveShadow = true;
    els.push(shelf);
  }

  // Counter
  const counterX = position.x;
  const counterZ = position.z + depth / 2 - 2;
  const hCounter = getMeshHeight(counterX, counterZ);
  const counter = new THREE.Mesh(TABLE, WOOD_MAT);
  counter.position.set(counterX, hCounter + 0.4, counterZ);
  counter.castShadow = true;
  counter.receiveShadow = true;
  els.push(counter);

  // Survival resources (interactable)
  for (let i = 0; i < 3; i++) {
    const x = position.x + (rng() - 0.5) * width / 2;
    const z = position.z + (rng() - 0.5) * depth / 2;
    const h = getMeshHeight(x, z);
    const supply = new THREE.Mesh(SUPPLY_BOX, GREEN_MAT);
    supply.position.set(x, h + 0.3, z);
    supply.castShadow = true;
    supply.receiveShadow = true;
    els.push(supply);
  }

  // Water dispenser
  const wdX = position.x + width / 2 - 1;
  const wdZ = position.z + depth / 2 - 2;
  const hWd = getMeshHeight(wdX, wdZ);
  const wd = new THREE.Mesh(WATER_DISPENSER, BLUE_MAT);
  wd.position.set(wdX, hWd + 0.6, wdZ);
  wd.castShadow = true;
  wd.receiveShadow = true;
  els.push(wd);

  return els;
}

// --- Harbour Office Interior ---
function HarbourOfficeInterior(position, width, depth, height, rng) {
  const els = [];
  createInteriorShell(width, depth, height, position, els);

  // Desks
  for (let i = 0; i < 2; i++) {
    const x = position.x + (i === 0 ? -width / 4 : width / 4);
    const z = position.z;
    const h = getMeshHeight(x, z);
    const desk = new THREE.Mesh(DESK, WOOD_MAT);
    desk.position.set(x, h + 0.4, z);
    desk.castShadow = true;
    desk.receiveShadow = true;
    els.push(desk);

    const chair = new THREE.Mesh(CHAIR, WOOD_MAT);
    chair.position.set(x - 0.8, h + 0.05, z);
    chair.castShadow = true;
    chair.receiveShadow = true;
    els.push(chair);
  }

  // Filing cabinets
  for (let i = 0; i < 2; i++) {
    const x = position.x + (i === 0 ? -width / 2 + 1 : width / 2 - 1);
    const z = position.z - depth / 2 + 1;
    const h = getMeshHeight(x, z);
    const cabinet = new THREE.Mesh(CABINET, METAL_MAT);
    cabinet.position.set(x, h + 1.1, z);
    cabinet.castShadow = true;
    cabinet.receiveShadow = true;
    els.push(cabinet);
  }

  // Computer terminal
  const termX = position.x;
  const termZ = position.z - depth / 2 + 2;
  const hTerm = getMeshHeight(termX, termZ);
  const terminal = new THREE.Mesh(COMPUTER, BLUE_MAT);
  terminal.position.set(termX, hTerm + 0.8, termZ);
  terminal.castShadow = true;
  terminal.receiveShadow = true;
  els.push(terminal);

  // Supply crates
  for (let i = 0; i < 2; i++) {
    const x = position.x + (rng() - 0.5) * width / 2;
    const z = position.z + (rng() - 0.5) * depth / 2;
    const h = getMeshHeight(x, z);
    const crate = new THREE.Mesh(SUPPLY_BOX, WOOD_MAT);
    crate.position.set(x, h + 0.3, z);
    crate.castShadow = true;
    crate.receiveShadow = true;
    els.push(crate);
  }

  return els;
}

// --- Warehouse Interior ---
function WarehouseInterior(position, width, depth, height, rng) {
  const els = [];
  createInteriorShell(width, depth, height, position, els);

  // Storage shelves (3 rows)
  for (let i = 0; i < 3; i++) {
    for (let j = 0; j < 2; j++) {
      const x = position.x + (i - 1) * 4;
      const z = position.z + (j - 0.5) * 4;
      const h = getMeshHeight(x, z);
      const shelf = new THREE.Mesh(SHELF, METAL_MAT);
      shelf.position.set(x, h + 1.1, z);
      shelf.castShadow = true;
      shelf.receiveShadow = true;
      els.push(shelf);
    }
  }

  // Storage crates
  for (let i = 0; i < 6; i++) {
    const x = position.x + (rng() - 0.5) * width / 2;
    const z = position.z + (rng() - 0.5) * depth / 2;
    const h = getMeshHeight(x, z);
    const crate = new THREE.Mesh(SUPPLY_BOX, WOOD_MAT);
    crate.position.set(x, h + 0.3, z);
    crate.castShadow = true;
    crate.receiveShadow = true;
    els.push(crate);
  }

  // Forklift (simple representation)
  const flX = position.x + width / 2 - 3;
  const flZ = position.z + depth / 2 - 3;
  const hFl = getMeshHeight(flX, flZ);
  const forklift = new THREE.Mesh(new THREE.BoxGeometry(1.5, 1.2, 2), YELLOW_MAT);
  forklift.position.set(flX, hFl + 0.6, flZ);
  forklift.castShadow = true;
  forklift.receiveShadow = true;
  els.push(forklift);

  return els;
}

// --- Evacuation Shelter Interior ---
function ShelterInterior(position, width, depth, height, rng) {
  const els = [];
  createInteriorShell(width, depth, height, position, els);

  // Evacuation information board (interactable)
  const infoX = position.x;
  const infoZ = position.z - depth / 2 + 1;
  const hInfo = getMeshHeight(infoX, infoZ);
  const infoBoard = new THREE.Mesh(EVAC_INFO, WHITE_MAT);
  infoBoard.position.set(infoX, hInfo + 1.2, infoZ);
  infoBoard.castShadow = true;
  infoBoard.receiveShadow = true;
  els.push(infoBoard);

  // Bedding/supplies (rows of beds)
  for (let i = 0; i < 4; i++) {
    for (let j = 0; j < 2; j++) {
      const x = position.x + (i - 1.5) * 3;
      const z = position.z + (j - 0.5) * 3;
      const h = getMeshHeight(x, z);
      const bed = new THREE.Mesh(BED, new THREE.MeshStandardMaterial({ color: "#f5f5dc", roughness: 0.7, metalness: 0 }));
      bed.position.set(x, h + 0.25, z);
      bed.castShadow = true;
      bed.receiveShadow = true;
      els.push(bed);
    }
  }

  // Supply crates
  for (let i = 0; i < 4; i++) {
    const x = position.x + (rng() - 0.5) * width / 2;
    const z = position.z + (rng() - 0.5) * depth / 2;
    const h = getMeshHeight(x, z);
    const crate = new THREE.Mesh(SUPPLY_BOX, WOOD_MAT);
    crate.position.set(x, h + 0.3, z);
    crate.castShadow = true;
    crate.receiveShadow = true;
    els.push(crate);
  }

  // Water dispenser
  const wdX = position.x + width / 2 - 1.5;
  const wdZ = position.z + depth / 2 - 2;
  const hWd = getMeshHeight(wdX, wdZ);
  const wd = new THREE.Mesh(WATER_DISPENSER, BLUE_MAT);
  wd.position.set(wdX, hWd + 0.6, wdZ);
  wd.castShadow = true;
  wd.receiveShadow = true;
  els.push(wd);

  // First-aid supplies
  for (let i = 0; i < 2; i++) {
    const x = position.x + (rng() - 0.5) * width / 2;
    const z = position.z + (rng() - 0.5) * depth / 2;
    const h = getMeshHeight(x, z);
    const firstAid = new THREE.Mesh(FIRST_AID, RED_MAT);
    firstAid.position.set(x, h + 0.2, z);
    firstAid.castShadow = true;
    firstAid.receiveShadow = true;
    els.push(firstAid);
  }

  return els;
}

// --- Main component ---
const YELLOW_MAT = new THREE.MeshStandardMaterial({ color: "#d8a33a", roughness: 0.7, metalness: 0.08 });

export default function BuildingInteriors() {
  const buildingGroups = useMemo(() => {
    const groups = [];

    // Priority buildings and their interior functions
    const priorityBuildings = [
      { id: "hospital", interior: HospitalInterior },
      { id: "fire-station", interior: FireStationInterior },
      { id: "police-station", interior: PoliceStationInterior },
      { id: "response-centre", interior: ResponseCentreInterior },
      { id: "market-hall", interior: MarketInterior },
      { id: "harbour-office", interior: HarbourOfficeInterior },
      { id: "warehouse-a", interior: WarehouseInterior },
      { id: "evacuation-shelter", interior: ShelterInterior },
    ];

    // Commercial shops (neighbourhood-shop, grocery, pharmacy, office-block)
    const shopBuildings = [
      { id: "neighbourhood-shop", interior: ShopInterior },
      { id: "grocery", interior: ShopInterior },
      { id: "pharmacy", interior: ShopInterior },
      { id: "office-block", interior: ShopInterior },
    ];

    const allBuildings = [...priorityBuildings, ...shopBuildings];

    allBuildings.forEach((building) => {
      const landmark = LANDMARKS.find((l) => l.id === building.id);
      if (!landmark) return;

      const catalogBuilding = getBuildingById(building.id);
      if (!catalogBuilding) return;

      const position = { x: landmark.position.x, z: landmark.position.z };
      const width = catalogBuilding.footprint[0];
      const depth = catalogBuilding.footprint[1];
      const height = (catalogBuilding.storeys ?? 1) * (catalogBuilding.floorHeight ?? 3.5);
      const rng = createRng(202650 + allBuildings.indexOf(building));

      const interiorEls = building.interior(position, width, depth, height, rng);
      groups.push({
        id: building.id,
        position: [position.x, getMeshHeight(position.x, position.z), position.z],
        meshes: interiorEls,
      });
    });

    return groups;
  }, []);

  return (
    <group name="building-interiors">
      {buildingGroups.map((group) => (
        <DistanceLODGroup
          key={group.id}
          position={group.position}
          maxDistance={150}
        >
          {group.meshes.map((mesh, idx) => (
            <primitive key={`${group.id}-${idx}`} object={mesh} />
          ))}
        </DistanceLODGroup>
      ))}
    </group>
  );
}