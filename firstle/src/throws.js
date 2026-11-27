import { BALANCE, MATCH, RULES, TIMING, VIEW } from './config.js';

const EPSILON = 1e-8;

export function canScheduleLanding(reservations, candidate) {
  for (const landing of reservations) {
    if (landing.target === candidate.target && Math.abs(landing.landAt - candidate.landAt) < RULES.samePositionGap - EPSILON) return false;
    // A reward must be possible to catch without a drink landing on it.
    if (landing.target === candidate.target && (landing.kind === 'bonus') !== (candidate.kind === 'bonus') && Math.abs(landing.landAt - candidate.landAt) <= RULES.dangerWindow + EPSILON) return false;
  }
  // Check every sliding window of length 2×0.35, not just a window centred
  // on the new throw. A quartet can straddle an earlier landing.
  const timeline = [...reservations, candidate].filter(item => item.kind !== 'bonus').sort((a, b) => a.landAt - b.landAt);
  for (let first = 0; first < timeline.length; first++) {
    const occupied = new Set();
    for (let last = first; last < timeline.length && timeline[last].landAt - timeline[first].landAt <= RULES.dangerWindow * 2 + EPSILON; last++) {
      occupied.add(timeline[last].target);
      if (occupied.size === VIEW.positions.length) return false;
    }
  }
  return true;
}

export function fitsCapacity(intervals, candidate, maximum) {
  const events = [...intervals, candidate].flatMap(item => [{ time: item.start, delta: 1 }, { time: item.end, delta: -1 }]);
  events.sort((a, b) => a.time - b.time || a.delta - b.delta);
  let count = 0;
  for (const event of events) { count += event.delta; if (count > maximum) return false; }
  return true;
}

function hasCapacity(game, plannedAt, landAt, ignoreEvent = null) {
  const intervals = game.projectiles.map(p => ({ start: p.plannedAt, end: p.landAt }));
  for (const event of game.periodEvents ?? []) {
    if (!event.fired && event !== ignoreEvent) intervals.push({ start: event.at, end: event.at + BALANCE.bonuses[event.type].flight });
  }
  return fitsCapacity(intervals, { start: plannedAt, end: landAt }, game.level.maxInFlight);
}

function chooseTarget(game, landAt, kind) {
  return shuffled(VIEW.positions.map((_, index) => index), game.random)
    .find(target => canScheduleLanding(game.reservations, { target, landAt, kind }));
}

function reserve(game, projectile) {
  game.projectiles.push(projectile);
  game.reservations.push({ id: projectile.id, target: projectile.target, landAt: projectile.landAt, kind: projectile.kind });
  return projectile;
}

function shuffled(values, random) {
  const result = [...values];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

function chooseDrink(random) {
  const drinks = Object.entries(BALANCE.drinks);
  let ticket = random() * drinks.reduce((sum, [, drink]) => sum + drink.weight, 0);
  for (const [name, drink] of drinks) {
    ticket -= drink.weight;
    if (ticket < 0) return name;
  }
  return drinks.at(-1)[0];
}

export function scheduleThrow(game) {
  const now = game.elapsed;
  if (now < game.goalUntil) return null;
  // Count windups too, so already promised throws cannot exceed the flight cap.
  if (game.projectiles.length >= game.level.maxInFlight) return null;
  const available = game.bartenders.map((state, index) => ({ ...state, index })).filter(state => state.busyUntil <= now);
  if (!available.length) return null;
  const bartender = available[Math.floor(game.random() * available.length)].index;
  const bonus = game.random() < BALANCE.bonuses.brezel.chance ? 'brezel' : null;
  const drink = bonus ? null : chooseDrink(game.random);
  const kind = bonus ? 'bonus' : 'drink';
  const releaseAt = now + TIMING.windup;
  if ((game.periodEvents ?? []).some(event => event.type === 'ball' && releaseAt >= event.at && releaseAt < event.at + MATCH.goalPause)) return null;
  const flight = bonus ? BALANCE.bonuses[bonus].flight : BALANCE.drinks[drink].flight / game.level.speed;
  const landAt = releaseAt + flight;
  if (landAt > game.level.duration || !hasCapacity(game, now, landAt)) return null;
  const target = chooseTarget(game, landAt, kind);
  if (target === undefined) return null;
  const origin = VIEW.bartenders[bartender];
  const projectile = {
    id: game.nextProjectileId++, bartender, drink, bonus, kind, target, plannedAt: now,
    releaseAt, landAt, flight, originX: origin.throwX, originY: origin.throwY,
    arc: bonus ? BALANCE.bonuses[bonus].arc : BALANCE.drinks[drink].arc,
  };
  reserve(game, projectile);
  game.events.push({ type: 'windup' });
  game.bartenders[bartender] = { windupAt: now, releaseAt, busyUntil: releaseAt + TIMING.throwPose };
  return projectile;
}

export function spawnBonus(game, type, event) {
  const config = BALANCE.bonuses[type];
  const releaseAt = event.at;
  const landAt = releaseAt + config.flight;
  if (landAt > game.level.duration || !hasCapacity(game, releaseAt, landAt, event)) return null;
  const target = chooseTarget(game, landAt, 'bonus');
  if (target === undefined) return null;
  return reserve(game, {
    id: game.nextProjectileId++, kind: 'bonus', bonus: type, drink: null, bartender: null,
    target, plannedAt: releaseAt, releaseAt, landAt, flight: config.flight, arc: config.arc,
    originX: type === 'ball' ? VIEW.television.x : VIEW.positions[target],
    originY: type === 'ball' ? VIEW.television.y : 22,
  });
}

export function projectilePosition(projectile, now, reducedMotion = false) {
  const progress = Math.max(0, Math.min(1, (now - projectile.releaseAt) / projectile.flight));
  const endX = VIEW.positions[projectile.target];
  const wobble = reducedMotion ? 0 : projectile.bonus === 'schal' ? Math.sin(progress * Math.PI * 6) * 4 : projectile.drink === 'sprite' ? Math.sin(progress * Math.PI * 8) * 1.5 : 0;
  return {
    x: projectile.originX + (endX - projectile.originX) * progress + wobble,
    y: projectile.originY + (VIEW.landingY - projectile.originY) * progress - 4 * projectile.arc * progress * (1 - progress),
    progress,
  };
}

export function bartenderPose(state, now, watchingTv = false) {
  if (watchingTv) return 'tv';
  if (now >= state.windupAt && now < state.releaseAt) return 'windup';
  if (now >= state.releaseAt && now < state.busyUntil) return 'throw';
  return 'idle';
}
