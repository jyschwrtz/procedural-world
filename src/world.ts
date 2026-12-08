import { createNoise, createRandom } from "./random.js";

export const WORLD_SIZE = 100;
const REFERENCE_WORLD_SIZE = 100;

export type Terrain =
  | "ocean"
  | "beach"
  | "grassland"
  | "hills"
  | "highlands"
  | "mountain";

export type Biome =
  | "ocean"
  | "beach"
  | "tundra"
  | "taiga"
  | "temperate-forest"
  | "rainforest"
  | "grassland"
  | "savanna"
  | "desert"
  | "alpine";

export type WaterFeature = "none" | "river" | "lake";

export interface WorldTile {
  terrain: Terrain;
  biome: Biome;
  elevation: number;
  temperature: number;
  moisture: number;
  vegetationDensity: number;
  vegetationPattern: number;
  waterFeature: WaterFeature;
  riverWidth: number;
  flowTo: number | null;
}

export type World = WorldTile[][];

const TERRAIN_THRESHOLDS = {
  hills: 0.39,
  highlands: 0.57,
  mountain: 0.72,
};

const CLIMATE_PARAMETERS = {
  polarFalloff: 0.72,
  temperatureNoise: 0.22,
  elevationCooling: 0.3,
  moistureBase: 0.05,
  moistureNoise: 0.78,
  coastalMoisture: 0.16,
  vegetationScale: 2.5,
};

const BIOME_THRESHOLDS = {
  alpineElevation: 0.84,
  coldTemperature: 0.28,
  coolTemperature: 0.43,
  warmTemperature: 0.68,
  dryMoisture: 0.28,
  forestMoisture: 0.62,
};

const HYDROLOGY_PARAMETERS = {
  depressionDepth: 0.035,
  minimumLakeTiles: 3,
  riverCatchmentRatio: 0.012,
};

const DRAINAGE_NEIGHBORS: readonly [number, number][] = [
  [-1, -1],
  [0, -1],
  [1, -1],
  [-1, 0],
  [1, 0],
  [-1, 1],
  [0, 1],
  [1, 1],
];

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

interface ElevationQueueEntry {
  index: number;
  level: number;
}

class ElevationQueue {
  private entries: ElevationQueueEntry[] = [];

  get length(): number {
    return this.entries.length;
  }

  push(entry: ElevationQueueEntry): void {
    let index = this.entries.length;
    this.entries.push(entry);
    while (index > 0) {
      const parentIndex = Math.floor((index - 1) / 2);
      const parent = this.entries[parentIndex];
      if (parent.level < entry.level || (parent.level === entry.level && parent.index < entry.index)) {
        break;
      }
      this.entries[index] = parent;
      index = parentIndex;
    }
    this.entries[index] = entry;
  }

  pop(): ElevationQueueEntry | undefined {
    const first = this.entries[0];
    const last = this.entries.pop();
    if (!first || !last || this.entries.length === 0) return first;

    let index = 0;
    while (true) {
      const leftIndex = index * 2 + 1;
      const rightIndex = leftIndex + 1;
      if (leftIndex >= this.entries.length) break;

      let childIndex = leftIndex;
      const left = this.entries[leftIndex];
      const right = this.entries[rightIndex];
      if (
        right &&
        (right.level < left.level ||
          (right.level === left.level && right.index < left.index))
      ) {
        childIndex = rightIndex;
      }

      const child = this.entries[childIndex];
      if (last.level < child.level || (last.level === child.level && last.index < child.index)) {
        break;
      }
      this.entries[index] = child;
      index = childIndex;
    }
    this.entries[index] = last;
    return first;
  }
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

function temperatureAt(sampleY: number, elevation: number, noise: number): number {
  const latitude = sampleY / (WORLD_SIZE - 1);
  const baseTemperature = 1 - Math.abs(latitude * 2 - 1) * CLIMATE_PARAMETERS.polarFalloff;
  return clamp(
    baseTemperature +
      (noise - 0.5) * CLIMATE_PARAMETERS.temperatureNoise -
      elevation * CLIMATE_PARAMETERS.elevationCooling,
    0,
    1,
  );
}

function classifyBiome(temperature: number, moisture: number, elevation: number): Biome {
  if (elevation >= BIOME_THRESHOLDS.alpineElevation) return "alpine";
  if (temperature < BIOME_THRESHOLDS.coldTemperature) {
    return moisture > 0.46 ? "taiga" : "tundra";
  }
  if (temperature < BIOME_THRESHOLDS.coolTemperature) {
    return moisture > 0.5 ? "taiga" : "tundra";
  }
  if (temperature > BIOME_THRESHOLDS.warmTemperature) {
    if (moisture < BIOME_THRESHOLDS.dryMoisture) return "desert";
    if (moisture < BIOME_THRESHOLDS.forestMoisture) return "savanna";
    return "rainforest";
  }
  if (moisture < BIOME_THRESHOLDS.dryMoisture) return "desert";
  if (moisture > BIOME_THRESHOLDS.forestMoisture) return "temperate-forest";
  return "grassland";
}

function vegetationDensityFor(biome: Biome, moisture: number): number {
  const baseDensity: Record<Biome, number> = {
    ocean: 0,
    beach: 0,
    tundra: 0.1,
    taiga: 0.62,
    "temperate-forest": 0.72,
    rainforest: 0.9,
    grassland: 0.16,
    savanna: 0.34,
    desert: 0.04,
    alpine: 0.08,
  };
  return clamp(baseDensity[biome] + (moisture - 0.5) * 0.2, 0, 1);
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

function addHydrology(world: World): void {
  const height = world.length;
  const width = world[0]?.length ?? 0;
  const tileCount = width * height;
  const elevations = new Float64Array(tileCount);
  const filledElevations = new Float64Array(tileCount).fill(Number.POSITIVE_INFINITY);
  const visited = new Uint8Array(tileCount);
  const parent = new Int32Array(tileCount).fill(-1);
  const landIndices: number[] = [];
  let landTileCount = 0;

  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const index = y * width + x;
      const tile = world[y][x];
      elevations[index] = tile.elevation;
      if (tile.terrain !== "ocean") landIndices.push(index);
      if (tile.terrain !== "ocean" && tile.terrain !== "beach") landTileCount += 1;
    }
  }

  const queue = new ElevationQueue();
  for (let index = 0; index < tileCount; index += 1) {
    if (world[Math.floor(index / width)][index % width].terrain !== "ocean") continue;
    visited[index] = 1;
    filledElevations[index] = elevations[index];
    queue.push({ index, level: elevations[index] });
  }

  while (queue.length > 0) {
    const current = queue.pop();
    if (!current) break;
    const currentX = current.index % width;
    const currentY = Math.floor(current.index / width);

    for (const [offsetX, offsetY] of DRAINAGE_NEIGHBORS) {
      const nextX = currentX + offsetX;
      const nextY = currentY + offsetY;
      if (nextX < 0 || nextX >= width || nextY < 0 || nextY >= height) continue;

      const nextIndex = nextY * width + nextX;
      if (visited[nextIndex]) continue;

      visited[nextIndex] = 1;
      parent[nextIndex] = current.index;
      const nextLevel = Math.max(elevations[nextIndex], current.level + 0.00001);
      filledElevations[nextIndex] = nextLevel;
      queue.push({ index: nextIndex, level: nextLevel });
    }
  }

  const downstream = new Int32Array(tileCount).fill(-1);
  const depressionCandidates = new Uint8Array(tileCount);
  for (const index of landIndices) {
    const x = index % width;
    const y = Math.floor(index / width);
    let target = -1;
    let steepestDrop = 0;

    for (const [offsetX, offsetY] of DRAINAGE_NEIGHBORS) {
      const nextX = x + offsetX;
      const nextY = y + offsetY;
      if (nextX < 0 || nextX >= width || nextY < 0 || nextY >= height) continue;

      const nextIndex = nextY * width + nextX;
      const drop = filledElevations[index] - filledElevations[nextIndex];
      const distance = offsetX !== 0 && offsetY !== 0 ? Math.SQRT2 : 1;
      const slope = drop / distance;
      if (slope > steepestDrop) {
        steepestDrop = slope;
        target = nextIndex;
      }
    }

    downstream[index] = target >= 0 ? target : parent[index];
    const tile = world[y][x];
    depressionCandidates[index] =
      tile.terrain !== "beach" &&
      filledElevations[index] - elevations[index] >= HYDROLOGY_PARAMETERS.depressionDepth
        ? 1
        : 0;
  }

  const lakes = new Uint8Array(tileCount);
  const checked = new Uint8Array(tileCount);
  for (const start of landIndices) {
    if (!depressionCandidates[start] || checked[start]) continue;

    const component = [start];
    checked[start] = 1;
    for (let cursor = 0; cursor < component.length; cursor += 1) {
      const index = component[cursor];
      const x = index % width;
      const y = Math.floor(index / width);
      for (const [offsetX, offsetY] of DRAINAGE_NEIGHBORS) {
        const nextX = x + offsetX;
        const nextY = y + offsetY;
        if (nextX < 0 || nextX >= width || nextY < 0 || nextY >= height) continue;

        const nextIndex = nextY * width + nextX;
        if (!depressionCandidates[nextIndex] || checked[nextIndex]) continue;
        checked[nextIndex] = 1;
        component.push(nextIndex);
      }
    }

    if (component.length >= HYDROLOGY_PARAMETERS.minimumLakeTiles) {
      for (const index of component) lakes[index] = 1;
    }
  }

  const accumulation = new Float64Array(tileCount);
  for (const index of landIndices) {
    const tile = world[Math.floor(index / width)][index % width];
    accumulation[index] =
      tile.terrain === "beach" ? 0.2 : 0.65 + tile.moisture * 0.7;
  }

  landIndices.sort(
    (first, second) =>
      filledElevations[second] - filledElevations[first] || first - second,
  );
  for (const index of landIndices) {
    const target = downstream[index];
    if (target >= 0) accumulation[target] += accumulation[index];
  }

  const riverThreshold = Math.max(
    8,
    landTileCount * HYDROLOGY_PARAMETERS.riverCatchmentRatio,
  );
  for (let index = 0; index < tileCount; index += 1) {
    const tile = world[Math.floor(index / width)][index % width];
    tile.flowTo = downstream[index] >= 0 ? downstream[index] : null;
    if (lakes[index]) {
      tile.waterFeature = "lake";
    } else if (tile.terrain !== "ocean" && accumulation[index] >= riverThreshold) {
      tile.waterFeature = "river";
      tile.riverWidth =
        accumulation[index] >= riverThreshold * 5
          ? 3
          : accumulation[index] >= riverThreshold * 2
            ? 2
            : 1;
    }
  }
}

export function generateWorld(seed: string): World {
  const warpNoise = createNoise(`${seed}:warp`);
  const coastNoise = createNoise(`${seed}:coast`);
  const detailNoise = createNoise(`${seed}:detail`);
  const microNoise = createNoise(`${seed}:micro`);
  const elevationNoise = createNoise(`${seed}:elevation`);
  const ridgeNoise = createNoise(`${seed}:ridges`);
  const temperatureNoise = createNoise(`${seed}:temperature`);
  const moistureNoise = createNoise(`${seed}:moisture`);
  const vegetationNoise = createNoise(`${seed}:vegetation`);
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
      const temperatureField = multiScaleNoise(temperatureNoise, sampleX, sampleY);
      const moistureField = multiScaleNoise(moistureNoise, sampleX, sampleY);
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
      const inlandness = smoothstep((landScore - 0.12) / 0.72);
      const moisture = clamp(
        CLIMATE_PARAMETERS.moistureBase +
          moistureField * CLIMATE_PARAMETERS.moistureNoise +
          (1 - inlandness) * CLIMATE_PARAMETERS.coastalMoisture,
        0,
        1,
      );

      if (coastline > 0.035) {
        const elevation = -0.15;
        row.push({
          terrain: "ocean",
          biome: "ocean",
          elevation,
          temperature: temperatureAt(sampleY, elevation, temperatureField),
          moisture,
          vegetationDensity: 0,
          vegetationPattern: 0,
          waterFeature: "none",
          riverWidth: 0,
          flowTo: null,
        });
        continue;
      }

      if (coastline > -0.07) {
        const elevation = 0.04;
        row.push({
          terrain: "beach",
          biome: "beach",
          elevation,
          temperature: temperatureAt(sampleY, elevation, temperatureField),
          moisture,
          vegetationDensity: 0,
          vegetationPattern: 0,
          waterFeature: "none",
          riverWidth: 0,
          flowTo: null,
        });
        continue;
      }

      const elevationField = multiScaleNoise(elevationNoise, sampleX, sampleY);
      const offsetX = sampleX - centerX / scale;
      const offsetY = sampleY - centerY / scale;
      const rangeX = offsetX * rangeCosine + offsetY * rangeSine;
      const rangeY = -offsetX * rangeSine + offsetY * rangeCosine;
      const ridgeSignal = ridgeNoise(rangeX / 24, rangeY / 8);
      const ridgeStrength = 1 - Math.abs(ridgeSignal * 2 - 1);
      const ridgeLift = Math.max(0, ridgeStrength - 0.58) * 0.65;
      const elevation = clamp(
        0.07 + inlandness * 0.3 + elevationField * 0.5 + ridgeLift,
        0,
        1,
      );
      const temperature = temperatureAt(sampleY, elevation, temperatureField);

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

      const biome = classifyBiome(temperature, moisture, elevation);

      row.push({
        terrain,
        biome,
        elevation,
        temperature,
        moisture,
        vegetationDensity: vegetationDensityFor(biome, moisture),
        vegetationPattern: vegetationNoise(
          sampleX / CLIMATE_PARAMETERS.vegetationScale + 47,
          sampleY / CLIMATE_PARAMETERS.vegetationScale - 13,
        ),
        waterFeature: "none",
        riverWidth: 0,
        flowTo: null,
      });
    }
    world.push(row);
  }

  addHydrology(world);
  return world;
}
