import assert from "node:assert/strict";
import test from "node:test";
import { generateWorld } from "../dist/world.js";

test("generates a reproducible 100 by 100 island with every terrain type", () => {
  const world = generateWorld("724193");
  assert.equal(world.length, 100);
  assert(world.every((row) => row.length === 100));
  assert.deepEqual(world, generateWorld("724193"));

  const terrain = new Set(world.flat());
  for (const kind of ["ocean", "beach", "grassland", "forest", "mountain"]) {
    assert(terrain.has(kind), `missing terrain type: ${kind}`);
  }
});

test("different seeds produce different worlds", () => {
  assert.notDeepEqual(generateWorld("724193"), generateWorld("724194"));
});
