import { createNoise, createRandom } from "./random.js";

export const WORLD_SIZE = 100;
const REFERENCE_WORLD_SIZE = 100;

export type Terrain =
  | "ocean"
  | "beach"
  | "grassland"
  | "forest"
  | "hills"
  | "highlands"
  | "mountain";

export interface WorldTile {
  terrain: Terrain;
  elevation: number;
}

export type World = WorldTile[][];

const TERRAIN_THRESHOLDS = {
  hills: 0.39,
  highlands: 0.57,
  mountain: 0.72,
  forestRegion: 0.58,
  forestMaxElevation: 0.62,
};

interface Ellipse {
  centerX: number;
  centerY: number;
  radiusX: number;
  radiusY: number;
  rotation: number;
}

interface Landmass extends Ellipse {
  warp: number;
}

interface Bay extends Ellipse {
  depth: number;
}

function smoothstep(value: number): number {
  const clamped = Math.max(0, Math.min(1, value));
  return clamped * clamped * (3 - 2 * clamped);
}

function fractalNoise(
  noise: (x: number, y: number) => number,
  x: number,
  y: number,
): number {
  return (
    noise(x / 23, y / 23) * 0.55 +
    noise(x / 11 + 31, y / 11 - 17) * 0.3 +
    noise(x / 5 + 73, y / 5 + 29) * 0.15
  );
}

function multiScaleNoise(
  noise: (x: number, y: number) => number,
  x: number,
  y: number,
): number {
  return (
    noise(x / 30, y / 30) * 0.6 +
    noise(x / 12 + 31, y / 12 - 17) * 0.28 +
    noise(x / 4 + 73, y / 4 + 29) * 0.12
  );
}

function clamp(value: number, minimum: number, maximum: number): number {
  return Math.max(minimum, Math.min(maximum, value));
}

function ellipseDistance(
  x: number,
  y: number,
  landmass: Ellipse,
): number {
  const dx = x - landmass.centerX;
  const dy = y - landmass.centerY;
  const cosine = Math.cos(landmass.rotation);
  const sine = Math.sin(landmass.rotation);
  const rotatedX = dx * cosine + dy * sine;
  const rotatedY = -dx * sine + dy * cosine;
  return Math.sqrt(
    (rotatedX / landmass.radiusX) ** 2 +
    (rotatedY / landmass.radiusY) ** 2,
  );
}

export function generateWorld(seed: string): World {
  const warpNoise = createNoise(`${seed}:warp`);
  const coastNoise = createNoise(`${seed}:coast`);
  const detailNoise = createNoise(`${seed}:detail`);
  const microNoise = createNoise(`${seed}:micro`);
  const elevationNoise = createNoise(`${seed}:elevation`);
  const regionNoise = createNoise(`${seed}:regions`);
  const ridgeNoise = createNoise(`${seed}:ridges`);
  const random = createRandom(`${seed}:landmarks`);
  const rangeAngle = createRandom(`${seed}:range-direction`)() * Math.PI;
  const rangeCosine = Math.cos(rangeAngle);
  const rangeSine = Math.sin(rangeAngle);
  const world: World = [];
  const scale = WORLD_SIZE / REFERENCE_WORLD_SIZE;
  const centerX = (49.5 + (random() - 0.5) * 6) * scale;
  const centerY = (49.5 + (random() - 0.5) * 6) * scale;
  const islandSize = 0.72 + random() * 0.46;
  const radiusX = (30 + random() * 5) * scale * islandSize;
  const radiusY = (27 + random() * 8) * scale * islandSize;
  const landmasses: Landmass[] = [
    {
      centerX,
      centerY,
      radiusX,
      radiusY,
      rotation: random() * Math.PI,
      warp: (3.5 + random() * 2.5) * scale * islandSize,
    },
  ];

  const peninsulaCount = 1 + Math.floor(random() * 3);
  for (let index = 0; index < peninsulaCount; index += 1) {
    const angle = random() * Math.PI * 2;
    const distance = 0.52 + random() * 0.12;
    landmasses.push({
      centerX: centerX + Math.cos(angle) * radiusX * distance,
      centerY: centerY + Math.sin(angle) * radiusY * distance,
      radiusX: radiusX * (0.2 + random() * 0.1),
      radiusY: radiusY * (0.2 + random() * 0.1),
      rotation: angle + (random() - 0.5) * 0.8,
      warp: (1.5 + random() * 1.5) * scale * islandSize,
    });
  }

  if (random() > 0.42) {
    const islandCount = 1 + Math.floor(random() * 3);
    const clusterAngle = random() * Math.PI * 2;
    for (let index = 0; index < islandCount; index += 1) {
      const angle = clusterAngle + (index - (islandCount - 1) / 2) * 0.2;
      const distance = 1.18 + index * 0.12 + random() * 0.08;
      const islandCenterX = centerX + Math.cos(angle) * radiusX * distance;
      const islandCenterY = centerY + Math.sin(angle) * radiusY * distance;
      const islandRadius = (3.5 + random() * 3.5) * scale * islandSize;
      const island: Landmass = {
        centerX: islandCenterX,
        centerY: islandCenterY,
        radiusX: islandRadius * (0.8 + random() * 0.6),
        radiusY: islandRadius * (0.65 + random() * 0.6),
        rotation: random() * Math.PI,
        warp: (0.8 + random() * 1.2) * scale * islandSize,
      };
      const cosine = Math.cos(island.rotation);
      const sine = Math.sin(island.rotation);
      const extentX =
        Math.sqrt((island.radiusX * cosine) ** 2 + (island.radiusY * sine) ** 2) +
        island.warp +
        3 * scale;
      const extentY =
        Math.sqrt((island.radiusX * sine) ** 2 + (island.radiusY * cosine) ** 2) +
        island.warp +
        3 * scale;
      if (
        islandCenterX - extentX < 2 * scale ||
        islandCenterX + extentX > WORLD_SIZE - 3 * scale ||
        islandCenterY - extentY < 2 * scale ||
        islandCenterY + extentY > WORLD_SIZE - 3 * scale
      ) {
        continue;
      }

      landmasses.push(island);
    }
  }

  const mainIsland = landmasses[0];
  const bayCount = 3 + Math.floor(random() * 4);
  const bays: Bay[] = [];
  for (let index = 0; index < bayCount; index += 1) {
    const angle = random() * Math.PI * 2;
    const localX = mainIsland.radiusX * Math.cos(angle);
    const localY = mainIsland.radiusY * Math.sin(angle);
    const cosine = Math.cos(mainIsland.rotation);
    const sine = Math.sin(mainIsland.rotation);
    const tangentX = -mainIsland.radiusX * Math.sin(angle);
    const tangentY = mainIsland.radiusY * Math.cos(angle);
    const inset = 0.72 + random() * 0.17;
    const size = Math.min(mainIsland.radiusX, mainIsland.radiusY);

    bays.push({
      centerX: mainIsland.centerX + (localX * cosine - localY * sine) * inset,
      centerY: mainIsland.centerY + (localX * sine + localY * cosine) * inset,
      radiusX: size * (0.16 + random() * 0.14),
      radiusY: size * (0.28 + random() * 0.16),
      rotation: mainIsland.rotation + Math.atan2(tangentY, tangentX),
      depth: 0.55 + random() * 0.32,
    });
  }

  for (let y = 0; y < WORLD_SIZE; y += 1) {
    const row: WorldTile[] = [];
    for (let x = 0; x < WORLD_SIZE; x += 1) {
      const sampleX = x / scale;
      const sampleY = y / scale;
      let landScore = Number.NEGATIVE_INFINITY;
      for (let index = 0; index < landmasses.length; index += 1) {
        const landmass = landmasses[index];
        const warpX = (warpNoise(sampleX / 13 + 19, sampleY / 13 - 7) - 0.5) * landmass.warp;
        const warpY = (warpNoise(sampleX / 13 - 37, sampleY / 13 + 23) - 0.5) * landmass.warp;
        const score = 1 - ellipseDistance(x + warpX, y + warpY, landmass);
        landScore = Math.max(landScore, score);
      }

      if (ellipseDistance(x, y, mainIsland) < 1.2) {
        for (const bay of bays) {
          const distance = ellipseDistance(x, y, bay);
          const cut = 1 - smoothstep(distance);
          landScore -= bay.depth * cut;
        }
      }

      const broadShape = fractalNoise(coastNoise, sampleX, sampleY);
      const fineShape = detailNoise(sampleX / 5, sampleY / 5);
      const microShape = microNoise(sampleX / 2.5, sampleY / 2.5);
      const boundaryNoise =
        (broadShape - 0.5) * 0.7 +
        (fineShape - 0.5) * 0.24 +
        (microShape - 0.5) * 0.15;
      const coastline = 0.18 - landScore - boundaryNoise;

      if (coastline > 0.035) {
        row.push({ terrain: "ocean", elevation: -0.15 });
        continue;
      }

      if (coastline > -0.07) {
        row.push({ terrain: "beach", elevation: 0.04 });
        continue;
      }

      const elevationField = multiScaleNoise(elevationNoise, sampleX, sampleY);
      const forestRegion = multiScaleNoise(regionNoise, sampleX, sampleY);
      const offsetX = sampleX - centerX / scale;
      const offsetY = sampleY - centerY / scale;
      const rangeX = offsetX * rangeCosine + offsetY * rangeSine;
      const rangeY = -offsetX * rangeSine + offsetY * rangeCosine;
      const ridgeSignal = ridgeNoise(rangeX / 24, rangeY / 8);
      const ridgeStrength = 1 - Math.abs(ridgeSignal * 2 - 1);
      const inlandness = smoothstep((landScore - 0.12) / 0.72);
      const ridgeLift = Math.max(0, ridgeStrength - 0.58) * 0.65;
      const elevation = clamp(
        0.07 + inlandness * 0.3 + elevationField * 0.5 + ridgeLift,
        0,
        1,
      );

      let terrain: Terrain;
      if (elevation >= TERRAIN_THRESHOLDS.mountain) {
        terrain = "mountain";
      } else if (elevation >= TERRAIN_THRESHOLDS.highlands) {
        terrain = "highlands";
      } else if (elevation >= TERRAIN_THRESHOLDS.hills) {
        terrain = "hills";
      } else {
        terrain = "grassland";
      }

      if (
        elevation < TERRAIN_THRESHOLDS.forestMaxElevation &&
        forestRegion > TERRAIN_THRESHOLDS.forestRegion
      ) {
        terrain = "forest";
      }

      row.push({ terrain, elevation });
    }
    world.push(row);
  }

  return world;
}
