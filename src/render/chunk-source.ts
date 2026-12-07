import { CHUNK_SIZE, indexMonuments, monumentsAroundChunk, type MonumentPlan, type MonumentSpec, type Point, type WorldPlan } from "../world";
import type { ChunkPlanResponse, ChunkRequest, ChunkResponse } from "./chunk-worker";

/** Chunk geometry built off the main thread and attached by the stage as it arrives. */
export interface ChunkSource {
  /** Prepare the visible opening chunks before revealing the game on touch devices. */
  warmOpening(centre: Point, aspect: number): Promise<void>;
  request(cx: number, cz: number, reduced: boolean): void;
  take(limit: number): ChunkResponse[];
  outstanding(): number;
  available(): boolean;
}

export const LOAD_RADIUS = 2;

/** Projection of one chunk against the normal isometric view, including a margin for raised scenery. */
export function inOpeningView(cx: number, cz: number, centre: Point, aspect: number, viewSize = 16): boolean {
  const dx = (cx + 0.5) * CHUNK_SIZE - centre.x;
  const dz = (cz + 0.5) * CHUNK_SIZE - centre.z;
  const halfWidth = viewSize * aspect / 2 + CHUNK_SIZE * Math.SQRT1_2;
  const halfHeight = viewSize / 2 + CHUNK_SIZE / Math.sqrt(6) + 2;
  return Math.abs(dx - dz) * Math.SQRT1_2 <= halfWidth && Math.abs(dx + dz) / Math.sqrt(6) <= halfHeight;
}

/** Plans inscriptions once on a worker, then reuses the worker's terrain to stream the world. */
export async function prepareChunkSource(seed: string, specs: readonly MonumentSpec[]): Promise<{
  plan: WorldPlan; monuments: MonumentPlan; source: ChunkSource;
} | null> {
  if (typeof Worker === "undefined" || new URLSearchParams(window.location.search).has("noworker")) return null;
  function makeWorker(): Worker {
    return new Worker(new URL("./chunk-worker.ts", import.meta.url), { type: "module" });
  }
  let first: Worker;
  try {
    first = makeWorker();
  } catch {
    return null;
  }
  const prepared = await new Promise<ChunkPlanResponse | null>((resolve) => {
    const finish = (result: ChunkPlanResponse | null): void => {
      clearTimeout(timeout);
      resolve(result);
    };
    const timeout = setTimeout(() => finish(null), 15_000);
    first.onmessage = (event: MessageEvent<ChunkPlanResponse>) => finish(event.data);
    first.onerror = first.onmessageerror = () => finish(null);
    const request: ChunkRequest = { type: "plan", seed, specs };
    try {
      first.postMessage(request);
    } catch {
      finish(null);
    }
  });
  if (!prepared) {
    first.terminate();
    return null;
  }

  const { plan } = prepared;
  const monuments = indexMonuments(prepared.monuments);
  const workers = [first];
  const done: ChunkResponse[] = [];
  let outstanding = 0;
  let next = 0;
  let available = true;
  let openingReady: (() => void) | undefined;
  const stop = (): void => {
    available = false;
    done.length = 0;
    for (const worker of workers) worker.terminate();
    openingReady?.();
  };
  try {
    const helper = makeWorker();
    workers.push(helper);
    const init: ChunkRequest = { type: "init", seed, plan };
    helper.postMessage(init);
  } catch {
    if (workers.length > 1) workers.pop()!.terminate();
  }
  for (const worker of workers) {
    worker.onmessage = (event: MessageEvent<ChunkResponse>) => {
      done.push(event.data);
      if (done.length === outstanding) openingReady?.();
    };
    worker.onerror = worker.onmessageerror = stop;
  }
  const source: ChunkSource = {
    warmOpening(centre, aspect) {
      return new Promise<void>((resolve) => {
        const timeout = setTimeout(stop, 10_000);
        openingReady = () => {
          clearTimeout(timeout);
          openingReady = undefined;
          resolve();
        };
        const cx = Math.floor(centre.x / CHUNK_SIZE);
        const cz = Math.floor(centre.z / CHUNK_SIZE);
        for (let z = cz - LOAD_RADIUS; z <= cz + LOAD_RADIUS && available; z++) {
          for (let x = cx - LOAD_RADIUS; x <= cx + LOAD_RADIUS && available; x++) {
            if (inOpeningView(x, z, centre, aspect)) source.request(x, z, false);
          }
        }
        if (outstanding === 0) openingReady?.();
      });
    },
    request(cx, cz, reduced) {
      outstanding++;
      const message: ChunkRequest = { type: "build", cx, cz, reduced, monuments: monumentsAroundChunk(monuments, cx, cz) };
      try {
        workers[next++ % workers.length]!.postMessage(message);
      } catch {
        stop();
      }
    },
    take(limit) {
      const taken = done.splice(0, limit);
      outstanding -= taken.length;
      return taken;
    },
    outstanding: () => outstanding,
    available: () => available,
  };
  return { plan, monuments, source };
}
