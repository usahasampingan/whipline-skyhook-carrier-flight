// input.js — keyboard + mouse flight controls, checklist hotkeys, menu nav.
// step/check surface: createInput(), pollFlightInput(), consumePress().
export const KEY_BINDINGS = [
  ['Arrows / WASD', 'Pitch and roll'], ['Shift / Ctrl', 'Throttle up / down'],
  ['Space', 'Latch skyhook / release whip'], ['X', 'Release cargo / drop tank'],
  ['B / V', 'Flaps down / up'], ['G', 'Landing gear'], ['T / R', 'Trim nose up / down'],
  ['1-5', 'Checklist items'], ['C', 'Checklist panel'], ['L', 'Wing-leveller'],
  ['P', 'Pause'], ['M', 'Mute'], ['Enter', 'Start sortie'], ['Esc', 'Back to menu'],
];

export function createInput(canvas) {
  const input = { keys: new Set(), pressed: new Set(), mouse: { x: 0, y: 0, down: false, clicked: null },
    dragSteer: { roll: 0, pitch: 0 } };
  addEventListener('keydown', (e) => {
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
    if (!e.repeat) input.pressed.add(e.code);
    input.keys.add(e.code);
  });
  addEventListener('keyup', (e) => input.keys.delete(e.code));
  canvas.addEventListener('pointermove', (e) => {
    const r = canvas.getBoundingClientRect();
    input.mouse.x = (e.clientX - r.left) / r.width * 1280;
    input.mouse.y = (e.clientY - r.top) / r.height * 800;
    if (input.mouse.down) {
      input.dragSteer.roll = Math.max(-1, Math.min(1, (input.mouse.x - 640) / 420));
      input.dragSteer.pitch = Math.max(-1, Math.min(1, (400 - input.mouse.y) / 360));
    }
  });
  canvas.addEventListener('pointerdown', (e) => {
    input.mouse.down = true;
    const r = canvas.getBoundingClientRect();
    input.mouse.clicked = { x: (e.clientX - r.left) / r.width * 1280,
      y: (e.clientY - r.top) / r.height * 800 };
  });
  addEventListener('pointerup', () => { input.mouse.down = false; input.dragSteer.roll = 0; input.dragSteer.pitch = 0; });
  return input;
}

export function consumePress(input, code) {
  if (!input.pressed.has(code)) return false;
  input.pressed.delete(code); return true;
}

export function pollFlightInput(input) {
  const k = input.keys;
  const roll = (k.has('ArrowRight') || k.has('KeyD') ? 1 : 0) - (k.has('ArrowLeft') || k.has('KeyA') ? 1 : 0)
    + input.dragSteer.roll;
  const pitch = (k.has('ArrowUp') || k.has('KeyW') ? 1 : 0) - (k.has('ArrowDown') || k.has('KeyS') ? 1 : 0)
    + input.dragSteer.pitch;
  return { roll: Math.max(-1, Math.min(1, roll)), pitch: Math.max(-1, Math.min(1, pitch)),
    throttleUp: k.has('ShiftLeft') || k.has('ShiftRight'),
    throttleDown: k.has('ControlLeft') || k.has('ControlRight'),
    trimUp: k.has('KeyT'), trimDown: k.has('KeyR') };
}
