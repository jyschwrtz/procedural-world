import { createNoise, createRandom } from "./random.js";

export const WORLD_SIZE = 100;

export type Terrain = "ocean" | "beach" | "grassland" | "forest" | "mountain";
export type World = Terrain[][];

interface Landmass {
  centerX: number;
  centerY: number;
  radiusX: number;
  radiusY: number;
  rotation: number;
  warp: number;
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

function ellipseDistance(
  x: number,
  y: number,
  landmass: Landmass,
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
  const elevationNoise = createNoise(`${seed}:elevation`);
  const random = createRandom(`${seed}:landmarks`);
  const world: World = [];
  const centerX = 49.5 + (random() - 0.5) * 6;
  const centerY = 49.5 + (random() - 0.5) * 6;
  const radiusX = 30 + random() * 5;
  const radiusY = 27 + random() * 8;
  const landmasses: Landmass[] = [
    {
      centerX,
      centerY,
      radiusX,
      radiusY,
      rotation: random() * Math.PI,
      warp: 3.5 + random() * 2.5,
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
      warp: 1.5 + random() * 1.5,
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
      const islandSize = 3.5 + random() * 3.5;
      const island: Landmass = {
        centerX: islandCenterX,
        centerY: islandCenterY,
        radiusX: islandSize * (0.8 + random() * 0.6),
        radiusY: islandSize * (0.65 + random() * 0.6),
        rotation: random() * Math.PI,
        warp: 0.8 + random() * 1.2,
      };
      const cosine = Math.cos(island.rotation);
      const sine = Math.sin(island.rotation);
      const extentX =
        Math.sqrt((island.radiusX * cosine) ** 2 + (island.radiusY * sine) ** 2) +
        island.warp +
        3;
      const extentY =
        Math.sqrt((island.radiusX * sine) ** 2 + (island.radiusY * cosine) ** 2) +
        island.warp +
        3;
      if (
        islandCenterX - extentX < 2 ||
        islandCenterX + extentX > WORLD_SIZE - 3 ||
        islandCenterY - extentY < 2 ||
        islandCenterY + extentY > WORLD_SIZE - 3
      ) {
        continue;
      }

      landmasses.push(island);
    }
  }

  for (let y = 0; y < WORLD_SIZE; y += 1) {
    const row: Terrain[] = [];
    for (let x = 0; x < WORLD_SIZE; x += 1) {
      let landScore = Number.NEGATIVE_INFINITY;
      for (const landmass of landmasses) {
        const warpX = (warpNoise(x / 13 + 19, y / 13 - 7) - 0.5) * landmass.warp;
        const warpY = (warpNoise(x / 13 - 37, y / 13 + 23) - 0.5) * landmass.warp;
        const score = 1 - ellipseDistance(x + warpX, y + warpY, landmass);
        landScore = Math.max(landScore, score);
      }

      const broadShape = fractalNoise(coastNoise, x, y);
      const fineShape = detailNoise(x / 5, y / 5);
      const boundaryNoise = (broadShape - 0.5) * 0.52 + (fineShape - 0.5) * 0.12;
      const coastline = 0.18 - landScore - boundaryNoise;

      if (coastline > 0.035) {
        row.push("ocean");
        continue;
      }

      if (coastline > -0.07) {
        row.push("beach");
        continue;
      }

      const elevation = landScore + (fractalNoise(elevationNoise, x, y) - 0.5) * 0.35;
      const vegetation = detailNoise(x / 8 + 101, y / 8 - 41);
      if (elevation > 0.43 && broadShape > 0.48) {
        row.push("mountain");
      } else if (vegetation > 0.54) {
        row.push("forest");
      } else {
        row.push("grassland");
      }
    }
    world.push(row);
  }

  return world;
}
