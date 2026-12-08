import { createNoise, createRandom } from "./random.js";

export const WORLD_SIZE = 100;

export type Terrain = "ocean" | "beach" | "grassland" | "forest" | "mountain";
export type World = Terrain[][];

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

export function generateWorld(seed: string): World {
  const shapeNoise = createNoise(`${seed}:shape`);
  const detailNoise = createNoise(`${seed}:detail`);
  const elevationNoise = createNoise(`${seed}:elevation`);
  const random = createRandom(`${seed}:landmarks`);
  const world: World = [];
  const centerX = 49.5 + (random() - 0.5) * 8;
  const centerY = 49.5 + (random() - 0.5) * 8;
  const radiusX = 36 + random() * 5;
  const radiusY = 34 + random() * 6;

  for (let y = 0; y < WORLD_SIZE; y += 1) {
    const row: Terrain[] = [];
    for (let x = 0; x < WORLD_SIZE; x += 1) {
      const dx = (x - centerX) / radiusX;
      const dy = (y - centerY) / radiusY;
      const distance = Math.sqrt(dx * dx + dy * dy);
      const broadShape = fractalNoise(shapeNoise, x, y);
      const fineShape = detailNoise(x / 5, y / 5);
      const coastline =
        distance - (0.82 + (broadShape - 0.5) * 0.42 + (fineShape - 0.5) * 0.13);

      if (coastline > 0.035) {
        row.push("ocean");
        continue;
      }

      if (coastline > -0.07) {
        row.push("beach");
        continue;
      }

      const elevation = 1 - distance + (fractalNoise(elevationNoise, x, y) - 0.5) * 0.35;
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
