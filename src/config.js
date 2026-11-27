// Rename the game here. The sign, browser title and story share this value.
export const GAME_TITLE = 'FIRSTLE';

export const VIEW = Object.freeze({
  width: 320,
  height: 180,
  positions: Object.freeze([88, 136, 184, 232]),
  playerBaseline: 145,
  landingY: 142,
  television: Object.freeze({ x: 157, y: 74 }),
  bartenders: Object.freeze([
    Object.freeze({ x: 34, y: 78, throwX: 61, throwY: 88, handX: 54, handY: 78 }),
    Object.freeze({ x: 262, y: 78, throwX: 259, throwY: 88, handX: 266, handY: 78 }),
  ]),
  floorTapTop: 112,
  floorTapBottom: 164,
  floorTapHalfWidth: 24,
  initialPosition: 1,
  controlsMinHeight: 48,
  controlsMaxHeight: 72,
  controlsGap: 4,
  portraitQuery: '(orientation: portrait) and (pointer: coarse), (orientation: portrait) and (max-width: 767px)',
});

export const TIMING = Object.freeze({
  step: 1 / 60,
  maxDelta: 0.1,
  idleFrame: 0.45,
  hopDuration: 0.18,
  flagFrame: 0.65,
  neonCycle: 9.7,
  windup: 0.35,
  throwPose: 0.22,
  firstThrow: 1.25,
  retryThrow: 0.1,
  invulnerability: 1,
  hitPose: 0.28,
  splash: 0.5,
  popup: 1.1,
  goalFlash: 0.3,
  winFrame: 0.35,
});

export const RULES = Object.freeze({ maxHits: 3, dangerWindow: 0.35, samePositionGap: 0.3 });
export const MATCH = Object.freeze({ goalGuard: 5, goalPause: 2.5, goalMinGap: 8, goalsMin: 1, goalsMax: 2, overtimeGoals: 1 });
export const STORAGE = Object.freeze({ best: 'firstle.best', sound: 'firstle.sound' });
export const DEBUG = Object.freeze({ periodDuration: 10 });
export const SOUND = Object.freeze({ volume: 0.25, maxVoices: 16 });

// Balance from sections 5–6. All flight times and rewards are editable here.
export const BALANCE = Object.freeze({
  levels: Object.freeze([
    Object.freeze({ label: 'half1', duration: 60, minuteStart: 0, minuteEnd: 45, intervalStart: 1.6, intervalEnd: 1.1, speed: 1, maxInFlight: 2 }),
    Object.freeze({ label: 'half2', duration: 60, minuteStart: 45, minuteEnd: 90, intervalStart: 1.2, intervalEnd: 0.8, speed: 1.2, maxInFlight: 2 }),
    Object.freeze({ label: 'overtime', duration: 45, minuteStart: 90, minuteEnd: 120, intervalStart: 0.9, intervalEnd: 0.6, speed: 1.4, maxInFlight: 3 }),
  ]),
  drinks: Object.freeze({
    cola: Object.freeze({ flight: 0.9, arc: 20, weight: 1, color: '#9c674e' }),
    fanta: Object.freeze({ flight: 1.2, arc: 35, weight: 1, color: '#ffad4f' }),
    sprite: Object.freeze({ flight: 1.2, arc: 35, weight: 1, color: '#8ccd72' }),
    apfelschorle: Object.freeze({ flight: 1.7, arc: 90, weight: 1, color: '#eac76b' }),
  }),
  dodgePoints: 1,
  bonuses: Object.freeze({
    brezel: Object.freeze({ flight: 1.4, points: 5, chance: 0.1, arc: 38 }),
    ball: Object.freeze({ flight: 1.5, points: 10, arc: 26 }),
    schal: Object.freeze({ flight: 2.5, points: 20, chance: 0.6, maxPerPeriod: 1, arc: 0 }),
  }),
});
