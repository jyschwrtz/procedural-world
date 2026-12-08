import assert from "node:assert/strict";
import test from "node:test";
import { generateWorld, WORLD_SIZE } from "../dist/world.js";

test(`generates a reproducible ${WORLD_SIZE} by ${WORLD_SIZE} world with every landform`, () => {
  const world = generateWorld("724193");
  assert.equal(world.length, WORLD_SIZE);
  assert(world.every((row) => row.length === WORLD_SIZE));
  assert(world[0].every((tile) => tile.terrain === "ocean"));
  assert(world.at(-1).every((tile) => tile.terrain === "ocean"));
  assert(world.every((row) => row[0].terrain === "ocean" && row.at(-1).terrain === "ocean"));
  assert.deepEqual(world, generateWorld("724193"));

  const terrain = new Set(world.flat().map((tile) => tile.terrain));
  for (const kind of ["ocean", "beach", "grassland", "hills", "highlands", "mountain"]) {
    assert(terrain.has(kind), `missing terrain type: ${kind}`);
  }

  for (const tile of world.flat()) {
    assert(Number.isFinite(tile.elevation));
    assert(Number.isFinite(tile.temperature) && tile.temperature >= 0 && tile.temperature <= 1);
    assert(Number.isFinite(tile.moisture) && tile.moisture >= 0 && tile.moisture <= 1);
    assert(
      Number.isFinite(tile.vegetationDensity) &&
        tile.vegetationDensity >= 0 &&
        tile.vegetationDensity <= 1,
    );
    assert(
      Number.isFinite(tile.vegetationPattern) &&
        tile.vegetationPattern >= 0 &&
        tile.vegetationPattern <= 1,
    );
    if (tile.terrain === "ocean") {
      assert(tile.elevation < 0);
    } else {
      assert(tile.elevation >= 0 && tile.elevation <= 1);
    }
  }
});

test("climate produces the expected biome range across seeds", () => {
  const biomes = new Set(
    ["724193", "724194", "isles-1", "isles-2"]
      .flatMap((seed) => generateWorld(seed))
      .flat()
      .map((tile) => tile.biome),
  );

  for (const biome of [
    "ocean",
    "beach",
    "tundra",
    "taiga",
    "temperate-forest",
    "rainforest",
    "grassland",
    "savanna",
    "desert",
    "alpine",
  ]) {
    assert(biomes.has(biome), `missing biome: ${biome}`);
  }
});

test("different seeds produce different worlds", () => {
  assert.notDeepEqual(generateWorld("724193"), generateWorld("724194"));
});

test("rivers follow connected drainage routes and lakes occupy inland basins", () => {
  const world = generateWorld("724193");
  const width = world[0].length;
  const riverTiles = world.flat().filter((tile) => tile.waterFeature === "river");
  const lakeTiles = world.flat().filter((tile) => tile.waterFeature === "lake");

  assert(riverTiles.length > 0);
  assert(lakeTiles.length > 0);

  for (let y = 0; y < world.length; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const tile = world[y][x];
      if (tile.waterFeature === "lake") {
        assert.notEqual(tile.terrain, "ocean");
        assert.notEqual(tile.terrain, "beach");
      }
      if (tile.waterFeature !== "river") continue;

      assert(tile.flowTo !== null);
      assert(tile.riverWidth >= 1 && tile.riverWidth <= 3);
      const nextX = tile.flowTo % width;
      const nextY = Math.floor(tile.flowTo / width);
      assert(Math.abs(nextX - x) <= 1 && Math.abs(nextY - y) <= 1);

      const visited = new Set();
      let current = tile;
      while (current.waterFeature === "river") {
        const index = current.flowTo;
        assert(index !== null && !visited.has(index), "river drainage must not loop");
        visited.add(index);
        current = world[Math.floor(index / width)][index % width];
      }
      assert(
        current.terrain === "ocean" || current.waterFeature === "lake",
        "river channels should reach the ocean or a lake",
      );
    }
  }
});

test("neighboring climate values transition smoothly", () => {
  const world = generateWorld("724193");
  let temperatureDifference = 0;
  let moistureDifference = 0;
  let neighborPairs = 0;

  for (let y = 0; y < world.length; y += 1) {
    for (let x = 0; x < world[y].length; x += 1) {
      const tile = world[y][x];
      if (tile.terrain === "ocean" || tile.terrain === "beach") continue;

      for (const [nextX, nextY] of [[x + 1, y], [x, y + 1]]) {
        if (nextX >= world[y].length || nextY >= world.length) continue;
        const neighbor = world[nextY][nextX];
        if (neighbor.terrain === "ocean" || neighbor.terrain === "beach") continue;

        temperatureDifference += Math.abs(tile.temperature - neighbor.temperature);
        moistureDifference += Math.abs(tile.moisture - neighbor.moisture);
        neighborPairs += 1;
      }
    }
  }

  assert(temperatureDifference / neighborPairs < 0.05);
  assert(moistureDifference / neighborPairs < 0.06);
});

test("neighboring land elevations transition smoothly", () => {
  const world = generateWorld("724193");
  let totalDifference = 0;
  let neighborPairs = 0;

  for (let y = 0; y < world.length; y += 1) {
    for (let x = 0; x < world[y].length; x += 1) {
      const tile = world[y][x];
      if (tile.terrain === "ocean" || tile.terrain === "beach") continue;

      for (const [nextX, nextY] of [[x + 1, y], [x, y + 1]]) {
        if (nextX >= world[y].length || nextY >= world.length) continue;
        const neighbor = world[nextY][nextX];
        if (neighbor.terrain === "ocean" || neighbor.terrain === "beach") continue;

        totalDifference += Math.abs(tile.elevation - neighbor.elevation);
        neighborPairs += 1;
      }
    }
  }

  assert(totalDifference / neighborPairs < 0.1);
});

test("the coastline has frequent, irregular inlets", () => {
  const world = generateWorld("724193");
  let landTiles = 0;
  let shorelineTiles = 0;

  for (let y = 1; y < world.length - 1; y += 1) {
    for (let x = 1; x < world[y].length - 1; x += 1) {
      if (world[y][x].terrain === "ocean") continue;
      landTiles += 1;
      if (
        world[y - 1][x].terrain === "ocean" ||
        world[y + 1][x].terrain === "ocean" ||
        world[y][x - 1].terrain === "ocean" ||
        world[y][x + 1].terrain === "ocean"
      ) {
        shorelineTiles += 1;
      }
    }
  }

  assert(shorelineTiles / landTiles > 0.05);
});

test("island land area varies significantly by seed", () => {
  const landAreas = Array.from({ length: 12 }, (_, index) =>
    generateWorld(`size-${index}`).flat().filter((tile) => tile.terrain !== "ocean").length,
  );
  const sizeRatio = Math.max(...landAreas) / Math.min(...landAreas);

  assert(sizeRatio > 1.6);
});

test("some seeds produce smaller, separate offshore islands", () => {
  const hasOffshoreLand = ["isles-1", "isles-2", "isles-3", "isles-4"].some((seed) => {
    const world = generateWorld(seed);
    const width = world[0].length;
    const totalTiles = world.length * width;
    const visited = new Set();
    const landmassSizes = [];

    for (let y = 0; y < world.length; y += 1) {
      for (let x = 0; x < width; x += 1) {
        const start = y * width + x;
        if (world[y][x].terrain === "ocean" || visited.has(start)) continue;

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
              world[nextY][nextX].terrain === "ocean"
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

    return landmassSizes.some((size) => size > totalTiles * 0.1) &&
      landmassSizes.some((size) => size < totalTiles * 0.03);
  });

  assert(hasOffshoreLand, "expected at least one seed to generate a smaller offshore island");
});
