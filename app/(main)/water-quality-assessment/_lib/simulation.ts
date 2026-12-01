import { createContext } from "react";
import type { WaterQualityValues } from "./api";

// What the simulation's web bridge accepts. See EMBEDDING.md in irriguide-sims.
export interface SimulationValues {
  water?: number;
  ph?: number;
  ec?: number;
  salinity?: number;
  crop?: "corn" | "rice" | "wheat";
  wind?: number;
  controls?: boolean;
}

export interface GodotEngine {
  startGame(override?: Record<string, unknown>): Promise<void>;
  requestQuit(): void;
}

declare global {
  interface Window {
    // Defined by the Godot export script, `/irriguide-sims.js`.
    Engine?: {
      new (config: Record<string, unknown>): GodotEngine;
      // Starts downloading the engine (`<basePath>.wasm`) without starting it.
      load(basePath: string): Promise<unknown>;
    };
    // Defined by the simulation once it starts, right before `irriguide:ready`.
    irriguide?: { set(values: SimulationValues): void };
  }
}

// The current readings, shared with the simulation panel that is passed into the assessment.
export const ReadingsContext = createContext<WaterQualityValues | null>(null);

// The web app has no crop or wind controls, so the simulation keeps corn and 40% wind.
// The simulation's own demo panel is hidden since the metric cards control it.
const fixedValues: SimulationValues = {
  crop: "corn",
  wind: 0.4,
  controls: false,
};

// The simulation's water goes from 0 (dry) to 1 (soaked), and its plants start to wilt below 0.85.
// Readings below the suitable water level (20 cm, same as irriguide-backend) wilt the plants,
// readings within it keep them upright, and 100 cm and above is fully soaked.
const WATER_LEVEL_SUITABLE_MIN = 20;
const WATER_LEVEL_SOAKED = 100;
const SIMULATION_WILT_THRESHOLD = 0.85;

function toSimulationWater(waterLevel: number) {
  if (waterLevel <= WATER_LEVEL_SUITABLE_MIN) {
    return (
      (Math.max(waterLevel, 0) / WATER_LEVEL_SUITABLE_MIN) *
      SIMULATION_WILT_THRESHOLD
    );
  }

  const soaked = Math.min(
    (waterLevel - WATER_LEVEL_SUITABLE_MIN) /
      (WATER_LEVEL_SOAKED - WATER_LEVEL_SUITABLE_MIN),
    1,
  );
  return SIMULATION_WILT_THRESHOLD + soaked * (1 - SIMULATION_WILT_THRESHOLD);
}

export function toSimulationValues({
  ph,
  ec,
  salinity,
  water_level,
}: WaterQualityValues): SimulationValues {
  return {
    ...fixedValues,
    ph,
    ec,
    salinity,
    water: toSimulationWater(water_level),
  };
}
