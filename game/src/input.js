// Keyboard + mouse. Keys are tracked as a set; one-shot presses are queued
// for the main loop to drain (start, pause, item, restart, mute).

export function createInput(canvas, viewW, viewH) {
  const input = {
    keys: new Set(),
    pressed: [],
    mouse: { x: 0, y: 0, down: false, clicked: false },
    attach() {
      window.addEventListener("keydown", (e) => {
        const code = e.code;
        if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space"].includes(code)) e.preventDefault();
        if (!e.repeat) input.pressed.push(code);
        input.keys.add(code);
      });
      window.addEventListener("keyup", (e) => input.keys.delete(e.code));
      window.addEventListener("blur", () => input.keys.clear());
      const toView = (e) => {
        const r = canvas.getBoundingClientRect();
        input.mouse.x = ((e.clientX - r.left) / r.width) * viewW;
        input.mouse.y = ((e.clientY - r.top) / r.height) * viewH;
      };
      canvas.addEventListener("mousemove", toView);
      canvas.addEventListener("mousedown", (e) => {
        toView(e);
        input.mouse.down = true;
        input.mouse.clicked = true;
      });
      window.addEventListener("mouseup", () => { input.mouse.down = false; });
    },
    has(...codes) {
      return codes.some((c) => input.keys.has(c));
    },
    // Player driving control from the current key set.
    driveControl() {
      const left = input.has("ArrowLeft", "KeyA");
      const right = input.has("ArrowRight", "KeyD");
      return {
        throttle: input.has("ArrowUp", "KeyW") ? 1 : 0,
        brake: input.has("ArrowDown", "KeyS") ? 1 : 0,
        steer: (right ? 1 : 0) - (left ? 1 : 0),
        drift: input.has("ShiftLeft", "ShiftRight", "Space"),
      };
    },
    drainPressed() {
      const out = input.pressed;
      input.pressed = [];
      return out;
    },
  };
  return input;
}
