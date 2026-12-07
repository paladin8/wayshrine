/**
 * Builds chunk geometry off the main thread. A chunk is a pure function of the world seed and its
 * coordinates (see docs/ARCHITECTURE.md). The main thread supplies the nearby monument placements,
 * so workers can build the same chunk without repeating the full inscription plan.
 */
import { createTerrain, createWorld, planMonuments, type Monument, type MonumentSpec, type Terrain, type WorldPlan } from "../world";
import { buildChunkData, type ChunkData } from "./chunk-mesh";
import { transferablesOf } from "./vitality-mesh";

export type ChunkRequest =
  | { readonly type: "init"; readonly seed: string; readonly plan: WorldPlan }
  | { readonly type: "plan"; readonly seed: string; readonly specs: readonly MonumentSpec[] }
  | { readonly type: "build"; readonly cx: number; readonly cz: number; readonly reduced: boolean; readonly monuments: readonly Monument[] };

export interface ChunkResponse {
  readonly cx: number;
  readonly cz: number;
  readonly data: ChunkData;
}

export interface ChunkPlanResponse {
  readonly plan: WorldPlan;
  readonly monuments: readonly Monument[];
}

interface WorkerScope {
  onmessage: ((event: MessageEvent<ChunkRequest>) => void) | null;
  postMessage(message: ChunkResponse | ChunkPlanResponse, transfer?: Transferable[]): void;
}

const scope = self as unknown as WorkerScope;
let terrain: Terrain | null = null;

scope.onmessage = (event) => {
  const request = event.data;
  if (request.type !== "build") {
    const world = createWorld(request.seed, "graded", request.type === "init" ? request.plan : undefined);
    terrain = createTerrain(world);
    if (request.type === "plan") scope.postMessage({ plan: world.plan, monuments: planMonuments(terrain, request.specs).all });
    return;
  }
  if (!terrain) return;
  const data = buildChunkData(terrain, request.cx, request.cz, request.monuments, request.reduced);
  const transfer = [data.terrain.ground, data.props, data.details].flatMap((part) => (part ? transferablesOf(part) : []));
  for (const strip of data.terrain.strips) transfer.push(strip.vertices.buffer as ArrayBuffer, strip.flow.buffer as ArrayBuffer);
  scope.postMessage({ cx: request.cx, cz: request.cz, data }, transfer);
};
