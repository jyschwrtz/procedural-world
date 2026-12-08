import type { Biome, World } from "./world.js";

const PIXELS_PER_TILE = 8;
const LAKE_COLOR: [number, number, number] = [62, 132, 147];
const RIVER_LOWLAND_COLOR: [number, number, number] = [55, 121, 145];
const RIVER_HIGHLAND_COLOR: [number, number, number] = [161, 211, 201];

const COLORS: Record<Biome, [number, number, number]> = {
  ocean: [47, 111, 126],
  beach: [207, 183, 128],
  tundra: [166, 181, 165],
  taiga: [74, 117, 91],
  "temperate-forest": [56, 112, 76],
  rainforest: [38, 94, 58],
  grassland: [137, 171, 108],
  savanna: [181, 158, 83],
  desert: [207, 172, 111],
  alpine: [166, 169, 160],
};

const VEGETATION_COLORS: Partial<Record<Biome, [number, number, number]>> = {
  tundra: [133, 153, 142],
  taiga: [39, 82, 61],
  "temperate-forest": [30, 82, 51],
  rainforest: [19, 70, 43],
  grassland: [103, 140, 78],
  savanna: [137, 119, 53],
  desert: [160, 128, 77],
  alpine: [126, 133, 128],
};

const TREE_BIOMES = new Set<Biome>(["taiga", "temperate-forest", "rainforest"]);
const GRASS_COLORS: Partial<Record<Biome, string>> = {
  tundra: "#c2cbb3",
  grassland: "#d1d58e",
  savanna: "#ddc878",
  desert: "#d2b778",
  alpine: "#d0d5c9",
};

function hash(x: number, y: number): number {
  let value = Math.imul(x + 1, 374761393) + Math.imul(y + 1, 668265263);
  value = Math.imul(value ^ (value >>> 13), 1274126177);
  return (value ^ (value >>> 16)) >>> 0;
}

function riverColorAtElevation(elevation: number): string {
  const blend = Math.max(0, Math.min(1, (elevation - 0.05) / 0.55));
  const color = RIVER_LOWLAND_COLOR.map((channel, index) =>
    Math.round(channel + (RIVER_HIGHLAND_COLOR[index] - channel) * blend),
  );
  return `rgb(${color.join(",")})`;
}

function randomAt(x: number, y: number, salt: number): number {
  return hash(x + salt * 977, y - salt * 131) / 4294967296;
}

function isLandTile(world: World, x: number, y: number): boolean {
  if (x < 0 || y < 0 || y >= world.length || x >= world[y].length) return false;
  const terrain = world[y][x].terrain;
  return terrain !== "ocean" && terrain !== "beach";
}

function hasNeighbor(world: World, x: number, y: number, terrain: "ocean" | "beach"): boolean {
  return (
    world[y - 1]?.[x]?.terrain === terrain ||
    world[y + 1]?.[x]?.terrain === terrain ||
    world[y]?.[x - 1]?.terrain === terrain ||
    world[y]?.[x + 1]?.terrain === terrain
  );
}

function drawTree(
  context: CanvasRenderingContext2D,
  x: number,
  y: number,
  biome: Biome,
  salt: number,
): void {
  const centerX = x + 0.41 + randomAt(x, y, salt) * 0.18;
  const scale = 1.55 + randomAt(x, y, salt + 1) * 0.65;
  const conifer = biome === "taiga";
  const shadow =
    biome === "rainforest" ? "#174a34" : biome === "taiga" ? "#24583f" : "#28553a";
  const canopy =
    biome === "rainforest" ? "#286b43" : biome === "taiga" ? "#3d7850" : "#477e4c";
  const highlight =
    biome === "rainforest" ? "#559256" : biome === "taiga" ? "#6d9a5d" : "#77a263";

  context.fillStyle = "#725b3c";
  context.fillRect(centerX - 0.05, y + 0.66, 0.1, 0.38);
  context.fillStyle = shadow;
  if (conifer) {
    context.beginPath();
    context.moveTo(centerX, y - 0.48);
    context.lineTo(centerX - 0.4 * scale, y + 0.72);
    context.lineTo(centerX + 0.4 * scale, y + 0.72);
    context.closePath();
    context.fill();
    context.fillStyle = canopy;
    context.beginPath();
    context.moveTo(centerX, y - 0.08);
    context.lineTo(centerX - 0.5 * scale, y + 0.9);
    context.lineTo(centerX + 0.5 * scale, y + 0.9);
    context.closePath();
    context.fill();
    context.fillStyle = highlight;
    context.beginPath();
    context.moveTo(centerX - 0.03, y - 0.38);
    context.lineTo(centerX - 0.32 * scale, y + 0.65);
    context.lineTo(centerX + 0.02, y + 0.62);
    context.closePath();
    context.fill();
    return;
  }

  context.fillStyle = shadow;
  context.beginPath();
  context.ellipse(centerX, y + 0.16, 0.38 * scale, 0.42 * scale, 0, 0, Math.PI * 2);
  context.ellipse(centerX - 0.22 * scale, y + 0.39, 0.28 * scale, 0.34 * scale, 0, 0, Math.PI * 2);
  context.ellipse(centerX + 0.22 * scale, y + 0.39, 0.28 * scale, 0.34 * scale, 0, 0, Math.PI * 2);
  context.fill();
  context.fillStyle = canopy;
  context.beginPath();
  context.ellipse(centerX - 0.02, y + 0.12, 0.32 * scale, 0.34 * scale, 0, 0, Math.PI * 2);
  context.ellipse(centerX - 0.2 * scale, y + 0.35, 0.22 * scale, 0.26 * scale, 0, 0, Math.PI * 2);
  context.ellipse(centerX + 0.2 * scale, y + 0.35, 0.22 * scale, 0.26 * scale, 0, 0, Math.PI * 2);
  context.fill();
  context.fillStyle = highlight;
  context.beginPath();
  context.ellipse(centerX - 0.16 * scale, y - 0.02, 0.16 * scale, 0.12 * scale, -0.3, 0, Math.PI * 2);
  context.fill();
}

function drawGrass(
  context: CanvasRenderingContext2D,
  x: number,
  y: number,
  biome: Biome,
  salt: number,
): void {
  const color = GRASS_COLORS[biome];
  if (!color) return;

  const startX = x + 0.2 + randomAt(x, y, salt) * 0.6;
  const height = 0.27 + randomAt(x, y, salt + 1) * 0.2;
  context.strokeStyle = color;
  context.lineWidth = 0.11;
  context.lineCap = "round";
  context.beginPath();
  context.moveTo(startX - 0.11, y + 0.83);
  context.lineTo(startX - 0.04, y + 0.83 - height * 0.7);
  context.moveTo(startX, y + 0.84);
  context.lineTo(startX + 0.015, y + 0.84 - height);
  context.moveTo(startX + 0.1, y + 0.83);
  context.lineTo(startX + 0.06, y + 0.83 - height * 0.75);
  context.stroke();
}

function drawRock(
  context: CanvasRenderingContext2D,
  x: number,
  y: number,
  salt: number,
): void {
  const rockX = x + 0.2 + randomAt(x, y, salt) * 0.6;
  const rockY = y + 0.55 + randomAt(x, y, salt + 1) * 0.27;
  const size = 0.24 + randomAt(x, y, salt + 2) * 0.08;
  context.fillStyle = "#6e766d";
  context.beginPath();
  context.moveTo(rockX - size, rockY + size * 0.25);
  context.lineTo(rockX - size * 0.55, rockY - size * 0.6);
  context.lineTo(rockX + size * 0.2, rockY - size);
  context.lineTo(rockX + size, rockY + size * 0.3);
  context.closePath();
  context.fill();
  context.fillStyle = "#c0c2ae";
  context.beginPath();
  context.moveTo(rockX - size * 0.4, rockY - size * 0.38);
  context.lineTo(rockX + size * 0.2, rockY - size);
  context.lineTo(rockX + size * 0.5, rockY - size * 0.1);
  context.closePath();
  context.fill();
}

function drawLandDetails(
  context: CanvasRenderingContext2D,
  world: World,
  width: number,
  height: number,
): void {
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const tile = world[y][x];
      if (!isLandTile(world, x, y) || tile.waterFeature === "lake") continue;

      if (
        TREE_BIOMES.has(tile.biome) &&
        tile.vegetationPattern > 1 - tile.vegetationDensity &&
        randomAt(x, y, 4) < 0.58
      ) {
        drawTree(context, x, y, tile.biome, 5);
        const secondTreeChance =
          tile.biome === "rainforest" ? 0.3 : tile.biome === "temperate-forest" ? 0.1 : 0;
        if (randomAt(x, y, 8) > 1 - secondTreeChance) {
          drawTree(context, x, y, tile.biome, 9);
        }
      } else if (
        GRASS_COLORS[tile.biome] &&
        tile.vegetationPattern > 0.25 &&
        randomAt(x, y, 12) < 0.18 + tile.vegetationDensity * 0.48
      ) {
        drawGrass(context, x, y, tile.biome, 13);
      }

      const rockChance =
        tile.terrain === "mountain"
          ? 0.22
          : tile.terrain === "highlands"
            ? 0.14
            : tile.terrain === "hills"
              ? 0.07
              : tile.biome === "alpine"
                ? 0.16
                : 0;
      if (rockChance > 0 && randomAt(x, y, 20) < rockChance) {
        drawRock(context, x, y, 21);
      }
    }
  }
}

function drawCoastlineDetails(
  context: CanvasRenderingContext2D,
  world: World,
  width: number,
  height: number,
): void {
  context.lineCap = "round";
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      if (world[y][x].terrain !== "ocean") continue;
      const edges = [
        { x: 0, y: -1 },
        { x: 1, y: 0 },
        { x: 0, y: 1 },
        { x: -1, y: 0 },
      ];

      for (let edge = 0; edge < edges.length; edge += 1) {
        const { x: offsetX, y: offsetY } = edges[edge];
        const nextX = x + offsetX;
        const nextY = y + offsetY;
        if (!isLandTile(world, nextX, nextY) && world[nextY]?.[nextX]?.terrain !== "beach") {
          continue;
        }
        if (randomAt(x, y, 30 + edge) < 0.25) continue;

        const along = 0.12 + randomAt(x, y, 34 + edge) * 0.45;
        const length = 0.2 + randomAt(x, y, 38 + edge) * 0.3;
        context.strokeStyle = `rgba(205, 226, 204, ${0.4 + randomAt(x, y, 42 + edge) * 0.3})`;
        context.lineWidth = 0.1 + randomAt(x, y, 46 + edge) * 0.05;
        context.beginPath();
        if (offsetY === -1) {
          context.moveTo(x + along, y + 0.04);
          context.lineTo(x + along + length, y + 0.04);
        } else if (offsetX === 1) {
          context.moveTo(x + 0.96, y + along);
          context.lineTo(x + 0.96, y + along + length);
        } else if (offsetY === 1) {
          context.moveTo(x + along, y + 0.96);
          context.lineTo(x + along + length, y + 0.96);
        } else {
          context.moveTo(x + 0.04, y + along);
          context.lineTo(x + 0.04, y + along + length);
        }
        context.stroke();
      }
    }
  }
}

export function renderWorld(canvas: HTMLCanvasElement, world: World): void {
  const context = canvas.getContext("2d");
  if (!context) {
    throw new Error("This browser does not support Canvas 2D.");
  }

  const width = world[0]?.length ?? 0;
  const height = world.length;
  const image = context.createImageData(width, height);

  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const tile = world[y][x];
      const shallowWater =
        tile.terrain === "ocean" && hasNeighbor(world, x, y, "beach") ? 8 : 0;
      const wetSand =
        tile.terrain === "beach" && hasNeighbor(world, x, y, "ocean") ? 4 : 0;
      const hasVegetation = tile.vegetationPattern > 1 - tile.vegetationDensity;
      const color =
        tile.waterFeature === "lake"
          ? LAKE_COLOR
          : (hasVegetation && VEGETATION_COLORS[tile.biome]) || COLORS[tile.biome];
      const elevationShade =
        tile.terrain === "ocean" || tile.terrain === "beach"
          ? 0
          : Math.round((tile.elevation - 0.35) * 14);
      const west = isLandTile(world, x - 1, y) ? world[y][x - 1].elevation : tile.elevation;
      const east = isLandTile(world, x + 1, y) ? world[y][x + 1].elevation : tile.elevation;
      const north = isLandTile(world, x, y - 1) ? world[y - 1][x].elevation : tile.elevation;
      const south = isLandTile(world, x, y + 1) ? world[y + 1][x].elevation : tile.elevation;
      const hillshade =
        tile.terrain === "ocean" || tile.terrain === "beach"
          ? 0
          : Math.max(
              -12,
              Math.min(12, Math.round(((west - east) + (north - south) * 0.7) * 210)),
            );
      const variation =
        (hash(x, y) % 17) - 8 + elevationShade + hillshade + shallowWater + wetSand;
      const offset = (y * width + x) * 4;
      image.data[offset] = Math.max(0, Math.min(255, color[0] + variation));
      image.data[offset + 1] = Math.max(0, Math.min(255, color[1] + variation));
      image.data[offset + 2] = Math.max(0, Math.min(255, color[2] + variation));
      image.data[offset + 3] = 255;
    }
  }

  canvas.width = width * PIXELS_PER_TILE;
  canvas.height = height * PIXELS_PER_TILE;
  context.imageSmoothingEnabled = false;
  context.putImageData(image, 0, 0);
  context.drawImage(canvas, 0, 0, width, height, 0, 0, canvas.width, canvas.height);

  context.save();
  context.scale(PIXELS_PER_TILE, PIXELS_PER_TILE);
  context.lineCap = "round";
  context.lineJoin = "round";
  drawLandDetails(context, world, width, height);
  drawCoastlineDetails(context, world, width, height);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const tile = world[y][x];
      if (tile.waterFeature !== "river" || tile.flowTo === null) continue;

      const nextX = tile.flowTo % width;
      const nextY = Math.floor(tile.flowTo / width);
      const downstream = world[nextY][nextX];
      context.strokeStyle = riverColorAtElevation((tile.elevation + downstream.elevation) / 2);
      context.lineWidth = 0.35 + tile.riverWidth * 0.25;
      context.beginPath();
      context.moveTo(x + 0.5, y + 0.5);
      context.lineTo(nextX + 0.5, nextY + 0.5);
      context.stroke();
    }
  }
  context.restore();
}
