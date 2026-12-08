import assert from "node:assert/strict";
import test from "node:test";
import { generateWorld } from "../dist/world.js";

test("generates a reproducible 100 by 100 island with every terrain type", () => {
  const world = generateWorld("724193");
  assert.equal(world.length, 100);
  assert(world.every((row) => row.length === 100));
  assert(world[0].every((tile) => tile === "ocean"));
  assert(world.at(-1).every((tile) => tile === "ocean"));
  assert(world.every((row) => row[0] === "ocean" && row.at(-1) === "ocean"));
  assert.deepEqual(world, generateWorld("724193"));

  const terrain = new Set(world.flat());
  for (const kind of ["ocean", "beach", "grassland", "forest", "mountain"]) {
    assert(terrain.has(kind), `missing terrain type: ${kind}`);
  }
});

test("different seeds produce different worlds", () => {
  assert.notDeepEqual(generateWorld("724193"), generateWorld("724194"));
});

test("some seeds produce smaller, separate offshore islands", () => {
  const hasOffshoreLand = ["isles-1", "isles-2", "isles-3", "isles-4"].some((seed) => {
    const world = generateWorld(seed);
    const width = world[0].length;
    const visited = new Set();
    const landmassSizes = [];

    for (let y = 0; y < world.length; y += 1) {
      for (let x = 0; x < width; x += 1) {
        const start = y * width + x;
        if (world[y][x] === "ocean" || visited.has(start)) continue;

        let size = 0;
        const pending = [start];
        visited.add(start);
        while (pending.length > 0) {
          const current = pending.pop();
          const currentX = current % width;
          const currentY = Math.floor(current / width);
          size += 1;
          for (const [nextX, nextY] of [
            [currentX - 1, currentY],
            [currentX + 1, currentY],
            [currentX, currentY - 1],
            [currentX, currentY + 1],
          ]) {
            if (
              nextX < 0 ||
              nextX >= width ||
              nextY < 0 ||
              nextY >= world.length ||
              world[nextY][nextX] === "ocean"
            ) {
              continue;
            }

            const next = nextY * width + nextX;
            if (!visited.has(next)) {
              visited.add(next);
              pending.push(next);
            }
          }
        }
        landmassSizes.push(size);
      }
    }

    return landmassSizes.some((size) => size > 1000) &&
      landmassSizes.some((size) => size < 300);
  });

  assert(hasOffshoreLand, "expected at least one seed to generate a smaller offshore island");
});
