"use strict";

const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");

const WORLD = Object.freeze({
  width: canvas.width,
  height: canvas.height,
});

const GAME_STATE = Object.freeze({
  READY: "ready",
  RUNNING: "running",
  PAUSED: "paused",
  GAME_OVER: "gameOver",
});

const keys = new Set();
let state = {
  mode: GAME_STATE.READY,
  elapsed: 0,
  lastTime: 0,
  player: {
    x: WORLD.width / 2,
    y: WORLD.height / 2,
    width: 36,
    height: 36,
    speed: 240,
  },
};

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function setReady() {
  state.mode = GAME_STATE.READY;
  state.elapsed = 0;
  state.player.x = WORLD.width / 2;
  state.player.y = WORLD.height / 2;
}

function startGame() {
  if (state.mode === GAME_STATE.READY || state.mode === GAME_STATE.GAME_OVER) {
    setReady();
  }
  state.mode = GAME_STATE.RUNNING;
  state.lastTime = performance.now();
}

function togglePause() {
  if (state.mode === GAME_STATE.RUNNING) {
    state.mode = GAME_STATE.PAUSED;
  } else if (state.mode === GAME_STATE.PAUSED) {
    state.mode = GAME_STATE.RUNNING;
    state.lastTime = performance.now();
  }
}

function update(dt) {
  const player = state.player;
  let dx = 0;
  let dy = 0;

  if (keys.has("ArrowLeft") || keys.has("KeyA")) dx -= 1;
  if (keys.has("ArrowRight") || keys.has("KeyD")) dx += 1;
  if (keys.has("ArrowUp") || keys.has("KeyW")) dy -= 1;
  if (keys.has("ArrowDown") || keys.has("KeyS")) dy += 1;

  if (dx !== 0 || dy !== 0) {
    const length = Math.hypot(dx, dy);
    dx /= length;
    dy /= length;
    player.x += dx * player.speed * dt;
    player.y += dy * player.speed * dt;
  }

  player.x = clamp(player.x, player.width / 2, WORLD.width - player.width / 2);
  player.y = clamp(player.y, player.height / 2, WORLD.height - player.height / 2);
  state.elapsed += dt;
}

function drawBackground() {
  ctx.fillStyle = "#08263a";
  ctx.fillRect(0, 0, WORLD.width, WORLD.height);

  ctx.strokeStyle = "rgba(101, 197, 216, 0.12)";
  ctx.lineWidth = 1;
  for (let x = 40; x < WORLD.width; x += 40) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, WORLD.height);
    ctx.stroke();
  }
  for (let y = 40; y < WORLD.height; y += 40) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(WORLD.width, y);
    ctx.stroke();
  }
}

function drawPlayer() {
  const player = state.player;
  ctx.fillStyle = "#f2c94c";
  ctx.fillRect(
    player.x - player.width / 2,
    player.y - player.height / 2,
    player.width,
    player.height
  );

  ctx.fillStyle = "#08111f";
  ctx.fillRect(player.x - 5, player.y - 5, 10, 10);
}

function drawOverlay(title, subtitle) {
  ctx.fillStyle = "rgba(8, 17, 31, 0.78)";
  ctx.fillRect(0, 0, WORLD.width, WORLD.height);

  ctx.textAlign = "center";
  ctx.fillStyle = "#dff8ff";
  ctx.font = "700 48px Arial";
  ctx.fillText(title, WORLD.width / 2, WORLD.height / 2 - 18);
  ctx.fillStyle = "#65c5d8";
  ctx.font = "20px Arial";
  ctx.fillText(subtitle, WORLD.width / 2, WORLD.height / 2 + 28);
}

function render() {
  drawBackground();
  drawPlayer();

  ctx.fillStyle = "#dff8ff";
  ctx.font = "16px monospace";
  ctx.textAlign = "left";
  ctx.fillText(`TIME ${state.elapsed.toFixed(1)}s`, 16, 28);

  if (state.mode === GAME_STATE.READY) {
    drawOverlay("HARPOON PERISCOPE", "Press Enter or Space to start");
  } else if (state.mode === GAME_STATE.PAUSED) {
    drawOverlay("PAUSED", "Press P to resume");
  } else if (state.mode === GAME_STATE.GAME_OVER) {
    drawOverlay("GAME OVER", "Press Enter or Space to restart");
  }
}

function gameLoop(timestamp) {
  if (!state.lastTime) {
    state.lastTime = timestamp;
  }

  const dt = Math.min((timestamp - state.lastTime) / 1000, 0.05);
  state.lastTime = timestamp;

  if (state.mode === GAME_STATE.RUNNING) {
    update(dt);
  }

  render();
  requestAnimationFrame(gameLoop);
}

window.addEventListener("keydown", (event) => {
  const controlledKeys = [
    "ArrowLeft",
    "ArrowRight",
    "ArrowUp",
    "ArrowDown",
    "KeyA",
    "KeyD",
    "KeyW",
    "KeyS",
    "Enter",
    "Space",
    "KeyP",
  ];

  if (controlledKeys.includes(event.code)) {
    event.preventDefault();
  }

  keys.add(event.code);

  if (event.code === "Enter" || event.code === "Space") {
    if (state.mode !== GAME_STATE.RUNNING) {
      startGame();
    }
  }

  if (event.code === "KeyP") {
    togglePause();
  }
});

window.addEventListener("keyup", (event) => {
  keys.delete(event.code);
});

window.addEventListener("blur", () => {
  keys.clear();
  if (state.mode === GAME_STATE.RUNNING) {
    state.mode = GAME_STATE.PAUSED;
  }
});

setReady();
requestAnimationFrame(gameLoop);
