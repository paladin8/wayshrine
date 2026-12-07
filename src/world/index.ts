export { BIOMES, BIOME_REQUIRES, CAPABILITIES, biomeRequiring, canTraverse, isWater } from "./terrain";
export type { Biome, Capability } from "./terrain";
export { REGION_REACH, REGION_SIZE, neighborsOf, parseRegionId, regionId } from "./coords";
export type { Point, RegionCoord } from "./coords";
export { createWorld } from "./world";
export type { Region, World, WorldPlan } from "./world";
export { LANDMARK_TOTAL, greedyProgress, reachableRegions } from "./progression";
export { reachableCoords } from "./reach";
export {
  CAPABILITY_THRESHOLDS,
  PILGRIMS_WAKE_STARS,
  HOME_RADIUS,
  LANDMARK_WINDOW,
  LANDMARK_BLEND,
  MAX_FOOTPRINT_HALF,
  LANDMARK_PLATEAU_RADIUS,
  LANDMARK_REACH_MARGIN,
  LANDMARK_SOLID_RADIUS,
  anchorOf,
  footprintHalf,
  monumentClearance,
  standPoint,
  LANDMARKS,
  LANDMARK_SPECS,
  capabilitiesForCount,
  landmarksBeforeAct,
  planLandmarks,
  ringRadius,
} from "./landmarks";
export type { Landmark, LandmarkSpec } from "./landmarks";
export { HOKORA_RADIUS, HOKORA_REACH, HOKORA_SETBACK, hokoraOf, waveOriginOf } from "./hokora";
export { groundHeight, groundOf, surfaceHeight } from "./landmark-ground";
export type { LandmarkGround } from "./landmark-ground";
export { CHUNK_SIZE, PLATEAU_RADIUS, createTerrain, landmarkWaterLevel, plateauBase, plateauDistance } from "./terrain-grid";
export type { Terrain, Tile } from "./terrain-grid";
export { FOLIAGE_DENSITY, PROP_KINDS, SHRINE_CLEARING_RADIUS, propsInChunk } from "./props";
export type { Prop, PropKind } from "./props";
export { MONUMENT_CLEARING, MONUMENT_EDGE_MARGIN, monumentsAroundChunk, indexMonuments, planMonuments } from "./monuments";
export type { HaikuSceneKind, Monument, MonumentPlan, MonumentSpec } from "./monuments";
export { SHRINE_PILLAR_OFFSET, createObstacles } from "./obstacles";
export type { Obstacle, Obstacles } from "./obstacles";
export { PLATFORM_END, PLATFORM_FAR, PLATFORM_NEAR, PLATFORM_TOP, RAIL_HALF_LENGTH, RAIL_HALF_WIDTH, fujiRailway, railCoordinates, railPoint, railwayClearance } from "./fuji-railway";
export type { FujiRailway, FujiStation } from "./fuji-railway";

export { ginzanStream, ginzanWarmth, isThawedGinzanWater } from "./ginzan-stream";
export { hirosakiGarden, hirosakiPathPoint } from "./hirosaki-garden";
