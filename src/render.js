import { BALANCE, MATCH, RULES, TIMING, VIEW } from './config.js';
import { getPlayerPose, matchMinute } from './game.js';
import { BARTENDERS, BONUS_SPRITES, BOTTLE, CAN_ROTATIONS, DRINK_SPRITES, EDWARD, FLAG, PALETTE, drawSprite, drawText, textWidth } from './sprites.js';
import { bartenderPose, projectilePosition } from './throws.js';
import { TEXT } from './strings.de.js';

function rect(ctx, x, y, w, h, color) {
  ctx.fillStyle = color;
  ctx.fillRect(Math.round(x), Math.round(y), w, h);
}

// Integer-only lines keep the whole scene on the 320×180 pixel grid.
function line(ctx, x0, y0, x1, y1, color) {
  const dx = Math.abs(x1 - x0);
  const dy = -Math.abs(y1 - y0);
  const sx = x0 < x1 ? 1 : -1;
  const sy = y0 < y1 ? 1 : -1;
  let error = dx + dy;
  for (;;) {
    rect(ctx, x0, y0, 1, 1, color);
    if (x0 === x1 && y0 === y1) break;
    const twice = 2 * error;
    if (twice >= dy) { error += dy; x0 += sx; }
    if (twice <= dx) { error += dx; y0 += sy; }
  }
}

function outline(ctx, x, y, w, h, color) {
  rect(ctx, x, y, w, 1, color);
  rect(ctx, x, y + h - 1, w, 1, color);
  rect(ctx, x, y, 1, h, color);
  rect(ctx, x + w - 1, y, 1, h, color);
}

function lamp(ctx, x) {
  rect(ctx, x - 7, 39, 17, 26, '#3a2a32');
  rect(ctx, x - 4, 43, 11, 18, '#5a3937');
  rect(ctx, x, 20, 2, 20, '#1c1a24');
  rect(ctx, x - 3, 39, 8, 2, '#a56a49');
  rect(ctx, x - 5, 41, 12, 3, '#c48b5a');
  rect(ctx, x - 7, 44, 16, 3, '#ffd18a');
  rect(ctx, x - 4, 47, 10, 2, '#fff0cb');
  rect(ctx, x, 49, 2, 2, '#c48b5a');
}

function shelf(ctx, x, y, alternate) {
  rect(ctx, x - 2, y - 13, 58, 15, '#211e28');
  for (let i = 0; i < 6; i++) {
    const shades = [
      { ...PALETTE, G: '#5c8971', g: '#355b51', T: '#a2bb86' },
      { ...PALETTE, G: '#b47e4f', g: '#80533b', T: '#e4b267' },
      { ...PALETTE, G: '#85657d', g: '#594451', T: '#b6919c' },
    ];
    drawSprite(ctx, BOTTLE, x + i * 9, y - 10 - (i % 2), shades[(i + alternate) % shades.length]);
  }
  rect(ctx, x - 3, y, 60, 2, '#b68564');
  rect(ctx, x - 3, y + 2, 60, 3, '#69463f');
  rect(ctx, x + 3, y + 5, 3, 4, '#352a31');
  rect(ctx, x + 48, y + 5, 3, 4, '#352a31');
}

function counter(ctx, x) {
  rect(ctx, x + 2, 112, 70, 37, '#201d26');
  rect(ctx, x + 4, 114, 66, 29, '#67433d');
  rect(ctx, x + 5, 115, 64, 3, '#805043');
  for (let panel = 0; panel < 3; panel++) {
    const px = x + 8 + panel * 20;
    rect(ctx, px, 120, 17, 20, '#372a30');
    rect(ctx, px + 1, 121, 15, 18, '#965e49');
    rect(ctx, px + 3, 123, 11, 14, '#69433d');
    rect(ctx, px + 5, 124, 1, 11, '#7c4d40');
  }
  rect(ctx, x, 107, 74, 2, '#f0c081');
  rect(ctx, x, 109, 74, 3, '#b67e54');
  rect(ctx, x + 1, 112, 72, 2, '#4d3433');
  rect(ctx, x + 5, 144, 64, 2, '#c49362');
  rect(ctx, x + 5, 146, 64, 1, '#735343');
  rect(ctx, x + 10, 146, 2, 5, '#826047');
  rect(ctx, x + 62, 146, 2, 5, '#826047');
  // Glasses stand in front of the bartenders.
  outline(ctx, x + 15, 100, 5, 7, '#a69e8e');
  rect(ctx, x + 16, 103, 3, 3, '#be9059');
  outline(ctx, x + 53, 101, 5, 6, '#a69e8e');
  rect(ctx, x + 54, 104, 3, 2, '#be9059');
}

function television(ctx) {
  rect(ctx, 126, 54, 70, 47, '#211d28');
  rect(ctx, 124, 51, 70, 46, '#8a7a78');
  rect(ctx, 125, 52, 68, 44, '#443e49');
  rect(ctx, 127, 54, 60, 38, '#151e28');
  rect(ctx, 129, 56, 56, 34, '#477b67');
  rect(ctx, 129, 56, 56, 10, '#243f40');
  outline(ctx, 132, 68, 50, 19, '#85aa86');
  rect(ctx, 157, 68, 1, 19, '#85aa86');
  outline(ctx, 153, 74, 9, 7, '#85aa86');
  outline(ctx, 132, 73, 6, 9, '#85aa86');
  outline(ctx, 176, 73, 6, 9, '#85aa86');
  rect(ctx, 189, 57, 2, 2, '#e5b16f');
  for (let y = 65; y < 85; y += 3) rect(ctx, 189, y, 2, 1, '#8a7a78');
  rect(ctx, 150, 97, 19, 2, '#211d28');
}

export function goalHighlight(game, reducedMotion = false) {
  return !reducedMotion && game.elapsed < game.goalUntil &&
    Math.floor((game.elapsed - (game.goalUntil - MATCH.goalPause)) / TIMING.goalFlash) % 2 === 0;
}

function drawMatch(ctx, game, reducedMotion) {
  rect(ctx, 129, 56, 56, 10, '#243f40');
  drawText(ctx, game.tvScore.join(':'), 131, 58, '#d3e5b2');
  drawText(ctx, `${matchMinute(game)}'`, 183, 58, '#fff0cb', 1, 'right');
  const motion = reducedMotion ? 0 : Math.round(Math.sin(game.elapsed * 1.8) * 4);
  for (const [x, y, color] of [[141, 72, '#e89880'], [148, 80, '#e89880'], [165, 72, '#9dd9df'], [173, 81, '#9dd9df']]) {
    rect(ctx, x + motion, y, 2, 3, color);
  }
  rect(ctx, 157 + motion * 2, 79, 2, 2, '#fff0cb');
  if (game.elapsed < game.goalUntil) {
    rect(ctx, 130, 68, 54, 20, goalHighlight(game, reducedMotion) ? '#587a50' : '#243f40');
    drawText(ctx, TEXT.goal, 157, 71, '#ffd18a', 2, 'center');
  }
}

function drawBackground(ctx) {
  rect(ctx, 0, 0, VIEW.width, VIEW.height, '#302630');
  for (let y = 22; y < 100; y += 10) {
    rect(ctx, 0, y, 320, 1, '#3a2c34');
    for (let x = (y % 20 === 2 ? 0 : -16); x < 320; x += 32) {
      rect(ctx, x, y + 1, 1, 9, '#3a2c34');
      rect(ctx, x + 3, y + 2, 26, 1, '#332832');
    }
  }
  rect(ctx, 0, 0, 320, 5, '#191923');
  rect(ctx, 0, 5, 320, 2, '#97684f');
  rect(ctx, 0, 7, 320, 11, '#4c3537');
  rect(ctx, 0, 18, 320, 2, '#231f2a');
  rect(ctx, 0, 98, 320, 25, '#4e3537');
  for (let x = 0; x < 320; x += 16) {
    rect(ctx, x, 101, 1, 21, '#2e2630');
    rect(ctx, x + 2, 102, 1, 18, '#67433d');
  }
  rect(ctx, 0, 98, 320, 2, '#916048');
  rect(ctx, 0, 122, 320, 3, '#211e28');
  rect(ctx, 0, 125, 320, 55, '#4b373d');
  const floorRows = [129, 140, 155, 176];
  for (const y of floorRows) {
    rect(ctx, 0, y, 320, 1, '#322b34');
    rect(ctx, 0, y + 1, 320, 1, '#604348');
  }
  for (let x = -192; x <= 512; x += 64) {
    const topX = Math.round(160 + (x - 160) * 0.3);
    line(ctx, topX, 125, x, 179, '#372b34');
  }
  rect(ctx, 0, 165, 320, 15, '#241f2a');
  rect(ctx, 0, 165, 320, 1, '#76504a');
  lamp(ctx, 31);
  lamp(ctx, 287);
  shelf(ctx, 12, 76, 0);
  shelf(ctx, 12, 95, 1);
  shelf(ctx, 254, 76, 1);
  shelf(ctx, 254, 95, 2);
  // Small wall clock, deliberately unbranded.
  rect(ctx, 96, 61, 17, 17, '#1d1c26');
  rect(ctx, 98, 59, 13, 21, '#1d1c26');
  rect(ctx, 98, 62, 13, 15, '#b68a68');
  rect(ctx, 100, 61, 9, 17, '#d8b68c');
  rect(ctx, 104, 64, 1, 7, '#3b3034');
  rect(ctx, 104, 70, 4, 1, '#3b3034');
  television(ctx);
}

function neon(ctx, elapsed, reducedMotion) {
  const phase = elapsed % TIMING.neonCycle;
  const dim = !reducedMotion && (phase > 9.25 && phase < 9.32 || phase > 9.43 && phase < 9.51);
  const scale = textWidth(TEXT.title, 2) <= 170 ? 2 : 1;
  const width = Math.max(92, Math.min(208, textWidth(TEXT.title, scale) + 16));
  const x = Math.round((VIEW.width - width) / 2);
  rect(ctx, x - 5, 22, width + 10, 25, '#433039');
  rect(ctx, x - 2, 23, width + 4, 23, '#6e4049');
  rect(ctx, x, 24, width, 21, '#211f2b');
  outline(ctx, x + 2, 26, width - 4, 17, dim ? '#73434b' : '#cf6974');
  const y = scale === 2 ? 27 : 31;
  drawText(ctx, TEXT.title, 160, y + 1, '#8b4f50', scale, 'center');
  drawText(ctx, TEXT.title, 160, y, dim ? '#af7562' : '#ffd18a', scale, 'center');
  rect(ctx, x - 12, 32, 5, 2, '#b85b68');
  rect(ctx, x + width + 7, 32, 5, 2, '#b85b68');
}

function floorMarks(ctx, selected) {
  VIEW.positions.forEach((x, index) => {
    const active = index === selected;
    const color = active ? '#f1c184' : '#8b6a65';
    rect(ctx, x - 11, 147, 22, 3, active ? '#a87553' : '#3c3037');
    rect(ctx, x - 8, 150, 16, 1, active ? '#d7a775' : '#6d4e4e');
    rect(ctx, x - 13, 144, 3, 5, color);
    rect(ctx, x + 10, 144, 3, 5, color);
    drawText(ctx, TEXT.positionNumbers[index], x, 154, color, 1, 'center');
  });
}

const drinkPalettes = {
  cola: { ...PALETTE, a: '#583b35', A: BALANCE.drinks.cola.color, W: '#c7b29b' },
  fanta: { ...PALETTE, A: BALANCE.drinks.fanta.color, a: '#b66e3f', W: '#ffe4bc' },
  sprite: { ...PALETTE, G: '#5d9a5e', g: '#30594e', T: BALANCE.drinks.sprite.color, W: '#e7e4bf' },
  apfelschorle: { ...PALETTE, A: '#cf9d45', a: '#a9793d', W: BALANCE.drinks.apfelschorle.color },
};

function drawDrink(ctx, drink, x, y, progress = 0, reducedMotion = false) {
  const map = drink === 'fanta' && !reducedMotion ? CAN_ROTATIONS[Math.floor(progress * 8) % 4] : DRINK_SPRITES[drink];
  drawSprite(ctx, map, x - map[0].length / 2, y - map.length / 2, drinkPalettes[drink]);
}

const bonusLabels = { brezel: TEXT.bonusBrezel, ball: TEXT.bonusBall, schal: TEXT.bonusSchal };

function drawBonus(ctx, bonus, x, y) {
  const map = BONUS_SPRITES[bonus];
  drawSprite(ctx, map, x - map[0].length / 2, y - map.length / 2);
}

function drawProjectile(ctx, projectile, x, y, progress = 0, reducedMotion = false) {
  if (projectile.kind === 'bonus') drawBonus(ctx, projectile.bonus, x, y);
  else drawDrink(ctx, projectile.drink, x, y, progress, reducedMotion);
}

function drawBartenders(ctx, game) {
  VIEW.bartenders.forEach((origin, index) => {
    const pose = bartenderPose(game.bartenders[index], game.elapsed, game.elapsed < game.goalUntil);
    const palette = { ...PALETTE, W: '#f1e8d6', V: index === 0 ? '#315d4e' : '#76518c', L: index === 0 ? '#76a27e' : '#b78fc7' };
    drawSprite(ctx, BARTENDERS[index][pose], origin.x, origin.y, palette, index === 1);
    const held = game.projectiles.find(projectile => projectile.bartender === index && projectile.releaseAt > game.elapsed);
    if (held) {
      drawProjectile(ctx, held, origin.handX, origin.handY - 5, 0, true);
      // A crisp cue remains visible even when reduced motion is enabled.
      drawText(ctx, TEXT.warning, index === 0 ? origin.x - 7 : origin.x + 26, origin.y + 4, '#ffd18a');
    }
  });
}

function drawShadows(ctx, game) {
  for (const projectile of game.projectiles) {
    const timeLeft = projectile.landAt - game.elapsed;
    const progress = Math.max(0, Math.min(1, (game.elapsed - projectile.plannedAt) / (projectile.landAt - projectile.plannedAt)));
    const x = VIEW.positions[projectile.target];
    const width = 8 + Math.floor(progress * 16);
    const bonus = projectile.kind === 'bonus';
    const color = bonus ? '#ffe49b' : timeLeft < 0.4 ? '#f6a06c' : '#c75e67';
    rect(ctx, x - Math.floor(width / 2), 146, width, 3, '#211e28');
    rect(ctx, x - Math.floor(width / 2) + 1, 145, width - 2, 1, color);
    rect(ctx, x - Math.floor(width / 2), 146, 1, 3, color);
    rect(ctx, x + Math.ceil(width / 2) - 1, 146, 1, 3, color);
    // Corner flags are legible when Edward is standing over the shadow.
    if (bonus) {
      for (const side of [-1, 1]) {
        rect(ctx, x + side * 15 - 2, 139, 5, 1, color);
        rect(ctx, x + side * 15, 137, 1, 5, color);
        rect(ctx, x + side * 11, 143, 1, 1, color);
      }
    } else {
      rect(ctx, x - 16, 140, 2, 5, color);
      rect(ctx, x + 14, 140, 2, 5, color);
    }
  }
}

function drawPopups(ctx, game, reducedMotion) {
  for (const popup of game.popups) {
    const rise = reducedMotion ? 0 : Math.round((game.elapsed - popup.bornAt) / TIMING.popup * 12);
    const x = VIEW.positions[popup.target];
    const y = 108 - rise;
    const label = bonusLabels[popup.bonus];
    rect(ctx, x - Math.ceil(textWidth(label) / 2) - 2, y - 2, textWidth(label) + 4, 11, '#211f2b');
    drawText(ctx, label, x, y, '#ffe49b', 1, 'center');
  }
}

function drawSplashes(ctx, game, reducedMotion) {
  for (const splash of game.splashes) {
    const age = Math.min(1, (game.elapsed - splash.bornAt) / TIMING.splash);
    const x = VIEW.positions[splash.target];
    rect(ctx, x - 9, 147, 18, 2, splash.color);
    rect(ctx, x - 6, 149, 13, 1, splash.color);
    if (reducedMotion || age >= 0.7) continue;
    const spread = Math.round(5 + age * 18);
    const y = 143 - Math.round(Math.sin(age * Math.PI) * 10);
    rect(ctx, x - spread, y, 2, 3, splash.color);
    rect(ctx, x + spread, y + 2, 2, 2, splash.color);
    rect(ctx, x - 3, y - 5, 2, 2, splash.color);
    rect(ctx, x + 5, y - 2, 1, 3, splash.color);
  }
}

function drawEdward(ctx, game, reducedMotion) {
  const x = VIEW.positions[game.position];
  rect(ctx, x - 7, VIEW.playerBaseline, 15, 2, '#262430');
  const pose = getPlayerPose(game, reducedMotion);
  const blinking = game.phase === 'playing' && game.elapsed < game.invulnerableUntil;
  if (blinking && !reducedMotion && Math.floor(game.elapsed * 12) % 2) ctx.globalAlpha = 0.35;
  const top = VIEW.playerBaseline - 32 - pose.lift;
  drawSprite(ctx, EDWARD[pose.frame], x - 8, top, PALETTE, game.facing < 0);
  const spots = [[-3, 17], [2, 21], [-2, 24]];
  game.stains.forEach((color, index) => {
    const [offset, row] = spots[index];
    const side = game.facing < 0 ? -offset - 2 : offset;
    rect(ctx, x + side, top + row, 3, 2, color);
    rect(ctx, x + side + 1, top + row + 2, 1, 2, color);
  });
  ctx.globalAlpha = 1;
}

function drawHud(ctx, game) {
  drawText(ctx, `${TEXT.score} ${game.score}`, 8, 8, '#ffe0b5');
  drawText(ctx, game.debug ? TEXT.debug : `${TEXT.best} ${game.best}`, 80, 8, '#bda4a1');
  drawText(ctx, TEXT[game.level.label], 149, 8, '#e4b267');
  drawText(ctx, TEXT.hits, 226, 8, '#d8b49a');
  for (let index = 0; index < RULES.maxHits; index++) {
    const x = 274 + index * 13;
    const color = game.stains[index] ?? '#aa8174';
    rect(ctx, x + 2, 8, 4, 1, color);
    rect(ctx, x + 2, 14, 4, 1, color);
    rect(ctx, x, 10, 1, 3, color);
    rect(ctx, x + 7, 10, 1, 3, color);
    rect(ctx, x + 1, 9, 1, 1, color);
    rect(ctx, x + 6, 9, 1, 1, color);
    rect(ctx, x + 1, 13, 1, 1, color);
    rect(ctx, x + 6, 13, 1, 1, color);
    if (index < game.hits) rect(ctx, x + 1, 10, 6, 3, color);
  }
}

function wrapText(text, width) {
  const lines = [''];
  for (const word of text.split(' ')) {
    const current = lines.at(-1);
    const next = current ? `${current} ${word}` : word;
    if (current && textWidth(next) > width) lines.push(word);
    else lines[lines.length - 1] = next;
  }
  return lines;
}

function drawScreen(ctx, game, touch, reducedMotion) {
  ctx.globalAlpha = 0.7;
  rect(ctx, 0, 20, 320, 145, '#131219');
  ctx.globalAlpha = 1;
  if (game.phase === 'title') {
    rect(ctx, 16, 22, 288, 143, '#211f2b');
    outline(ctx, 16, 22, 288, 143, '#c96c78');
    drawText(ctx, TEXT.title, 160, 30, '#ffd18a', 2, 'center');
    wrapText(TEXT.story, 264).forEach((line, index) => drawText(ctx, line, 28, 53 + index * 10, '#e0bfa2'));
    for (const [index, bonus] of ['brezel', 'ball', 'schal'].entries()) {
      const x = 32 + index * 92;
      drawBonus(ctx, bonus, x, 114);
      drawText(ctx, bonusLabels[bonus], x + 11, 111, '#ffe49b');
    }
    return;
  }
  rect(ctx, 62, 49, 196, 101, '#211f2b');
  outline(ctx, 62, 49, 196, 101, '#c96c78');
  outline(ctx, 65, 52, 190, 95, '#67433d');
  if (game.phase === 'paused') {
    drawText(ctx, TEXT.pause, 160, 64, '#ffd18a', 2, 'center');
    drawText(ctx, `${TEXT.score} ${game.score}`, 160, 88, '#fff0cb', 1, 'center');
    drawText(ctx, touch ? TEXT.touchPause : TEXT.pauseKeys, 160, 99, '#c4a18d', 1, 'center');
    return;
  }
  if (game.phase === 'win') {
    drawText(ctx, TEXT.winTitle, 160, 58, '#ffd18a', 2, 'center');
    drawText(ctx, TEXT.winDetail, 160, 78, '#fff0cb', 1, 'center');
    drawSprite(ctx, EDWARD.win, 88, 88 - getPlayerPose(game, reducedMotion).lift);
    drawText(ctx, `${TEXT.score} ${game.score}`, 178, 89, '#fff0cb', 1, 'center');
    drawText(ctx, game.newBest ? TEXT.newBest : `${TEXT.best} ${game.best}`, 178, 100, '#ffe49b', 1, 'center');
    return;
  }
  drawText(ctx, game.phase === 'intermission' ? TEXT.halftime : TEXT.gameOver, 160, 64, '#ffd18a', 2, 'center');
  drawText(ctx, `${TEXT.score} ${game.score}`, 160, 88, '#fff0cb', 1, 'center');
  const detail = game.phase === 'intermission' ? TEXT[game.levels[game.levelIndex + 1].label] : game.newBest ? TEXT.newBest : TEXT.threeHits;
  drawText(ctx, detail, 160, 99, game.newBest ? '#ffe49b' : '#c4a18d', 1, 'center');
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d', { alpha: false });
  ctx.imageSmoothingEnabled = false;
  const background = document.createElement('canvas');
  background.width = VIEW.width;
  background.height = VIEW.height;
  const backgroundContext = background.getContext('2d', { alpha: false });
  backgroundContext.imageSmoothingEnabled = false;
  drawBackground(backgroundContext);

  return function render(game, { touch = false, reducedMotion = false } = {}) {
    ctx.drawImage(background, 0, 0);
    drawMatch(ctx, game, reducedMotion);
    neon(ctx, game.elapsed, reducedMotion);
    rect(ctx, 208, 57, 2, 27, '#bca18a');
    rect(ctx, 207, 55, 4, 3, '#e4b267');
    const flagFrame = reducedMotion ? 0 : Math.floor(game.elapsed / TIMING.flagFrame) % 2;
    drawSprite(ctx, FLAG[flagFrame], 210, 58);
    drawBartenders(ctx, game);
    counter(ctx, 0);
    counter(ctx, 246);
    floorMarks(ctx, game.position);
    drawShadows(ctx, game);
    drawEdward(ctx, game, reducedMotion);
    for (const projectile of game.projectiles) {
      if (game.elapsed < projectile.releaseAt) continue;
      const position = projectilePosition(projectile, game.elapsed, reducedMotion);
      drawProjectile(ctx, projectile, position.x, position.y, position.progress, reducedMotion);
    }
    drawSplashes(ctx, game, reducedMotion);
    drawPopups(ctx, game, reducedMotion);
    if (game.debug && game.phase === 'playing') {
      for (const projectile of game.projectiles) {
        const x = VIEW.positions[projectile.target];
        const color = projectile.kind === 'bonus' ? '#ffe49b' : '#f6a06c';
        outline(ctx, x - 20, 127, 40, 26, color);
        const label = TEXT.debugLanding(projectile.target + 1, Math.max(0, projectile.landAt - game.elapsed).toFixed(1));
        rect(ctx, x - Math.ceil(textWidth(label) / 2) - 1, 119, textWidth(label) + 2, 9, '#211f2b');
        drawText(ctx, label, x, 120, color, 1, 'center');
      }
    }
    drawHud(ctx, game);
    const hint = game.debug ? TEXT.debugControls : touch ? TEXT.controlsTouch : `${TEXT.controlsDesktop}  ${TEXT.shortcutHint}`;
    drawText(ctx, hint, 160, 170, '#c4a18d', 1, 'center');
    if (game.phase !== 'playing') drawScreen(ctx, game, touch, reducedMotion);
  };
}

export function drawRotateScreen(canvas) {
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  rect(ctx, 0, 0, canvas.width, canvas.height, '#131219');
  outline(ctx, 70, 8, 40, 23, '#ffd18a');
  outline(ctx, 73, 10, 32, 19, '#756070');
  rect(ctx, 107, 18, 1, 3, '#ffd18a');
  line(ctx, 62, 28, 62, 15, '#c96c78');
  line(ctx, 62, 15, 67, 15, '#c96c78');
  line(ctx, 66, 13, 68, 15, '#c96c78');
  line(ctx, 68, 15, 66, 17, '#c96c78');
  drawText(ctx, TEXT.rotateLines[0], 90, 45, '#fff0cb', 1, 'center');
  drawText(ctx, TEXT.rotateLines[1], 90, 57, '#fff0cb', 1, 'center');
}
