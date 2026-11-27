import { VIEW } from './config.js';

export function floorPosition(clientX, clientY, bounds) {
  if (!bounds.width || !bounds.height) return null;
  const x = (clientX - bounds.left) * VIEW.width / bounds.width;
  const y = (clientY - bounds.top) * VIEW.height / bounds.height;
  if (y < VIEW.floorTapTop || y > VIEW.floorTapBottom) return null;
  const index = VIEW.positions.findIndex(center => x >= center - VIEW.floorTapHalfWidth && x < center + VIEW.floorTapHalfWidth);
  return index === -1 ? null : index;
}

export function bindInput({ canvas, controls, getPosition, selectPosition, isEnabled, onRestart = () => {}, onSound = () => {}, onPause = () => {}, onNextPeriod = () => {}, onGesture = () => {} }) {
  const abort = new AbortController();
  const listen = (target, event, handler, options = {}) => target.addEventListener(event, handler, { ...options, signal: abort.signal });

  listen(window, 'keydown', event => {
    if (!isEnabled() || event.altKey || event.ctrlKey || event.metaKey) return;
    onGesture();
    if (event.key.toLowerCase() === 'p' || event.key === 'Escape') { if (!event.repeat) onPause(); event.preventDefault(); return; }
    if (event.key.toLowerCase() === 'n') { if (!event.repeat) onNextPeriod(); return; }
    if (event.key.toLowerCase() === 'm') { if (!event.repeat) onSound(); event.preventDefault(); return; }
    if (event.key === 'Enter' || event.key === ' ') {
      if (event.target?.tagName === 'BUTTON') return;
      event.preventDefault();
      if (!event.repeat) onRestart();
      return;
    }
    let target = null;
    if (/^[1-4]$/.test(event.key)) target = Number(event.key) - 1;
    else if (event.key === 'ArrowLeft') target = Math.max(0, getPosition() - 1);
    else if (event.key === 'ArrowRight') target = Math.min(VIEW.positions.length - 1, getPosition() + 1);
    if (target !== null) {
      event.preventDefault();
      selectPosition(target);
    }
  });
  listen(window, 'pointerdown', () => { if (isEnabled()) onGesture(); }, { passive: true });

  const chooseButton = event => {
    const button = event.target.closest('button[data-position]');
    if (!button || !isEnabled()) return;
    if (event.type === 'pointerdown' && event.button !== 0) return;
    event.preventDefault();
    selectPosition(Number(button.dataset.position));
  };
  // No held-key or held-pointer state: the latest finger wins, lifting it has no effect.
  listen(controls, 'pointerdown', chooseButton);
  listen(controls, 'click', chooseButton); // Keyboard/screen-reader activation.

  listen(canvas, 'pointerdown', event => {
    if (!isEnabled() || event.button !== 0) return;
    event.preventDefault();
    const target = floorPosition(event.clientX, event.clientY, canvas.getBoundingClientRect());
    if (target !== null) selectPosition(target);
    canvas.focus({ preventScroll: true });
  });

  listen(document, 'contextmenu', event => event.preventDefault());
  listen(document, 'dblclick', event => event.preventDefault());
  // Safari gesture events supplement touch-action for pinch and long taps.
  listen(document, 'gesturestart', event => event.preventDefault(), { passive: false });
  listen(document, 'gesturechange', event => event.preventDefault(), { passive: false });
  return () => abort.abort();
}
