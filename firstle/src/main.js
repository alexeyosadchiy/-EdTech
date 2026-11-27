import { TIMING, VIEW } from './config.js';
import { advanceGame, createGame, drainEvents, getLayout, moveTo, skipPeriod, togglePause, updateGame } from './game.js';
import { readBest, saveBest } from './storage.js';
import { createAudio } from './audio.js';
import { bindInput } from './input.js';
import { createRenderer, drawRotateScreen } from './render.js';
import { drawText, textWidth } from './sprites.js';
import { TEXT } from './strings.de.js';
import { initAnalytics } from './analytics.js';

const viewport = document.querySelector('#viewport');
const cabinet = document.querySelector('#cabinet');
const canvas = document.querySelector('#game');
const controls = document.querySelector('#controls');
const rotate = document.querySelector('#rotate');
const status = document.querySelector('#position-status');
const buttons = [...controls.querySelectorAll('button[data-position]')];
const again = document.querySelector('#again');
const soundButton = document.querySelector('#sound');
const pauseButton = document.querySelector('#pause');
const sound = createAudio();
const orientation = matchMedia(VIEW.portraitQuery);
const touch = matchMedia('(pointer: coarse)');
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const debug = new URLSearchParams(globalThis.location?.search ?? '').get('debug') === '1';
const game = createGame({ best: debug ? 0 : readBest(), startAtTitle: true, debug });
const render = createRenderer(canvas);
let previousTime = null;
let accumulated = 0;
let frameRequest = null;
let interfaceState = '';
let savedBest = game.best;
const analytics = initAnalytics({ debug, onChange: () => { paint(); resetClock(); } });

document.title = `${TEXT.title} — ${TEXT.subtitle}`;
canvas.setAttribute('aria-label', TEXT.screenLabel);
canvas.setAttribute('aria-describedby', 'instructions');
controls.setAttribute('aria-label', TEXT.controlsLabel);
rotate.setAttribute('aria-label', TEXT.rotate);
rotate.querySelector('.sr-only').textContent = TEXT.rotate;
document.querySelector('#instructions').textContent = `${TEXT.roundInstructions} ${TEXT.controlsDesktop}. ${TEXT.controlsTouch}. ${TEXT.pauseKeys}. ${TEXT.shortcutHint}. ${TEXT.credit}.`;
const againLabel = again.querySelector('canvas');
function updateSoundButton() {
  const label = sound.enabled ? TEXT.soundOn : TEXT.soundOff;
  soundButton.setAttribute('aria-label', label);
  soundButton.setAttribute('aria-pressed', String(sound.enabled));
  const image = soundButton.querySelector('canvas');
  image.width = textWidth(label);
  drawText(image.getContext('2d'), label, 0, 0, '#e0bfa2');
}
function toggleSound() { sound.toggle(); updateSoundButton(); }
soundButton.addEventListener('click', toggleSound);
updateSoundButton();
buttons.forEach((button, index) => {
  button.style.left = `${VIEW.positions[index] / VIEW.width * 100}%`;
  button.setAttribute('aria-label', TEXT.position(index + 1));
});
drawRotateScreen(rotate.querySelector('canvas'));

function paint() {
  analytics.sync(game.phase, isActive());
  sound.setSuspended(!isActive() || game.phase === 'paused');
  for (const event of drainEvents(game)) sound.play(event.type);
  syncInterface();
  render(game, { touch: touch.matches, reducedMotion: reducedMotion.matches });
}

function syncInterface() {
  const nextState = `${game.phase}:${game.score}:${game.hits}:${game.levelIndex}`;
  if (nextState === interfaceState) return;
  interfaceState = nextState;
  const hasAction = game.phase !== 'playing';
  const wasHidden = again.hidden;
  again.hidden = !hasAction;
  const actionLabel = game.phase === 'title' ? TEXT.play : ['intermission', 'paused'].includes(game.phase) ? TEXT.next : TEXT.again;
  again.setAttribute('aria-label', actionLabel);
  againLabel.width = textWidth(actionLabel);
  drawText(againLabel.getContext('2d'), actionLabel, 0, 0, '#302630');
  cabinet.style.setProperty('--action-top', game.phase === 'title' ? '80%' : '73%');
  canvas.dataset.phase = game.phase;
  canvas.dataset.score = String(game.score);
  canvas.dataset.hits = String(game.hits);
  canvas.dataset.level = String(game.levelIndex + 1);
  canvas.dataset.debug = String(game.debug);
  pauseButton.disabled = !['playing', 'paused'].includes(game.phase);
  pauseButton.setAttribute('aria-pressed', String(game.phase === 'paused'));
  const pauseLabel = game.phase === 'paused' ? TEXT.next : TEXT.pause;
  pauseButton.setAttribute('aria-label', pauseLabel);
  const pauseCanvas = pauseButton.querySelector('canvas');
  pauseCanvas.width = textWidth(pauseLabel);
  drawText(pauseCanvas.getContext('2d'), pauseLabel, 0, 0, '#e0bfa2');
  buttons.forEach(button => { button.disabled = hasAction; });
  if (game.best !== savedBest) { if (!game.debug) saveBest(game.best); savedBest = game.best; }
  if (hasAction) {
    const heading = game.phase === 'win' ? TEXT.win : game.phase === 'intermission' ? TEXT.halftime : game.phase === 'paused' ? TEXT.pause : game.phase === 'title' ? TEXT.story : TEXT.gameOver;
    status.textContent = `${heading} ${TEXT.resultStatus(game.score, game.hits)}`;
    if (wasHidden && isActive()) again.focus({ preventScroll: true });
  }
}

function restart() {
  if (game.phase === 'playing' || !isActive()) return;
  if (['title', 'win', 'gameover'].includes(game.phase)) analytics.start();
  sound.unlock();
  if (!advanceGame(game)) return;
  syncPosition();
  paint();
  canvas.focus({ preventScroll: true });
  resetClock();
}
again.addEventListener('click', restart);

function pause() {
  if (!isActive() || !togglePause(game)) return;
  paint();
  resetClock();
  if (game.phase === 'playing') { sound.unlock(); canvas.focus({ preventScroll: true }); }
}
pauseButton.addEventListener('click', pause);

function nextPeriod() {
  if (!isActive() || !skipPeriod(game)) return;
  syncPosition();
  paint();
  resetClock();
}

function syncPosition() {
  canvas.dataset.position = String(game.position + 1);
  status.textContent = TEXT.positionStatus(game.position + 1);
  buttons.forEach((button, index) => {
    const selected = index === game.position;
    button.setAttribute('aria-pressed', String(selected));
    const label = button.querySelector('canvas');
    const ctx = label.getContext('2d');
    ctx.clearRect(0, 0, label.width, label.height);
    drawText(ctx, TEXT.positionNumbers[index], 0, 0, selected ? '#302630' : '#e0bfa2');
  });
}

function isActive() { return !document.hidden && !orientation.matches && !analytics.blocked; }

function tick(timestamp) {
  frameRequest = null;
  if (!isActive()) return;
  const delta = previousTime === null ? 0 : Math.max(0, Math.min(TIMING.maxDelta, (timestamp - previousTime) / 1000));
  previousTime = timestamp;
  accumulated += delta;
  while (accumulated >= TIMING.step) {
    updateGame(game, TIMING.step);
    accumulated -= TIMING.step;
  }
  paint();
  frameRequest = requestAnimationFrame(tick);
}

function resetClock() {
  analytics.sync(game.phase, isActive());
  sound.setSuspended(!isActive() || game.phase === 'paused');
  previousTime = null;
  accumulated = 0;
  if (frameRequest !== null) cancelAnimationFrame(frameRequest);
  frameRequest = isActive() ? requestAnimationFrame(tick) : null;
}

function resize() {
  const style = getComputedStyle(viewport);
  const width = viewport.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
  const height = viewport.clientHeight - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom);
  const layout = getLayout(width, height);
  cabinet.style.width = `${layout.width}px`;
  cabinet.style.setProperty('--controls-height', `${layout.controlsHeight}px`);
  document.body.classList.toggle('portrait-lock', orientation.matches);
  rotate.hidden = !orientation.matches;
  paint();
  resetClock();
}

bindInput({
  canvas,
  controls,
  getPosition: () => game.position,
  selectPosition: position => {
    if (moveTo(game, position)) {
      syncPosition();
      paint();
    }
  },
  isEnabled: isActive,
  onRestart: restart,
  onSound: toggleSound,
  onPause: pause,
  onNextPeriod: nextPeriod,
  onGesture: () => sound.unlock(),
});

window.addEventListener('resize', resize);
window.visualViewport?.addEventListener('resize', resize);
orientation.addEventListener('change', resize);
touch.addEventListener('change', paint);
reducedMotion.addEventListener('change', paint);
document.addEventListener('visibilitychange', () => { resetClock(); analytics.flush(true); });
window.addEventListener('pagehide', () => {
  analytics.sync(game.phase, false);
  analytics.flush(true);
  sound.setSuspended(true);
  if (frameRequest !== null) cancelAnimationFrame(frameRequest);
  frameRequest = null;
});
window.addEventListener('pageshow', resetClock);
syncPosition();
resize();
