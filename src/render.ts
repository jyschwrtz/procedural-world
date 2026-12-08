import type { Terrain, World } from "./world.js";

const PIXELS_PER_TILE = 8;

const COLORS: Record<Terrain, [number, number, number]> = {
  ocean: [47, 111, 126],
  beach: [207, 183, 128],
  grassland: [137, 171, 108],
  forest: [53, 112, 77],
  hills: [174, 153, 100],
  highlands: [118, 145, 131],
  mountain: [157, 162, 145],
};

function hash(x: number, y: number): number {
  let value = Math.imul(x + 1, 374761393) + Math.imul(y + 1, 668265263);
  value = Math.imul(value ^ (value >>> 13), 1274126177);
  return (value ^ (value >>> 16)) >>> 0;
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
      const terrain = world[y][x].terrain;
      const color = COLORS[terrain];
      const variation = (hash(x, y) % 17) - 8;
      const offset = (y * width + x) * 4;
      image.data[offset] = color[0] + variation;
      image.data[offset + 1] = color[1] + variation;
      image.data[offset + 2] = color[2] + variation;
      image.data[offset + 3] = 255;
    }
  }

  canvas.width = width * PIXELS_PER_TILE;
  canvas.height = height * PIXELS_PER_TILE;
  context.imageSmoothingEnabled = false;
  context.putImageData(image, 0, 0);
  context.drawImage(canvas, 0, 0, width, height, 0, 0, canvas.width, canvas.height);
}
