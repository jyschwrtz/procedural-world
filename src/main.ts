import { renderWorld } from "./render.js";
import { generateWorld, WORLD_SIZE } from "./world.js";

function getElement<T extends Element>(selector: string): T {
  const element = document.querySelector<T>(selector);
  if (!element) {
    throw new Error(`The island generator is missing ${selector}.`);
  }
  return element;
}

const canvas = getElement<HTMLCanvasElement>("#world-canvas");
const seedInput = getElement<HTMLInputElement>("#seed-input");
const generateButton = getElement<HTMLButtonElement>("#generate-button");
const randomizeButton = getElement<HTMLButtonElement>("#randomize-button");
const seedDisplay = getElement<HTMLElement>("#seed-display");
const timeDisplay = getElement<HTMLElement>("#time-display");
const worldName = getElement<HTMLElement>("#world-name");
const mapStatus = getElement<HTMLElement>("#map-status");
const mapScaleLabel = getElement<HTMLElement>("#map-scale-label");

const islandNames = [
  "The Faraway Isles",
  "Isle of the Quiet Tide",
  "The Greenward Reach",
  "Mosslight Island",
  "The Driftwood Keys",
  "Isle of Morning",
  "The Fernwild Coast",
  "The Stillwater Isle",
];

function generate(): void {
  const seed = seedInput.value.trim();
  if (!seed) {
    seedInput.focus();
    seedInput.setCustomValidity("Enter a seed to generate your world.");
    seedInput.reportValidity();
    return;
  }

  seedInput.setCustomValidity("");
  const world = generateWorld(seed);
  renderWorld(canvas, world);
  seedDisplay.textContent = seed.toUpperCase();
  worldName.textContent = islandNames[
    Array.from(seed).reduce((total, character) => total + character.charCodeAt(0), 0) % islandNames.length
  ];
  timeDisplay.textContent = new Intl.DateTimeFormat(undefined, {
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date()).toUpperCase();
  canvas.setAttribute("aria-label", `Procedurally generated island map for seed ${seed}`);
  mapStatus.textContent = `${WORLD_SIZE} × ${WORLD_SIZE} TILES`;
  mapScaleLabel.textContent = `${WORLD_SIZE / 4} TILES`;
}

generateButton.addEventListener("click", generate);
randomizeButton.addEventListener("click", () => {
  seedInput.value = String(Math.floor(Math.random() * 1_000_000)).padStart(6, "0");
  generate();
});
seedInput.addEventListener("keydown", (event) => {
  if (event.key === "Enter") generate();
});
seedInput.addEventListener("input", () => seedInput.setCustomValidity(""));

generate();
