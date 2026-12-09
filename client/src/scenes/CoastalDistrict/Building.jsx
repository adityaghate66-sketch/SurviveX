// Coastal District 001 — modular building factory.
// Milestone 3: Buildings and Architecture.
//
// Building.jsx is the only place that turns a catalog building into walls,
// foundations, openings and roofs. CityBuildings.jsx handles the landmark
// types that are not enclosed buildings (parking, parks, crane, lighthouse,
// etc.), but shares this module's terrain profile and material cache.
//
// The building group origin is the highest sampled ground point under its
// footprint. A foundation box reaches down to the lowest sampled point, so a
// hillside house gets a retaining plinth instead of floating at one corner.

import { useMemo } from "react";
import * as THREE from "three";

import { getBuildingStyle, getVariantColor } from "./BuildingTypes.js";
import { PAD_TOP, getMaterial, getSiteProfile } from "./buildingGeometry.js";

function getPalette(styleId, seed) {
  const style = getBuildingStyle(styleId);
  const wallColor = getVariantColor(style.baseColor, seed);
  const roofColor = getVariantColor(style.roofColor, seed + 7, 0.035);
  const wall = getMaterial(`wall-${style.id}`, wallColor, {
    roughness: style.roughness ?? 0.84,
    metalness: style.metalness ?? 0.03,
  });
  const roof = getMaterial(`roof-${style.id}`, roofColor, {
    roughness: 0.88,
    metalness: style.metalness ?? 0.02,
  });

  return {
    style,
    wall,
    roof,
    trim: getMaterial("trim", style.trimColor, { roughness: 0.8, metalness: 0.02 }),
    accent: getMaterial("accent", style.accentColor, { roughness: 0.72, metalness: 0.08 }),
    glass: getMaterial("glass", "#9fbfc9", {
      roughness: 0.16,
      metalness: 0.35,
      emissive: "#6ba4b8",
      emissiveIntensity: 0.08,
      transparent: true,
      opacity: 0.74,
    }),
    dark: getMaterial("dark", "#30383b", { roughness: 0.65, metalness: 0.25 }),
    stone: getMaterial("stone", "#918b7d", { roughness: 0.96, metalness: 0 }),
    wood: getMaterial("wood", "#8b6b45", { roughness: 0.9, metalness: 0 }),
    canvas: getMaterial("canvas", style.accentColor, {
      roughness: 0.82,
      metalness: 0,
      side: THREE.DoubleSide,
    }),
    sign: getMaterial("sign", style.accentColor, {
      roughness: 0.54,
      metalness: 0.14,
      emissive: style.accentColor,
      emissiveIntensity: 0.06,
    }),
  };
}

function toBuildingSpec({ building, position, size, style, seed }) {
  if (building) return building;

  const [width, height, depth] = size ?? [10, 5, 12];
  return {
    position: position ?? { x: 0, z: 0 },
    footprint: [width, depth],
    storeys: 1,
    floorHeight: height,
    height,
    style,
    roof: "hip",
    family: "house",
    rotation: 0,
    catalogIndex: seed,
  };
}

export function SitePad({ profile, width, depth, top = PAD_TOP, margin = 0.6, material, name }) {
  const bottom = profile.low - profile.high - 0.45;
  const height = top - bottom;
  return (
    <mesh
      name={name}
      position={[0, (top + bottom) / 2, 0]}
      material={material}
      castShadow
      receiveShadow
    >
      <boxGeometry args={[width + margin, height, depth + margin]} />
    </mesh>
  );
}

function WallBody({ width, depth, storeys, floorHeight, palette, family, name }) {
  const height = storeys * floorHeight;
  const bodyY = PAD_TOP + height / 2;

  if (family === "hospital") {
    const mainWidth = width * 0.62;
    const wingWidth = (width - mainWidth) / 2 - 0.35;
    const wingHeight = height * 0.74;
    const offset = mainWidth / 2 + wingWidth / 2 + 0.18;

    return (
      <group name={name}>
        <mesh position={[0, bodyY, 0]} material={palette.wall} castShadow receiveShadow>
          <boxGeometry args={[mainWidth, height, depth]} />
        </mesh>
        {[-1, 1].map((side) => (
          <mesh
            key={`wing-${side}`}
            position={[side * offset, PAD_TOP + wingHeight / 2, 0]}
            material={palette.wall}
            castShadow
            receiveShadow
          >
            <boxGeometry args={[wingWidth, wingHeight, depth * 0.82]} />
          </mesh>
        ))}
      </group>
    );
  }

  return (
    <mesh name={name} position={[0, bodyY, 0]} material={palette.wall} castShadow receiveShadow>
      <boxGeometry args={[width, height, depth]} />
    </mesh>
  );
}

function WindowPane({ x, y, z, width, height, side, palette, name }) {
  const alongX = side === "front" || side === "back";
  const outward = side === "front" || side === "left" ? -1 : 1;
  const frameArgs = alongX
    ? [width + 0.22, height + 0.22, 0.1]
    : [0.1, height + 0.22, width + 0.22];
  const glassArgs = alongX ? [width, height, 0.08] : [0.08, height, width];
  const framePosition = alongX ? [x, y, z] : [z, y, x];
  const glassPosition = alongX
    ? [x, y, z + outward * 0.075]
    : [z + outward * 0.075, y, x];

  return (
    <group name={name}>
      <mesh position={framePosition} material={palette.trim}>
        <boxGeometry args={frameArgs} />
      </mesh>
      <mesh position={glassPosition} material={palette.glass}>
        <boxGeometry args={glassArgs} />
      </mesh>
    </group>
  );
}

function Windows({ width, depth, storeys, floorHeight, family, palette }) {
  const panes = useMemo(() => {
    const result = [];
    const frontColumns = Math.max(2, Math.min(6, Math.floor(width / 3.2)));
    const sideColumns = Math.max(2, Math.min(5, Math.floor(depth / 3.2)));
    const windowWidth = Math.min(1.5, Math.max(0.75, width / (frontColumns * 2.4)));
    const windowHeight = Math.min(1.5, Math.max(0.9, floorHeight * 0.32));
    const frontZ = -depth / 2 - 0.06;
    const backZ = depth / 2 + 0.06;
    const leftX = -width / 2 - 0.06;
    const rightX = width / 2 + 0.06;

    for (let floor = 0; floor < storeys; floor += 1) {
      const y = PAD_TOP + floor * floorHeight + floorHeight * 0.58;

      for (let column = 0; column < frontColumns; column += 1) {
        const x = -width / 2 + ((column + 0.5) * width) / frontColumns;
        if (floor === 0 && family === "shop" && Math.abs(x) < width * 0.32) continue;
        if (floor === 0 && Math.abs(x) < 2.25) continue;

        result.push({
          key: `front-${floor}-${column}`,
          x,
          y,
          z: frontZ,
          width: windowWidth,
          height: windowHeight,
          side: "front",
        });
        result.push({
          key: `back-${floor}-${column}`,
          x,
          y,
          z: backZ,
          width: windowWidth,
          height: windowHeight,
          side: "back",
        });
      }

      if (width > 9 || storeys > 1) {
        for (let column = 0; column < sideColumns; column += 1) {
          const z = -depth / 2 + ((column + 0.5) * depth) / sideColumns;
          result.push({
            key: `left-${floor}-${column}`,
            x: z,
            y,
            z: leftX,
            width: windowWidth,
            height: windowHeight,
            side: "left",
          });
          result.push({
            key: `right-${floor}-${column}`,
            x: z,
            y,
            z: rightX,
            width: windowWidth,
            height: windowHeight,
            side: "right",
          });
        }
      }
    }

    return result;
  }, [width, depth, storeys, floorHeight, family]);

  return (
    <group name="windows">
      {panes.map((pane) => {
        const { key, ...rest } = pane;
        return (
          <WindowPane key={key} {...rest} palette={palette} name={`window-${key}`} />
        );
      })}
    </group>
  );
}

function Door({ width, depth, height, palette }) {
  const doorWidth = Math.min(2.2, width * 0.24);
  const z = -depth / 2 - 0.12;
  return (
    <group name="door" position={[0, PAD_TOP, 0]}>
      <mesh position={[0, height / 2, z]} material={palette.trim}>
        <boxGeometry args={[doorWidth + 0.36, height + 0.18, 0.14]} />
      </mesh>
      <mesh position={[0, height / 2, z - 0.08]} material={palette.dark}>
        <boxGeometry args={[doorWidth, height, 0.1]} />
      </mesh>
      <mesh position={[doorWidth * 0.28, height * 0.52, z - 0.16]} material={palette.accent}>
        <boxGeometry args={[0.12, 0.12, 0.12]} />
      </mesh>
    </group>
  );
}

function LargeDoors({ width, depth, height, count, palette, groupName = "loading-doors" }) {
  const doorWidth = Math.min(6, (width - 2.4) / count - 0.5);
  const z = -depth / 2 - 0.1;
  return (
    <group name={groupName}>
      {Array.from({ length: count }).map((_, index) => {
        const x = (index - (count - 1) / 2) * (doorWidth + 0.7);
        return (
          <group key={`bay-${index}`} position={[x, PAD_TOP, 0]}>
            <mesh position={[0, height / 2, z]} material={palette.trim}>
              <boxGeometry args={[doorWidth + 0.3, height + 0.2, 0.12]} />
            </mesh>
            <mesh position={[0, height / 2, z - 0.07]} material={palette.dark}>
              <boxGeometry args={[doorWidth, height, 0.1]} />
            </mesh>
            {[0.28, 0.52, 0.76].map((fraction) => (
              <mesh key={fraction} position={[0, height * fraction, z - 0.13]} material={palette.accent}>
                <boxGeometry args={[doorWidth * 0.9, 0.07, 0.04]} />
              </mesh>
            ))}
          </group>
        );
      })}
    </group>
  );
}

function ShopFront({ width, depth, height, palette }) {
  const z = -depth / 2 - 0.12;
  return (
    <group name="shopfront" position={[0, PAD_TOP, 0]}>
      <mesh position={[0, height / 2, z]} material={palette.trim}>
        <boxGeometry args={[width * 0.72, height, 0.14]} />
      </mesh>
      <mesh position={[0, height / 2, z - 0.08]} material={palette.glass}>
        <boxGeometry args={[width * 0.64, height * 0.82, 0.1]} />
      </mesh>
      <mesh position={[0, 0.65, z - 0.16]} material={palette.dark}>
        <boxGeometry args={[width * 0.68, 0.12, 0.18]} />
      </mesh>
    </group>
  );
}

function MarketBays({ width, depth, palette }) {
  const bays = Math.max(2, Math.min(4, Math.floor(width / 5)));
  const bayWidth = Math.min(4.2, width / (bays + 0.6));
  const z = -depth / 2 - 1.15;

  return (
    <group name="market-bays" position={[0, PAD_TOP, 0]}>
      {Array.from({ length: bays }).map((_, index) => {
        const x = (index - (bays - 1) / 2) * (bayWidth + 0.65);
        return (
          <group key={`market-bay-${index}`} position={[x, 0, z]}>
            <mesh position={[0, 0.62, 0]} material={palette.wood} castShadow>
              <boxGeometry args={[bayWidth, 0.9, 1.5]} />
            </mesh>
            {[-1, 1].map((side) => (
              <mesh
                key={`market-post-${side}`}
                position={[side * bayWidth * 0.42, 1.45, 0]}
                material={palette.wood}
              >
                <cylinderGeometry args={[0.07, 0.07, 2.5, 6]} />
              </mesh>
            ))}
            <mesh position={[0, 2.65, 0]} rotation={[0.08, 0, 0]} material={palette.canvas} castShadow>
              <boxGeometry args={[bayWidth + 0.35, 0.12, 1.8]} />
            </mesh>
          </group>
        );
      })}
    </group>
  );
}

function Awning({ width, depth, height, palette }) {
  const awningWidth = Math.min(width * 0.72, 10);
  return (
    <group name="awning" position={[0, PAD_TOP + height, 0]}>
      <mesh
        position={[0, 0.55, -depth / 2 - 1.2]}
        rotation={[-0.2, 0, 0]}
        material={palette.canvas}
        castShadow
      >
        <boxGeometry args={[awningWidth, 0.12, 2.4]} />
      </mesh>
      {[-1, 1].map((side) => (
        <mesh
          key={`awning-post-${side}`}
          position={[side * awningWidth * 0.42, 0.22, -depth / 2 - 2.2]}
          material={palette.wood}
        >
          <cylinderGeometry args={[0.07, 0.07, 1.4, 6]} />
        </mesh>
      ))}
    </group>
  );
}

function EntranceCanopy({ width, depth, height, palette }) {
  const canopyWidth = Math.min(width * 0.5, 12);
  return (
    <group name="entrance" position={[0, PAD_TOP + height, 0]}>
      <mesh position={[0, 0.8, -depth / 2 - 1.55]} material={palette.trim} castShadow>
        <boxGeometry args={[canopyWidth, 0.22, 3.2]} />
      </mesh>
      {[-1, 1].map((side) => (
        <mesh
          key={`canopy-post-${side}`}
          position={[side * canopyWidth * 0.42, 0.2, -depth / 2 - 2.8]}
          material={palette.trim}
          castShadow
        >
          <cylinderGeometry args={[0.13, 0.16, 1.8, 8]} />
        </mesh>
      ))}
    </group>
  );
}

function Balconies({ width, depth, storeys, floorHeight, count, palette }) {
  const floors = Math.max(0, Math.min(count, storeys - 1));
  if (floors === 0) return null;
  const balconyWidth = Math.min(width * 0.58, 8);

  return (
    <group name="balconies">
      {Array.from({ length: floors }).map((_, index) => {
        const floor = index + 1;
        const y = PAD_TOP + floor * floorHeight + 0.18;
        const z = -depth / 2 - 0.62;
        return (
          <group key={`balcony-${floor}`} position={[0, y, z]}>
            <mesh material={palette.trim} castShadow receiveShadow>
              <boxGeometry args={[balconyWidth, 0.2, 1.15]} />
            </mesh>
            <mesh position={[0, 0.48, -0.52]} material={palette.wood}>
              <boxGeometry args={[balconyWidth, 0.82, 0.08]} />
            </mesh>
            {[-1, 1].map((side) => (
              <mesh
                key={`balcony-rail-${side}`}
                position={[side * balconyWidth * 0.47, 0.48, 0]}
                material={palette.wood}
              >
                <boxGeometry args={[0.08, 0.82, 1.1]} />
              </mesh>
            ))}
          </group>
        );
      })}
    </group>
  );
}

function SignBand({ width, depth, height, palette }) {
  return (
    <group name="signage" position={[0, PAD_TOP + height - 0.75, -depth / 2 - 0.16]}>
      <mesh material={palette.sign} castShadow>
        <boxGeometry args={[Math.min(width * 0.68, 11), 0.68, 0.14]} />
      </mesh>
      <mesh position={[0, 0, -0.09]} material={palette.trim}>
        <boxGeometry args={[Math.min(width * 0.5, 8), 0.16, 0.05]} />
      </mesh>
    </group>
  );
}

function HipRoof({ width, depth, height, palette }) {
  const rise = Math.max(1.4, Math.min(3, Math.max(width, depth) * 0.18));
  return (
    <mesh
      name="roof"
      position={[0, PAD_TOP + height + rise / 2, 0]}
      rotation={[0, Math.PI / 4, 0]}
      scale={[(width + 0.9) / 2, 1, (depth + 0.9) / 2]}
      material={palette.roof}
      castShadow
      receiveShadow
    >
      <coneGeometry args={[1, rise, 4]} />
    </mesh>
  );
}

function GableRoof({ width, depth, height, palette }) {
  const overhang = 0.7;
  const halfSpan = depth / 2 + overhang;
  const rise = Math.max(1.2, Math.min(3.2, depth * 0.22));
  const panelLength = Math.hypot(halfSpan, rise);
  const angle = Math.atan2(rise, halfSpan);

  return (
    <group name="roof" position={[0, PAD_TOP + height, 0]}>
      {[1, -1].map((side) => (
        <mesh
          key={`gable-panel-${side}`}
          position={[0, rise / 2, (side * halfSpan) / 2]}
          rotation={[side * angle, 0, 0]}
          material={palette.roof}
          castShadow
          receiveShadow
        >
          <boxGeometry args={[width + overhang * 2, 0.24, panelLength]} />
        </mesh>
      ))}
    </group>
  );
}

function SawtoothRoof({ width, depth, height, palette }) {
  const bays = Math.max(2, Math.round(width / 6));
  const bayWidth = width / bays;
  const rise = 1.35;
  const halfSpan = bayWidth / 2;
  const panelLength = Math.hypot(halfSpan, rise);
  const angle = Math.atan2(rise, halfSpan);

  return (
    <group name="roof" position={[0, PAD_TOP + height, 0]}>
      {Array.from({ length: bays }).map((_, bay) => {
        const centre = -width / 2 + (bay + 0.5) * bayWidth;
        return (
          <group key={`saw-${bay}`}>
            {[1, -1].map((side) => (
              <mesh
                key={`panel-${side}`}
                position={[centre + (side * halfSpan) / 2, rise / 2, 0]}
                rotation={[0, 0, side > 0 ? -angle : angle]}
                material={palette.roof}
                castShadow
                receiveShadow
              >
                <boxGeometry args={[panelLength, 0.2, depth + 1.2]} />
              </mesh>
            ))}
            <mesh position={[centre + halfSpan, rise * 0.55, 0]} material={palette.glass}>
              <boxGeometry args={[0.08, rise * 0.85, depth + 1.1]} />
            </mesh>
          </group>
        );
      })}
    </group>
  );
}

function FlatRoof({ width, depth, height, palette }) {
  return (
    <group name="roof" position={[0, PAD_TOP + height, 0]}>
      <mesh position={[0, 0.22, 0]} material={palette.roof} castShadow receiveShadow>
        <boxGeometry args={[width + 0.9, 0.44, depth + 0.9]} />
      </mesh>
      <mesh position={[0, 0.5, 0]} material={palette.trim}>
        <boxGeometry args={[width + 0.2, 0.16, depth + 0.2]} />
      </mesh>
    </group>
  );
}

function Roof({ type, width, depth, height, palette }) {
  switch (type) {
    case "hip":
      return <HipRoof width={width} depth={depth} height={height} palette={palette} />;
    case "gable":
      return <GableRoof width={width} depth={depth} height={height} palette={palette} />;
    case "sawtooth":
      return <SawtoothRoof width={width} depth={depth} height={height} palette={palette} />;
    case "none":
      return null;
    case "flat":
    default:
      return <FlatRoof width={width} depth={depth} height={height} palette={palette} />;
  }
}

function RooftopEquipment({ width, depth, height, palette }) {
  const units = [
    [-width * 0.22, depth * 0.16],
    [width * 0.16, -depth * 0.18],
  ];
  return (
    <group name="equipment" position={[0, PAD_TOP + height, 0]}>
      {units.map(([x, z], index) => (
        <mesh key={`unit-${index}`} position={[x, 0.85, z]} material={palette.dark} castShadow>
          <boxGeometry args={[2.1, 1.3, 1.7]} />
        </mesh>
      ))}
    </group>
  );
}

/**
 * Generic city building. Pass a CITY_BUILDINGS entry as `building`, or the
 * legacy position/size/style props for one-off structures.
 */
export default function Building({ building, position, size, style = "portuguese", seed = 0 }) {
  const spec = useMemo(
    () => toBuildingSpec({ building, position, size, style, seed }),
    [building, position, size, style, seed]
  );
  const [width, depth] = spec.footprint;
  const storeys = Math.max(1, spec.storeys ?? 1);
  const floorHeight = Math.max(1, spec.floorHeight ?? (spec.height ?? 5));
  const height = storeys * floorHeight;
  const family = spec.family ?? "house";
  const rotation = spec.rotation ?? 0;
  const profile = useMemo(
    () => getSiteProfile(spec.position, spec.footprint, rotation),
    [spec.position, spec.footprint, rotation]
  );
  const palette = useMemo(
    () => getPalette(spec.style ?? style, (spec.catalogIndex ?? seed) + 1),
    [spec.style, spec.catalogIndex, style, seed]
  );

  const frontDoorHeight = Math.min(2.7, floorHeight * 0.72);
  const showShopfront = family === "shop";
  const showDoor =
    !showShopfront && family !== "warehouse" && family !== "emergency" && family !== "market";

  return (
    <group
      name={`building-${spec.id ?? "generic"}`}
      position={[profile.x, profile.high, profile.z]}
      rotation={[0, rotation, 0]}
    >
      <SitePad
        name="foundation"
        profile={profile}
        width={width}
        depth={depth}
        material={palette.stone}
      />

      <WallBody
        name="walls"
        width={width}
        depth={depth}
        storeys={storeys}
        floorHeight={floorHeight}
        palette={palette}
        family={family}
      />

      <Windows
        width={width}
        depth={depth}
        storeys={storeys}
        floorHeight={floorHeight}
        family={family}
        palette={palette}
      />

      {spec.largeDoors > 0 && (
        <LargeDoors
          width={width}
          depth={depth}
          height={Math.min(5.2, floorHeight * 0.78)}
          count={spec.largeDoors}
          palette={palette}
          groupName={family === "emergency" ? "apparatus-bays" : "loading-doors"}
        />
      )}

      {showShopfront && (
        <ShopFront width={width} depth={depth} height={floorHeight * 0.84} palette={palette} />
      )}

      {family === "market" && <MarketBays width={width} depth={depth} palette={palette} />}

      {showDoor && (
        <Door width={width} depth={depth} height={frontDoorHeight} palette={palette} />
      )}

      {spec.awning && (
        <Awning width={width} depth={depth} height={frontDoorHeight + 0.55} palette={palette} />
      )}

      {spec.canopy && (
        <EntranceCanopy
          width={width}
          depth={depth}
          height={Math.min(height - 0.8, frontDoorHeight + 2.2)}
          palette={palette}
        />
      )}

      <Balconies
        width={width}
        depth={depth}
        storeys={storeys}
        floorHeight={floorHeight}
        count={spec.balconies ?? 0}
        palette={palette}
      />

      {spec.signage && (
        <SignBand width={width} depth={depth} height={height} palette={palette} />
      )}

      <Roof type={spec.roof} width={width} depth={depth} height={height} palette={palette} />

      {family === "industrial" && (
        <RooftopEquipment width={width} depth={depth} height={height} palette={palette} />
      )}
    </group>
  );
}
