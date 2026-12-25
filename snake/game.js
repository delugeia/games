"use strict";

const canvas = document.querySelector("canvas");
const ctx = canvas.getContext("2d");
const overlay = document.querySelector("#prompt");
const action = overlay.querySelector("button");
const scoreLabel = document.querySelector("#score");
const bestLabel = document.querySelector("#best");
const size = 25;
const bestKey = "snake.best";
const directions = {
  right: { x: 1, y: 0 }, down: { x: 0, y: 1 },
  left: { x: -1, y: 0 }, up: { x: 0, y: -1 }
};
const keys = new Map([
  ["arrowright", directions.right], ["d", directions.right],
  ["arrowdown", directions.down], ["s", directions.down],
  ["arrowleft", directions.left], ["a", directions.left],
  ["arrowup", directions.up], ["w", directions.up]
]);

let snake, mouse, direction, turns, state, timer;
let best = 0;
try {
  best = Number(localStorage.getItem(bestKey)) || 0;
} catch {
  // Keep a session score when the browser disables storage.
}

function resetBoard(rows = size) {
  snake = [{ x: 13, y: 12 }, { x: 12, y: 12 }, { x: 11, y: 12 }];
  direction = directions.right;
  turns = [];
  mouse = placeMouse(rows);
  draw();
}

function placeMouse(rows = size) {
  // Choosing from empty cells stays fast even with only one square left.
  const occupied = new Set(snake.map(cell => cell.y * size + cell.x));
  const empty = [];
  for (let i = 0; i < size * rows; i++) {
    if (!occupied.has(i)) empty.push(i);
  }
  if (!empty.length) return null;
  const index = empty[Math.floor(Math.random() * empty.length)];
  return { x: index % size, y: Math.floor(index / size) };
}

function showPrompt(nextState, title, key, verb) {
  clearTimeout(timer);
  state = nextState;
  overlay.querySelector("h2").textContent = title;
  const keycap = document.createElement("kbd");
  keycap.textContent = key;
  action.replaceChildren("Press ", keycap, " to " + verb);
  overlay.hidden = false;
}

function play() {
  if (state === "playing") return;
  if (state === "lost" || state === "won") resetBoard();
  state = "playing";
  overlay.hidden = true;
  scheduleMove();
}

function pause() {
  if (state === "playing") showPrompt("paused", "Paused", "Space", "resume");
}

action.addEventListener("click", play);
document.addEventListener("visibilitychange", () => {
  if (document.hidden) pause();
});
window.addEventListener("blur", pause);

document.addEventListener("keydown", event => {
  if (event.ctrlKey || event.altKey || event.metaKey) return;
  const key = event.key.toLowerCase();
  if (key === "enter" && event.target.closest("a")) return;
  if (!keys.has(key) && key !== "enter" && key !== " ") return;
  event.preventDefault();
  if (event.repeat) return;

  if (key === "enter") {
    if (["ready", "lost", "won"].includes(state)) play();
  } else if (key === " ") {
    if (state === "paused") play();
    else pause();
  } else if (state === "playing" && turns.length < 2) {
    // Compare against the last planned turn. Only perpendicular turns are legal.
    const last = turns.at(-1) || direction;
    const next = keys.get(key);
    if (next.x !== last.x && next.y !== last.y) turns.push(next);
  }
});

function scheduleMove() {
  const eaten = snake.length - 3;
  const delay = Math.max(65, 150 - Math.floor(eaten / 5) * 10);
  timer = setTimeout(move, delay);
}

function move() {
  direction = turns.shift() || direction;
  const head = { x: snake[0].x + direction.x, y: snake[0].y + direction.y };
  const eating = mouse.x === head.x && mouse.y === head.y;
  const outside = head.x < 0 || head.x >= size || head.y < 0 || head.y >= size;
  // On normal moves the tail vacates its square as the head enters.
  const body = eating ? snake : snake.slice(0, -1);
  if (outside || body.some(cell => cell.x === head.x && cell.y === head.y)) {
    showPrompt("lost", "Game over", "Enter", "restart");
    return;
  }
  snake.unshift(head);
  if (eating) {
    mouse = placeMouse();
  } else {
    snake.pop();
  }
  draw();
  if (!mouse) showPrompt("won", "You win!", "Enter", "restart");
  else scheduleMove();
}

// Draw in grid units so each cell is one unit wide at any display size.
ctx.scale(canvas.width / size, canvas.height / size);

function oval(x, y, rx, ry, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
}

function drawMouse() {
  ctx.save();
  ctx.translate(mouse.x + 0.5, mouse.y + 0.5);
  ctx.strokeStyle = "#ff9ba5";
  ctx.lineWidth = 0.085;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(0.2, 0.1);
  ctx.bezierCurveTo(0.74, 0.01, 0.21, -0.39, 0.52, -0.47);
  ctx.stroke();
  oval(0, 0.12, 0.45, 0.34, "#091611");
  oval(0, 0.04, 0.44, 0.33, "#ccd1da");
  oval(-0.08, -0.21, 0.21, 0.22, "#e8ebf2");
  oval(-0.08, -0.21, 0.135, 0.14, "#ff95a2");
  oval(-0.27, 0.04, 0.065, 0.07, "#141a20");
  oval(-0.43, 0.17, 0.085, 0.075, "#ff879b");
  ctx.restore();
}

function drawSnake() {
  for (let i = snake.length - 1; i >= 0; i--) {
    const cell = snake[i];
    ctx.fillStyle = i === 0 ? "#bdff55" : i % 2 ? "#85eb44" : "#66d43e";
    ctx.beginPath();
    ctx.roundRect(cell.x + 0.02, cell.y + 0.02, 0.96, 0.96, 0.29);
    ctx.fill();
  }
  ctx.save();
  ctx.translate(snake[0].x + 0.5, snake[0].y + 0.5);
  ctx.rotate(Math.atan2(direction.y, direction.x));
  for (const y of [-0.21, 0.21]) {
    oval(0.16, y, 0.145, 0.145, "#fff");
    oval(0.21, y, 0.09, 0.105, "#152115");
  }
  ctx.restore();
}

function draw() {
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      ctx.fillStyle = (x + y) % 2 ? "#19372d" : "#1d3d32";
      ctx.fillRect(x, y, 1, 1);
    }
  }
  if (mouse) drawMouse();
  drawSnake();
  const score = (snake.length - 3) * 10;
  if (score > best) {
    best = score;
    try {
      localStorage.setItem(bestKey, String(best));
    } catch {
      // The score remains available until the page closes.
    }
  }
  scoreLabel.textContent = String(score).padStart(4, "0");
  bestLabel.textContent = String(best).padStart(4, "0");
}

// Keep the first mouse clear of the start prompt.
resetBoard(11);
showPrompt("ready", "", "Enter", "start");

