export {
  DISCOVER_RADIUS,
  WAKE_DISCOVER_RADIUS,
  WAKE_REVEAL_DISTANCE,
  REVEAL_DISTANCE,
  canEnter,
  capabilitiesOf,
  landmarksRestored,
  collectMonument,
  uncollectMonument,
  deserialize,
  discoverNear,
  isCollected,
  isExplored,
  isLandmarkMarked,
  isLandmarkRevealed,
  isRestored,
  newGame,
  recordBoatLaunch,
  recordShipLaunch,
  recordClimbUse,
  recordAshSandalsUse,
  recordGetaUse,
  recordLanternUse,
  recordPhoto,
  recordFujiTrainRide,
  recordSnowshoeUse,
  recordPilgrimsWakeUse,
  resetGame,
  resetShrines,
  restoreShrine,
  revealLandmarks,
  unrestoreShrine,
  serialize,
  vitality,
} from "./state";
export type { GameState, SaveData, SaveV1, SaveV2, SaveV3, SaveV4, SaveV5 } from "./state";
export {
  PLAYER_RADIUS,
  PLAYER_SPEED,
  blockerAt,
  clearOfObstacles,
  movePlayer,
  requirementOf,
  safePosition,
  shrineInReach,
  startPosition,
} from "./player";
export type { MoveResult } from "./player";
export { nextShrine } from "./guidance";
export type { Guidance } from "./guidance";
export {
  AWAKENING,
  AWAKENING_LANDMARK,
  AWAKENING_TOTAL,
  CAPTION_LEAD,
  CAPTION_FADE,
  SWELL_CREST,
  SWELL_CRESTS,
  SWELL_LAG,
  advanceRestorationWake,
  awakeningFrame,
  awakeningTotal,
  captionTarget,
  skipTarget,
  timingOf,
  type AwakeningKind,
} from "./awakening";
export type { AwakeningFrame } from "./awakening";
export { createRestorationWake, FRONT_WIDTH, SETTLE_FROM, WAVE_EXTENT, frontGlow, frontRadius, lifeAt } from "./vitality-field";
export type { RestorationWake } from "./vitality-field";
export { MONUMENT_REACH, isLegible, monumentInReach } from "./monuments";

export { BOAT_PUSH_OFF_SECONDS, boatLaunchFrame, onWater, planBoatLaunch, planShipLaunch, SHIP_PUSH_OFF_SECONDS, SHIP_LAUNCH_SECONDS, shipLaunchFrame, type BoatLaunch, type ShipLaunch, type VoyageFrame } from "./boat";
export { otherStation, parkedTrainObstacle, railwayPowered, stationInReach, trainFrame, TRAIN_BOARD_SECONDS, TRAIN_CAR_LENGTH, TRAIN_CAR_OFFSET, TRAIN_CAR_WIDTH, TRAIN_RUN_SECONDS, TRAIN_TOTAL_SECONDS, type StationIndex, type TrainFrame } from "./train";
