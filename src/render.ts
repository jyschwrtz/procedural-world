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
      const hasVegetation = tile.vegetationPattern > 1 - tile.vegetationDensity;
      const color =
        tile.waterFeature === "lake"
          ? LAKE_COLOR
          : (hasVegetation && VEGETATION_COLORS[tile.biome]) || COLORS[tile.biome];
      const reliefShade =
        tile.terrain === "ocean" || tile.terrain === "beach"
          ? 0
          : Math.round((tile.elevation - 0.45) * 16);
      const variation = (hash(x, y) % 17) - 8 + reliefShade;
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
