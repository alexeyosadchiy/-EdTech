import { BALANCE, DEBUG, MATCH, RULES, TIMING, VIEW } from './config.js';
import { fitsCapacity, scheduleThrow, spawnBonus } from './throws.js';

export function planPeriodEvents(game) {
  const duration = game.level.duration;
  const guard = Math.min(MATCH.goalGuard, duration * 0.2);
  const start = guard + 0.01;
  const end = duration - guard - 0.01;
  const count = game.level.label === 'overtime' ? MATCH.overtimeGoals
    : MATCH.goalsMin + Math.floor(game.random() * (MATCH.goalsMax - MATCH.goalsMin + 1));
  const times = [];
  if (count === 1) times.push(start + game.random() * (end - start));
  else {
    const gap = Math.min(MATCH.goalMinGap, (end - start) / 3);
    const first = start + game.random() * (end - start - gap) / 2;
    times.push(first, first + gap + game.random() * (end - first - gap));
  }
  const events = times.map(at => ({ at, type: 'ball', team: game.random() < 0.5 ? 0 : 1, announced: false, fired: false }));
  const scarf = BALANCE.bonuses.schal;
  if (scarf.maxPerPeriod > 0 && game.random() < scarf.chance) {
    const earliest = Math.min(TIMING.firstThrow, duration * 0.1);
    const latest = duration - scarf.flight - 1;
    const intervals = events.map(event => ({ start: event.at, end: event.at + BALANCE.bonuses.ball.flight }));
    const candidates = Array.from({ length: 24 }, () => earliest + game.random() * (latest - earliest));
    candidates.push(earliest, latest);
    const at = candidates.find(time => time >= earliest && time <= latest && fitsCapacity(intervals, { start: time, end: time + scarf.flight }, game.level.maxInFlight));
    if (at !== undefined) events.push({ at, type: 'schal', fired: false });
  }
  return events.sort((a, b) => a.at - b.at);
}

function beginPeriod(game, index) {
  Object.assign(game, {
    position: VIEW.initialPosition, facing: 1, elapsed: 0, hopRemaining: 0, celebration: 0,
    phase: 'playing', levelIndex: index, level: game.levels[index],
    hits: 0, stains: [], invulnerableUntil: 0, hitUntil: 0, goalUntil: 0,
    projectiles: [], reservations: [], splashes: [], popups: [], events: [],
    bartenders: VIEW.bartenders.map(() => ({ windupAt: Infinity, releaseAt: Infinity, busyUntil: 0 })),
    nextThrowAt: TIMING.firstThrow,
  });
  game.periodEvents = planPeriodEvents(game);
  game.events.push({ type: 'whistle' });
}

export function createGame({ random = Math.random, level, levels = level ? [level] : BALANCE.levels, best = 0, startAtTitle = false, debug = false } = {}) {
  const game = { random, levels: debug ? levels.map(item => ({ ...item, duration: DEBUG.periodDuration })) : levels,
    debug, score: 0, best, bestAtStart: best, newBest: false, tvScore: [0, 0], nextProjectileId: 1 };
  beginPeriod(game, 0);
  if (startAtTitle) { game.phase = 'title'; game.events = []; }
  return game;
}

export function restartGame(game) {
  Object.assign(game, createGame({ random: game.random, levels: game.levels, best: game.best, debug: game.debug }));
}

export function advanceGame(game) {
  if (game.phase === 'title') { game.phase = 'playing'; game.events.push({ type: 'whistle' }); return true; }
  if (game.phase === 'paused') { game.phase = 'playing'; return true; }
  if (game.phase === 'intermission') { beginPeriod(game, game.levelIndex + 1); return true; }
  if (game.phase === 'gameover' || game.phase === 'win') { restartGame(game); return true; }
  return false;
}

export function togglePause(game) {
  if (game.phase !== 'playing' && game.phase !== 'paused') return false;
  game.phase = game.phase === 'playing' ? 'paused' : 'playing';
  return true;
}

export function drainEvents(game) { return game.events.splice(0); }

function finishPeriod(game) {
  game.elapsed = game.level.duration;
  game.projectiles = []; game.reservations = []; game.splashes = []; game.popups = []; game.goalUntil = 0;
  game.events.push({ type: 'whistle' });
  if (game.levelIndex === game.levels.length - 1) {
    game.phase = 'win';
    game.events.push({ type: 'win' });
  } else {
    game.phase = 'intermission'; game.hits = 0; game.stains = []; game.hitUntil = 0;
  }
}

export function skipPeriod(game) {
  if (!game.debug || !['playing', 'paused', 'intermission'].includes(game.phase)) return false;
  if (game.levelIndex < game.levels.length - 1) beginPeriod(game, game.levelIndex + 1);
  else finishPeriod(game);
  return true;
}

export function moveTo(game, position) {
  if (game.phase !== 'playing') return false;
  if (!Number.isInteger(position) || position < 0 || position >= VIEW.positions.length) return false;
  if (position === game.position) return false;
  game.facing = Math.sign(position - game.position);
  game.position = position;
  game.hopRemaining = TIMING.hopDuration;
  return true;
}

function addPoints(game, points) {
  game.score += points;
  game.best = Math.max(game.best, game.score);
  game.newBest = game.score > game.bestAtStart;
}

function handleEvents(game) {
  for (const event of game.periodEvents) {
    if (event.fired || event.at > game.elapsed) continue;
    if (event.type === 'ball' && !event.announced) {
      event.announced = true;
      game.tvScore[event.team]++;
      game.goalUntil = event.at + MATCH.goalPause;
      game.events.push({ type: 'goal' });
      const cancelled = new Set(game.projectiles.filter(p => p.bartender !== null && p.releaseAt >= event.at).map(p => p.id));
      game.projectiles = game.projectiles.filter(p => !cancelled.has(p.id));
      game.reservations = game.reservations.filter(p => !cancelled.has(p.id));
      game.nextThrowAt = Math.max(game.nextThrowAt, game.goalUntil);
    }
    if (spawnBonus(game, event.type, event)) event.fired = true;
    else event.at = game.elapsed + TIMING.retryThrow;
  }
}

export function updateGame(game, dt) {
  if (!Number.isFinite(dt) || dt <= 0) return;
  if (game.phase === 'win') {
    game.celebration = (game.celebration + dt) % (TIMING.winFrame * 2);
    return;
  }
  if (game.phase !== 'playing') return;
  game.elapsed = Math.min(game.level.duration, game.elapsed + dt);
  game.hopRemaining = Math.max(0, game.hopRemaining - dt);
  handleEvents(game);
  for (const projectile of game.projectiles) {
    if (projectile.bartender != null && !projectile.released && projectile.releaseAt <= game.elapsed) {
      projectile.released = true;
      game.events.push({ type: 'throw' });
    }
  }
  const landed = game.projectiles.filter(p => p.landAt <= game.elapsed).sort((a, b) => a.landAt - b.landAt || a.id - b.id);
  game.projectiles = game.projectiles.filter(p => p.landAt > game.elapsed);
  for (const projectile of landed) {
    if (projectile.kind === 'bonus') {
      if (projectile.target === game.position) {
        addPoints(game, BALANCE.bonuses[projectile.bonus].points);
        game.popups.push({ target: projectile.target, bonus: projectile.bonus, bornAt: projectile.landAt });
        game.events.push({ type: 'bonus', bonus: projectile.bonus });
      }
      continue;
    }
    const color = BALANCE.drinks[projectile.drink].color;
    game.splashes.push({ target: projectile.target, color, bornAt: projectile.landAt });
    if (projectile.target !== game.position) {
      addPoints(game, BALANCE.dodgePoints);
      game.events.push({ type: 'smash' });
    }
    else if (projectile.landAt >= game.invulnerableUntil) {
      game.hits++;
      game.stains.push(color);
      game.hitUntil = projectile.landAt + TIMING.hitPose;
      game.invulnerableUntil = projectile.landAt + TIMING.invulnerability;
      game.events.push({ type: 'hit' });
      if (game.hits >= RULES.maxHits) { game.phase = 'gameover'; game.projectiles = []; game.events.push({ type: 'lose' }); return; }
    } else {
      game.events.push({ type: 'smash' });
    }
  }
  game.splashes = game.splashes.filter(splash => game.elapsed - splash.bornAt < TIMING.splash);
  game.popups = game.popups.filter(popup => game.elapsed - popup.bornAt < TIMING.popup);
  game.reservations = game.reservations.filter(landing => landing.landAt >= game.elapsed - RULES.dangerWindow * 2);
  if (game.elapsed >= game.level.duration) {
    finishPeriod(game);
    return;
  }
  if (game.elapsed >= game.nextThrowAt) {
    const projectile = scheduleThrow(game);
    const progress = Math.min(1, game.elapsed / game.level.duration);
    const interval = game.level.intervalStart + (game.level.intervalEnd - game.level.intervalStart) * progress;
    game.nextThrowAt = game.elapsed + (projectile ? interval : TIMING.retryThrow);
  }
}

export function matchMinute(game) {
  return Math.floor(game.level.minuteStart + (game.level.minuteEnd - game.level.minuteStart) * Math.min(1, game.elapsed / game.level.duration));
}

export function getPlayerPose(game, reducedMotion = false) {
  if (game.phase === 'win') return { frame: 'win', lift: !reducedMotion && game.celebration >= TIMING.winFrame ? 1 : 0 };
  if (game.elapsed < game.hitUntil) return { frame: 'hit', lift: 0 };
  if (reducedMotion) return { frame: 'idle0', lift: 0 };
  if (game.hopRemaining > 0) {
    const progress = 1 - game.hopRemaining / TIMING.hopDuration;
    return { frame: progress < 0.5 ? 'hop0' : 'hop1', lift: progress < 0.5 ? 3 : 1 };
  }
  return { frame: `idle${Math.floor(game.elapsed / TIMING.idleFrame) % 2}`, lift: 0 };
}

export function getLayout(width, height) {
  const controlsHeight = Math.min(VIEW.controlsMaxHeight, Math.max(VIEW.controlsMinHeight, Math.floor(height * 0.13)));
  const availableHeight = Math.max(0, height - controlsHeight - VIEW.controlsGap);
  return { width: Math.max(1, Math.floor(Math.min(width, availableHeight * VIEW.width / VIEW.height))), controlsHeight };
}
