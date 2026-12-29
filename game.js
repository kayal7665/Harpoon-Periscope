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
  COMPLETE: "complete",
});

const keys = new Set();
const MOVE_KEYS = Object.freeze({
  left: new Set(["ArrowLeft", "KeyA"]),
  right: new Set(["ArrowRight", "KeyD"]),
  up: new Set(["ArrowUp", "KeyW"]),
  down: new Set(["ArrowDown", "KeyS"]),
});
const CONTROLLED_KEYS = new Set([
  ...MOVE_KEYS.left,
  ...MOVE_KEYS.right,
  ...MOVE_KEYS.up,
  ...MOVE_KEYS.down,
  "Enter",
  "Space",
  "KeyP",
  "KeyQ",
  "KeyE",
  "KeyR",
  "KeyT",
  "KeyF",
  "KeyX",
]);

let state = {
  mode: GAME_STATE.READY,
  elapsed: 0,
  lastTime: 0,
  sentryDetected: false,
  prismBeamDetected: false,
  sentryOverlapCount: 0,
  windTokensCollected: 0,
  escortedTokens: 0,
  shieldActive: false,
  shieldTime: 0,
  shieldCooldown: 0,
  shieldHits: 0,
  challengeDuration: 105,
  challengeRemaining: 105,
  loseReason: "",
  transitionTime: 0,
  previousMode: "ready",
  level: 1,
  levelName: "Sky-Whale Dock",
  route: "upper",
  tutorialDismissed: false,
  player: {
    x: 480,
    y: 500,
    width: 36,
    height: 36,
    speed: 240,
  },
};

let audioContext = null;
let soundMuted = false;

function playSound(frequency, duration = 0.08, volume = 0.04, type = "sine") {
  if (soundMuted) return;
  try {
    if (!audioContext) {
      audioContext = new (window.AudioContext || window.webkitAudioContext)();
    }
    const oscillator = audioContext.createOscillator();
    const gain = audioContext.createGain();
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(frequency, audioContext.currentTime);
    gain.gain.setValueAtTime(volume, audioContext.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, audioContext.currentTime + duration);
    oscillator.connect(gain);
    gain.connect(audioContext.destination);
    oscillator.start();
    oscillator.stop(audioContext.currentTime + duration);
  } catch (_error) {
    // Browsers may block audio until a user gesture.
  }
}

const platforms = [
  { x: 42, y: 420, width: 220, height: 24, type: "dock", posts: 5, name: "Tide Root" },
  { x: 286, y: 368, width: 156, height: 18, type: "bridge", posts: 2, name: "Rib Bridge" },
  { x: 462, y: 412, width: 208, height: 24, type: "dock", posts: 4, name: "Whale Spine" },
  { x: 702, y: 360, width: 216, height: 22, type: "dock", posts: 5, name: "Leeward Pier" },
  { x: 96, y: 286, width: 182, height: 18, type: "ledge", posts: 2, name: "North Shelf" },
  { x: 316, y: 236, width: 126, height: 18, type: "danger", posts: 1, name: "Glass Edge" },
  { x: 474, y: 282, width: 150, height: 18, type: "bridge", posts: 2, name: "Finway" },
  { x: 652, y: 226, width: 118, height: 18, type: "danger", posts: 1, name: "Fang Ledge" },
  { x: 784, y: 282, width: 132, height: 18, type: "ledge", posts: 2, name: "High Shelf" },
  { x: 172, y: 152, width: 170, height: 18, type: "ledge", posts: 2, name: "Crown Ledge" },
  { x: 720, y: 142, width: 156, height: 18, type: "ledge", posts: 2, name: "Cloud Crown" },
];

const winches = [
  { x: 198, y: 364, length: 118, phase: 0.2, assembly: 0 },
  { x: 718, y: 362, length: 136, phase: 1.4, assembly: 1 },
];

const prismStalks = [
  { x: 336, y: 292, height: 62, phase: 0.1, assembly: 0 },
  { x: 532, y: 418, height: 48, phase: 1.2, assembly: 0 },
  { x: 798, y: 206, height: 74, phase: 2.1, assembly: 1 },
];

const prismAssemblies = [
  { name: "Assembly A", angle: 0, previousAngle: 0, angularVelocity: 0, minAngle: -0.75, maxAngle: 0.75, tension: 0, snapped: false, recoveryTime: 0, precisionLock: false },
  { name: "Assembly B", angle: 0, previousAngle: 0, angularVelocity: 0, minAngle: -0.75, maxAngle: 0.75, tension: 0, snapped: false, recoveryTime: 0, precisionLock: false },
];

const sentries = [
  { route: "upper", name: "CROSSING", x: 430, y: 318, radius: 168, range: 0.42, speed: 0.72, phase: 0.2, baseAngle: -0.05, patrol: "horizontal", patrolMin: 390, patrolMax: 500, patrolSpeed: 28, patrolPhase: 0.4, patrolWidth: 11, alternateEvery: 8, direction: 1 },
  { route: "upper", name: "ORBIT", x: 620, y: 190, radius: 132, range: 0.36, speed: 0.96, phase: 1.1, baseAngle: 0.8, patrol: "orbit", orbitCx: 620, orbitCy: 190, orbitRadiusX: 75, orbitRadiusY: 42, patrolSpeed: 32, patrolPhase: 0.8, patrolWidth: 11, alternateEvery: 6, direction: 1 },
  { route: "lower", name: "ELEVATOR", x: 820, y: 318, radius: 188, range: 0.38, speed: 0.58, phase: 2.1, baseAngle: Math.PI, patrol: "vertical", patrolMin: 270, patrolMax: 390, patrolSpeed: 22, patrolPhase: 1.2, patrolWidth: 11, alternateEvery: 7, direction: -1 },
  { route: "lower", name: "DIAGONAL", x: 230, y: 430, radius: 148, range: 0.34, speed: 0.82, phase: 0.7, baseAngle: 0.25, patrol: "diagonal", patrolMin: 0, patrolMax: 1, patrolSpeed: 19, patrolPhase: 2.4, patrolWidth: 11, alternateEvery: 9, direction: -1 },
];

const upperHazards = [
  { x: 590, y: 145, radius: 20, phase: 0.2, speed: 28, range: 34 },
  { x: 690, y: 242, radius: 18, phase: 1.4, speed: 24, range: 28 },
];

const lowerHazards = [
  { x: 300, y: 472, radius: 22, phase: 0.5, speed: 18, range: 46 },
  { x: 560, y: 452, radius: 20, phase: 2.2, speed: 22, range: 38 },
];

const windGust = {
  period: 10,
  activeDuration: 3.8,
  strength: 118,
  schedule: [],
  currentStrength: 118,
  zones: [
    { x: 172, y: 152, width: 170, height: 64, direction: 1 },
    { x: 720, y: 142, width: 156, height: 64, direction: -1 },
  ],
};

const windTokens = [
  { x: 192, y: 138, radius: 7, baseX: 192, ledgeIndex: 9, phase: 0.2, protected: false, escorted: false, lost: false },
  { x: 242, y: 138, radius: 7, baseX: 242, ledgeIndex: 9, phase: 1.1, protected: false, escorted: false, lost: false },
  { x: 292, y: 138, radius: 7, baseX: 292, ledgeIndex: 9, phase: 2.0, protected: false, escorted: false, lost: false },
  { x: 740, y: 128, radius: 7, baseX: 740, ledgeIndex: 10, phase: 0.8, protected: false, escorted: false, lost: false },
  { x: 792, y: 128, radius: 7, baseX: 792, ledgeIndex: 10, phase: 1.7, protected: false, escorted: false, lost: false },
  { x: 846, y: 128, radius: 7, baseX: 846, ledgeIndex: 10, phase: 2.6, protected: false, escorted: false, lost: false },
];

const fallingHazards = [
  { x: 270, y: -30, baseX: 270, radius: 12, speed: 82, phase: 0.2, drift: 32, hit: false },
  { x: 610, y: -30, baseX: 610, radius: 14, speed: 72, phase: 2.4, drift: 46, hit: false },
  { x: 790, y: -30, baseX: 790, radius: 11, speed: 92, phase: 4.8, drift: 28, hit: false },
];

const exitBeacon = {
  x: 858,
  y: 382,
  radius: 34,
};

const periscopeTargets = [
  { name: "AIM ONE", route: "upper", x: 820, y: 268, radius: 24, active: false, assembly: 0, requiredAngle: -0.48, tolerance: 0.07 },
  { name: "AIM TWO", route: "lower", x: 190, y: 406, radius: 24, active: false, assembly: 1, requiredAngle: 0.48, tolerance: 0.07 },
  { name: "JOIN BEAM", route: "upper", x: 548, y: 268, radius: 26, active: false, assembly: null, requiredA: -0.12, requiredB: 0.12, tolerance: 0.08 },
];

let selectedAssembly = 0;
let draggingPrism = false;
const pointer = { x: 0, y: 0, inside: false };

function roundedRect(context, x, y, width, height, radius) {
  const r = Math.min(radius, width / 2, height / 2);
  context.beginPath();
  context.moveTo(x + r, y);
  context.arcTo(x + width, y, x + width, y + height, r);
  context.arcTo(x + width, y + height, x, y + height, r);
  context.arcTo(x, y + height, x, y, r);
  context.arcTo(x, y, x + width, y, r);
  context.closePath();
}

function drawCloud(x, y, scale, alpha = 1) {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = "#d8f0f2";
  ctx.beginPath();
  ctx.arc(x, y, 24 * scale, Math.PI, 0);
  ctx.arc(x + 31 * scale, y - 12 * scale, 31 * scale, Math.PI, 0);
  ctx.arc(x + 68 * scale, y, 25 * scale, Math.PI, 0);
  ctx.lineTo(x + 68 * scale, y + 16 * scale);
  ctx.lineTo(x, y + 16 * scale);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawDistantIsland(x, y, width, height) {
  ctx.fillStyle = "#193f52";
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.quadraticCurveTo(x + width * 0.12, y - height * 0.7, x + width * 0.34, y - height * 0.35);
  ctx.quadraticCurveTo(x + width * 0.55, y - height, x + width * 0.72, y - height * 0.42);
  ctx.quadraticCurveTo(x + width * 0.86, y - height * 0.68, x + width, y);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = "#5c9d78";
  ctx.beginPath();
  ctx.moveTo(x + 8, y - 2);
  ctx.quadraticCurveTo(x + width * 0.5, y - height * 0.72, x + width - 8, y - 2);
  ctx.quadraticCurveTo(x + width * 0.5, y + 10, x + 8, y - 2);
  ctx.fill();
}

function drawSkyWhale() {
  ctx.save();
  ctx.translate(480, 64);
  ctx.fillStyle = "rgba(84, 133, 148, 0.34)";
  ctx.beginPath();
  ctx.moveTo(-310, 42);
  ctx.bezierCurveTo(-260, -12, -185, -42, -95, -18);
  ctx.bezierCurveTo(-28, -58, 72, -62, 152, -28);
  ctx.bezierCurveTo(224, -44, 294, -10, 330, 42);
  ctx.bezierCurveTo(262, 76, 196, 90, 126, 78);
  ctx.bezierCurveTo(46, 118, -54, 106, -116, 78);
  ctx.bezierCurveTo(-208, 94, -286, 82, -310, 42);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = "rgba(58, 106, 124, 0.28)";
  ctx.beginPath();
  ctx.moveTo(-92, 78);
  ctx.quadraticCurveTo(-62, 126, -18, 146);
  ctx.quadraticCurveTo(-38, 104, -10, 70);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(105, 76);
  ctx.quadraticCurveTo(132, 122, 178, 136);
  ctx.quadraticCurveTo(150, 98, 126, 62);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = "rgba(202, 237, 238, 0.28)";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(-248, 48);
  ctx.quadraticCurveTo(-180, 88, -92, 52);
  ctx.quadraticCurveTo(12, 106, 118, 54);
  ctx.quadraticCurveTo(208, 92, 280, 48);
  ctx.stroke();

  ctx.fillStyle = "rgba(216, 238, 232, 0.42)";
  ctx.beginPath();
  ctx.arc(-168, 16, 7, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawPlatform(platform) {
  const bob = Math.sin(state.elapsed * 0.8 + platform.x * 0.01) * 2;
  const x = platform.x;
  const y = platform.y + bob;
  const width = platform.width;
  const height = platform.height;

  ctx.save();
  ctx.shadowColor = "rgba(4, 18, 29, 0.32)";
  ctx.shadowBlur = 12;
  ctx.shadowOffsetY = 8;
  roundedRect(ctx, x, y, width, height, 5);
  ctx.fillStyle =
    platform.type === "dock"
      ? "#8d6847"
      : platform.type === "bridge"
        ? "#9a8060"
        : platform.type === "danger"
          ? "#756866"
          : "#7290a0";
  ctx.fill();
  ctx.restore();

  ctx.fillStyle = platform.type === "dock" ? "#c49a69" : "#b6ccd3";
  ctx.fillRect(x + 4, y + 3, width - 8, 4);
  ctx.fillStyle = "#d4b27e";
  ctx.fillRect(x + 8, y + 8, width - 16, 3);

  if (platform.type === "danger") {
    ctx.fillStyle = "#d86658";
    for (let px = x + 12; px < x + width - 8; px += 24) {
      ctx.beginPath();
      ctx.moveTo(px - 7, y + height);
      ctx.lineTo(px, y + height + 10);
      ctx.lineTo(px + 7, y + height);
      ctx.closePath();
      ctx.fill();
    }
  }

  ctx.strokeStyle = "rgba(38, 48, 51, 0.7)";
  ctx.lineWidth = 2;
  for (let px = x + 20; px < x + width - 10; px += 36) {
    ctx.beginPath();
    ctx.moveTo(px, y + 1);
    ctx.lineTo(px, y + height - 2);
    ctx.stroke();
  }

  if (platform.posts) {
    const spacing = (width - 28) / (platform.posts - 1);
    for (let i = 0; i < platform.posts; i++) {
      const px = x + 14 + spacing * i;
      ctx.fillStyle = "#5f4a36";
      ctx.fillRect(px - 5, y + height - 2, 10, 54);
      ctx.fillStyle = "#806145";
      ctx.fillRect(px - 3, y + height - 2, 3, 54);
    }
  }

  if (platform.type === "ledge" || platform.type === "danger") {
    ctx.fillStyle = "#718d91";
    ctx.beginPath();
    ctx.moveTo(x + 18, y + height);
    ctx.quadraticCurveTo(x + 36, y + height + 46, x + width * 0.28, y + height + 54);
    ctx.quadraticCurveTo(x + width * 0.5, y + height + 70, x + width * 0.68, y + height + 48);
    ctx.quadraticCurveTo(x + width - 25, y + height + 38, x + width - 12, y + height);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = "#9bb2aa";
    ctx.beginPath();
    ctx.moveTo(x + 28, y + height);
    ctx.quadraticCurveTo(x + width * 0.5, y + height + 28, x + width - 24, y + height);
    ctx.closePath();
    ctx.fill();
  }
}

function drawWinchTether(winch) {
    const reelY = winch.y;
    const sway = Math.sin(state.elapsed * 0.65 + winch.phase) * 10;
    const anchorX = winch.x + 34 + sway;
    const anchorY = reelY + winch.length;

    ctx.save();
    ctx.strokeStyle = "rgba(42, 58, 62, 0.9)";
    ctx.lineWidth = 3;
    ctx.setLineDash([7, 5]);
    ctx.beginPath();
    ctx.moveTo(winch.x + 18, reelY + 8);
    ctx.quadraticCurveTo(winch.x + 8, reelY + winch.length * 0.52, anchorX, anchorY);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.fillStyle = "#3d4b50";
    roundedRect(ctx, winch.x - 8, reelY - 5, 52, 20, 6);
    ctx.fill();
    ctx.fillStyle = "#a9c2c4";
    ctx.beginPath();
    ctx.arc(winch.x + 16, reelY + 5, 13, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#4e6569";
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(winch.x + 16, reelY + 5, 8, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = "#f2c94c";
    ctx.beginPath();
    ctx.moveTo(anchorX, anchorY - 10);
    ctx.lineTo(anchorX + 10, anchorY);
    ctx.lineTo(anchorX, anchorY + 10);
    ctx.lineTo(anchorX - 10, anchorY);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = "#dff8ff";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(anchorX, anchorY, 15, -0.8, 0.8);
    ctx.stroke();
    ctx.restore();
  }

  function drawPrismStalk(stalk, index) {
    const sway = Math.sin(state.elapsed * 0.9 + stalk.phase) * 3;
    const baseY = stalk.y;

    ctx.save();
    ctx.translate(stalk.x + sway, baseY);
    ctx.rotate(prismAssemblies[stalk.assembly].angle);
    if (stalk.assembly === selectedAssembly) {
      ctx.strokeStyle = "rgba(242, 201, 76, 0.9)";
      ctx.lineWidth = 2;
      ctx.setLineDash([5, 4]);
      ctx.beginPath();
      ctx.arc(0, -stalk.height + 12, 24, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    ctx.fillStyle = "#4f7f86";
    ctx.beginPath();
    ctx.moveTo(-7, 0);
    ctx.quadraticCurveTo(-14, -stalk.height * 0.5, 0, -stalk.height);
    ctx.quadraticCurveTo(14, -stalk.height * 0.5, 7, 0);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = "#9ee5dc";
    ctx.beginPath();
    ctx.moveTo(0, -stalk.height);
    ctx.lineTo(12, -stalk.height + 15);
    ctx.lineTo(0, -stalk.height + 26);
    ctx.lineTo(-12, -stalk.height + 15);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = "rgba(225, 255, 244, 0.75)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, -4);
    ctx.lineTo(0, -stalk.height + 10);
    ctx.stroke();

    ctx.fillStyle = "rgba(109, 211, 190, 0.35)";
    ctx.beginPath();
    ctx.arc(0, -stalk.height + 12, 18 + Math.sin(state.elapsed * 2 + stalk.phase) * 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function isPeriscopeTargetAligned(target) {
  if (target.assembly !== null) {
    return Math.abs(
      prismAssemblies[target.assembly].angle - target.requiredAngle
    ) <= target.tolerance;
  }

  return (
    Math.abs(prismAssemblies[0].angle - target.requiredA) <= target.tolerance &&
    Math.abs(prismAssemblies[1].angle - target.requiredB) <= target.tolerance
  );
}

function getAlignmentStatus() {
  return periscopeTargets.map((target) => {
    if (target.assembly !== null) {
      const assembly = prismAssemblies[target.assembly];
      const error = assembly.angle - target.requiredAngle;
      return {
        name: target.name,
        assembly: target.assembly,
        aligned: Math.abs(error) <= target.tolerance,
        error,
      };
    }

    const aError = prismAssemblies[0].angle - target.requiredA;
    const bError = prismAssemblies[1].angle - target.requiredB;
    return {
      name: target.name,
      assembly: null,
      aligned:
        Math.abs(aError) <= target.tolerance &&
        Math.abs(bError) <= target.tolerance,
      error: Math.max(Math.abs(aError), Math.abs(bError)),
    };
  });
}

function drawDockConnections() {
  const links = [
    [0, 1],
    [1, 2],
    [2, 3],
    [4, 5],
    [5, 6],
    [6, 7],
    [7, 8],
    [9, 4],
    [8, 10],
  ];

  ctx.save();
  ctx.strokeStyle = "rgba(58, 80, 82, 0.78)";
  ctx.lineWidth = 3;
  ctx.setLineDash([7, 6]);
  links.forEach(([firstIndex, secondIndex]) => {
    const first = platforms[firstIndex];
    const second = platforms[secondIndex];
    const firstBob = Math.sin(state.elapsed * 0.8 + first.x * 0.01) * 2;
    const secondBob = Math.sin(state.elapsed * 0.8 + second.x * 0.01) * 2;
    ctx.beginPath();
    ctx.moveTo(first.x + first.width / 2, first.y + firstBob);
    ctx.quadraticCurveTo(
      (first.x + first.width / 2 + second.x + second.width / 2) / 2,
      Math.max(first.y + firstBob, second.y + secondBob) + 22,
      second.x + second.width / 2,
      second.y + secondBob
    );
    ctx.stroke();
  });
  ctx.restore();
}

function isWindGustActive() {
  for (const gust of windGust.schedule) {
    if (state.elapsed >= gust.start && state.elapsed < gust.start + gust.duration) {
      windGust.currentStrength = gust.strength;
      return true;
    }
  }
  windGust.currentStrength = windGust.strength;
  return false;
}

function getNextWindGustStart() {
  const upcoming = windGust.schedule.find((gust) => gust.start > state.elapsed);
  return upcoming ? upcoming.start : null;
}

function generateWindSchedule() {
  windGust.schedule = [];
  let start = 1.5 + Math.random() * 2;
  while (start < 92) {
    const duration = 2.2 + Math.random() * 3.6;
    const strength = 118 + Math.random() * 72;
    windGust.schedule.push({ start, duration, strength });
    start += duration + 3.2 + Math.random() * 5.8;
  }
}

function getPlayerLedge(player) {
  return platforms.find((platform) => {
    const bob = Math.sin(state.elapsed * 0.8 + platform.x * 0.01) * 2;
    const top = platform.y + bob;
    const feet = player.y + player.height / 2;
    return (
      player.x + player.width / 2 > platform.x &&
      player.x - player.width / 2 < platform.x + platform.width &&
      feet >= top - 5 &&
      feet <= top + 12
    );
  });
}

function isTokenInDangerZone(token) {
  return sentries.some((sentry) =>
    pointInSentryZone(token.x, token.y, sentry)
  ) || fallingHazards.some((hazard) =>
    Math.hypot(token.x - hazard.x, token.y - hazard.y) <
      token.radius + hazard.radius
  );
}

function updateWindTokens(dt) {
  const gustActive = isWindGustActive();
  windTokens.forEach((token) => {
    if (token.escorted) return;
    const ledge = platforms[token.ledgeIndex];
    const ledgeBob = Math.sin(state.elapsed * 0.8 + ledge.x * 0.01) * 2;
    const ledgeTop = ledge.y + ledgeBob;
    token.y = ledgeTop - 12 + Math.sin(state.elapsed * 2.2 + token.phase) * 2;

    if (gustActive) {
      const zone = windGust.zones.find((candidate) =>
        token.x >= candidate.x &&
        token.x <= candidate.x + candidate.width &&
        token.y >= candidate.y - 24 &&
        token.y <= candidate.y + candidate.height
      );
      if (zone) {
        token.x += zone.direction * windGust.currentStrength * dt;
      }
    }

      const ledgeLeft = ledge.x + token.radius;
      const ledgeRight = ledge.x + ledge.width - token.radius;
      token.x = clamp(token.x, ledgeLeft, ledgeRight);
      const nearPlayer = Math.hypot(
        token.x - state.player.x,
        token.y - state.player.y
      ) < 58;

      token.protected = nearPlayer || state.shieldActive;
      if (token.protected && gustActive) {
        token.x += (token.x < state.player.x ? -1 : 1) * 12 * dt;
      }

      if (
        !token.escorted &&
        nearPlayer &&
        !isTokenInDangerZone(token)
      ) {
        token.escorted = true;
        state.escortedTokens += 1;
        playSound(520 + state.escortedTokens * 35, 0.1, 0.035, "triangle");
      }
  });
}

function getSentryAngle(sentry) {
  if (sentry.patrol === "orbit") {
    const alternate = Math.floor(state.elapsed / sentry.alternateEvery) % 2 === 0 ? 1 : -1;
    return Math.atan2(
      sentry.y - sentry.orbitCy,
      sentry.x - sentry.orbitCx
    ) + Math.PI * 0.5 * alternate * sentry.direction;
  }
  if (sentry.patrol === "diagonal") {
    const alternate = Math.floor(state.elapsed / sentry.alternateEvery) % 2 === 0 ? 1 : -1;
    return sentry.baseAngle * sentry.direction * alternate +
      Math.sin(state.elapsed * sentry.speed + sentry.patrolPhase) * sentry.range;
  }
  return sentry.baseAngle + Math.sin(state.elapsed * sentry.speed + sentry.phase) * sentry.range;
}

function normalizeAngleDifference(angleA, angleB) {
  return Math.atan2(Math.sin(angleA - angleB), Math.cos(angleA - angleB));
}

function updateSentryPatrols() {
  sentries.forEach((sentry) => {
    const alternate = Math.floor(state.elapsed / sentry.alternateEvery) % 2 === 0 ? 1 : -1;
    const phaseDirection = sentry.direction * alternate;
    const patrolPosition = Math.sin(
      state.elapsed * sentry.patrolSpeed * 0.03 * phaseDirection + sentry.patrolPhase
    );
    const normalized = (patrolPosition + 1) / 2;
    if (sentry.patrol === "horizontal") {
      sentry.x = sentry.patrolMin + normalized * (sentry.patrolMax - sentry.patrolMin);
    } else if (sentry.patrol === "vertical") {
      sentry.y = sentry.patrolMin + normalized * (sentry.patrolMax - sentry.patrolMin);
    } else if (sentry.patrol === "orbit") {
      const angle = state.elapsed * sentry.patrolSpeed * 0.04 + sentry.patrolPhase;
      sentry.x = sentry.orbitCx + Math.cos(angle) * sentry.orbitRadiusX;
      sentry.y = sentry.orbitCy + Math.sin(angle) * sentry.orbitRadiusY;
    } else if (sentry.patrol === "diagonal") {
      sentry.x = 180 + normalized * 250;
      sentry.y = 450 - normalized * 105;
    }
  });
}

function getRouteHazards() {
  const upper = upperHazards.map((hazard) => ({
    ...hazard,
    x: hazard.x + Math.sin(state.elapsed * hazard.speed * 0.04 + hazard.phase) * hazard.range,
  }));
  const lower = lowerHazards.map((hazard) => ({
    ...hazard,
    y: hazard.y + Math.sin(state.elapsed * hazard.speed * 0.04 + hazard.phase) * hazard.range,
  }));
  return { upper, lower };
}

function circlesCollide(a, b, padding = 0) {
  return Math.hypot(a.x - b.x, a.y - b.y) < a.radius + b.radius + padding;
}

function playerTouchesPlatform(player, platform) {
  const bob = Math.sin(state.elapsed * 0.8 + platform.x * 0.01) * 2;
  const left = platform.x;
  const right = platform.x + platform.width;
  const top = platform.y + bob;
  const bottom = top + platform.height;
  return (
    player.x + player.width / 2 > left &&
    player.x - player.width / 2 < right &&
    player.y + player.height / 2 > top &&
    player.y - player.height / 2 < bottom
  );
}

function pointInSentryZone(x, y, sentry) {
  const dx = x - sentry.x;
  const dy = y - sentry.y;
  const distance = Math.hypot(dx, dy);
  if (distance > sentry.radius) return false;

  const pointAngle = Math.atan2(dy, dx);
  return Math.abs(normalizeAngleDifference(pointAngle, getSentryAngle(sentry))) <= sentry.range;
}

function isPlayerDetected() {
  const route = state.player.y < WORLD.height * 0.5 ? "upper" : "lower";
  return sentries
    .filter((sentry) => sentry.route === route)
    .some((sentry) => pointInSentryZone(state.player.x, state.player.y, sentry));
}

function countSentryOverlaps(x, y) {
  return sentries.filter((sentry) => pointInSentryZone(x, y, sentry)).length;
}

function getPrismTop(stalk) {
  const sway = Math.sin(state.elapsed * 0.9 + stalk.phase) * 3;
  return {
    x: stalk.x + sway,
    y: stalk.y - stalk.height,
  };
}

function updateFallingHazards(dt) {
  fallingHazards.forEach((hazard) => {
    const cycleLength = WORLD.height + 90;
    const travel = (state.elapsed * hazard.speed + hazard.phase * 150) % cycleLength;
    hazard.y = travel - 40;
    hazard.x = hazard.baseX + Math.sin(state.elapsed * 1.1 + hazard.phase) * hazard.drift;
    hazard.hit = false;
  });
}

function updateProtection(dt) {
  if (state.shieldCooldown > 0) {
    state.shieldCooldown = Math.max(0, state.shieldCooldown - dt);
  }
  if (state.shieldActive) {
    state.shieldTime -= dt;
    if (state.shieldTime <= 0) {
      state.shieldActive = false;
      state.shieldCooldown = 8;
    }
  }
}

function activateShield() {
  if (
    state.mode === GAME_STATE.RUNNING &&
    !state.shieldActive &&
    state.shieldCooldown <= 0
  ) {
    state.shieldActive = true;
    state.shieldTime = 3;
    playSound(620, 0.14, 0.04, "sine");
  }
}

function updateCableTension(dt) {
  prismAssemblies.forEach((assembly) => {
    assembly.angularVelocity = (assembly.angle - assembly.previousAngle) / Math.max(dt, 0.001);
    assembly.previousAngle = assembly.angle;

    if (assembly.snapped) {
      assembly.recoveryTime -= dt;
      assembly.tension = 100;
      if (assembly.recoveryTime <= 0) {
        assembly.snapped = false;
        assembly.tension = 18;
        assembly.angle = 0;
      }
      return;
    }

    const limitDistance = Math.max(
      assembly.maxAngle - assembly.angle,
      assembly.angle - assembly.minAngle
    );
    const nearLimit = 1 - clamp(limitDistance / 0.75, 0, 1);
    const motionStress = clamp(Math.abs(assembly.angularVelocity) * 0.02, 0, 28);
    assembly.tension += (nearLimit * 42 + motionStress - 8) * dt;
    assembly.tension = clamp(assembly.tension, 0, 100);

    if (assembly.tension >= 100) {
      assembly.snapped = true;
      assembly.recoveryTime = 3.5;
      assembly.angle = 0;
      assembly.precisionLock = false;
      playSound(90, 0.28, 0.07, "square");
      periscopeTargets.forEach((target) => {
        if (
          target.assembly === prismAssemblies.indexOf(assembly) ||
          target.assembly === null
        ) {
          target.active = false;
        }
      });
    }
  });
}

function drawAssemblyTethers(winch) {
  const assemblyStalks = prismStalks.filter((stalk) => stalk.assembly === winch.assembly);
  if (assemblyStalks.length === 0) return;

  const reelX = winch.x + 16;
  const reelY = winch.y + 5;
  const assembly = prismAssemblies[winch.assembly];
  const tensionRatio = assembly.tension / 100;

  assemblyStalks.forEach((stalk, index) => {
    const top = getPrismTop(stalk);
    const mechanismAngle = prismAssemblies[stalk.assembly].angle;
    const targetX = top.x + Math.sin(mechanismAngle) * 12;
    const targetY = top.y + Math.cos(mechanismAngle) * 12;
    const controlX = reelX + (targetX - reelX) * 0.5 + (index % 2 ? 18 : -18);

    ctx.save();
    ctx.strokeStyle = assembly.snapped
      ? "rgba(255, 126, 91, 0.95)"
      : `rgba(${48 + tensionRatio * 180}, ${79 + tensionRatio * 35}, 82, 0.92)`;
    ctx.lineWidth = 3;
    ctx.setLineDash(assembly.snapped ? [5, 6] : []);
    if (assembly.snapped) {
      ctx.beginPath();
      ctx.moveTo(reelX, reelY);
      ctx.lineTo(reelX + (targetX - reelX) * 0.44, reelY + (targetY - reelY) * 0.44);
      ctx.moveTo(reelX + (targetX - reelX) * 0.56, reelY + (targetY - reelY) * 0.56);
      ctx.lineTo(targetX, targetY);
      ctx.stroke();
    } else {
    ctx.beginPath();
    ctx.moveTo(reelX, reelY);
    ctx.quadraticCurveTo(controlX, reelY + (targetY - reelY) * 0.45, targetX, targetY);
    ctx.stroke();
    }
    ctx.setLineDash([]);

    ctx.strokeStyle = tensionRatio > 0.7
      ? "rgba(255, 183, 116, 0.9)"
      : "rgba(197, 228, 221, 0.72)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(reelX, reelY - 3);
    ctx.quadraticCurveTo(controlX, reelY + (targetY - reelY) * 0.45 - 3, targetX, targetY - 3);
    ctx.stroke();

    ctx.fillStyle = "#f2c94c";
    ctx.beginPath();
    ctx.arc(targetX, targetY, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  });
}

function pointToSegmentDistance(px, py, x1, y1, x2, y2) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lengthSquared = dx * dx + dy * dy;
  if (lengthSquared === 0) return Math.hypot(px - x1, py - y1);

  const t = clamp(((px - x1) * dx + (py - y1) * dy) / lengthSquared, 0, 1);
  return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
}

function getPrismBeam(stalk) {
  const top = getPrismTop(stalk);
  const direction = -Math.PI / 2 + prismAssemblies[stalk.assembly].angle;
  const length = 320;
  return {
    x1: top.x,
    y1: top.y,
    x2: top.x + Math.cos(direction) * length,
    y2: top.y + Math.sin(direction) * length,
  };
}

function drawSentryZones() {
  sentries.forEach((sentry, index) => {
    const angle = getSentryAngle(sentry);
    const alternate = Math.floor(state.elapsed / sentry.alternateEvery) % 2;
    ctx.save();

    ctx.fillStyle = alternate
      ? "rgba(220, 92, 82, 0.16)"
      : "rgba(220, 92, 82, 0.12)";
    ctx.beginPath();
    ctx.moveTo(sentry.x, sentry.y);
    ctx.arc(sentry.x, sentry.y, sentry.radius, angle - sentry.range, angle + sentry.range);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = "rgba(244, 130, 112, 0.72)";
    ctx.lineWidth = 2;
    ctx.setLineDash([8, 7]);
    ctx.beginPath();
    ctx.moveTo(sentry.x, sentry.y);
    ctx.lineTo(
      sentry.x + Math.cos(angle - sentry.range) * sentry.radius,
      sentry.y + Math.sin(angle - sentry.range) * sentry.radius
    );
    ctx.moveTo(sentry.x, sentry.y);
    ctx.lineTo(
      sentry.x + Math.cos(angle + sentry.range) * sentry.radius,
      sentry.y + Math.sin(angle + sentry.range) * sentry.radius
    );
    ctx.stroke();

    ctx.setLineDash([]);
    ctx.fillStyle = "#e4f2ef";
    ctx.beginPath();
    ctx.arc(sentry.x, sentry.y, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#b94e43";
    ctx.beginPath();
    ctx.arc(sentry.x, sentry.y, 4, 0, Math.PI * 2);
    ctx.fill();

    ctx.textAlign = "center";
    ctx.fillStyle = "rgba(255, 220, 212, 0.9)";
    ctx.font = "12px monospace";
    ctx.fillText(sentry.name || `SENTRY ${index + 1}`, sentry.x, sentry.y - 16);
    ctx.restore();
  });
}

function drawRouteHazards() {
  const hazards = getRouteHazards();

  hazards.upper.forEach((hazard) => {
    ctx.save();
    ctx.strokeStyle = "rgba(140, 205, 225, 0.88)";
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(hazard.x - 30, hazard.y);
    ctx.lineTo(hazard.x - 12, hazard.y);
    ctx.moveTo(hazard.x + 12, hazard.y);
    ctx.lineTo(hazard.x + 30, hazard.y);
    ctx.stroke();

    ctx.fillStyle = "#73aabd";
    ctx.beginPath();
    ctx.arc(hazard.x, hazard.y, hazard.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#d7f4f2";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(hazard.x, hazard.y, hazard.radius * 0.55, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  });

  hazards.lower.forEach((hazard) => {
    ctx.save();
    ctx.fillStyle = "rgba(216, 99, 82, 0.92)";
    ctx.beginPath();
    for (let i = 0; i < 12; i++) {
      const angle = (i / 12) * Math.PI * 2;
      const spike = i % 2 === 0 ? hazard.radius + 8 : hazard.radius * 0.72;
      const x = hazard.x + Math.cos(angle) * spike;
      const y = hazard.y + Math.sin(angle) * spike;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = "#f6d4b1";
    ctx.beginPath();
    ctx.arc(hazard.x, hazard.y, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  });
}

function drawPrismBeams() {
  prismStalks.forEach((stalk) => {
    const beam = getPrismBeam(stalk);
    ctx.save();
    ctx.strokeStyle = "rgba(169, 255, 231, 0.9)";
    ctx.lineWidth = 5;
    ctx.shadowColor = "#8fffe2";
    ctx.shadowBlur = 16;
    ctx.beginPath();
    ctx.moveTo(beam.x1, beam.y1);
    ctx.lineTo(beam.x2, beam.y2);
    ctx.stroke();

    ctx.strokeStyle = "rgba(234, 255, 248, 0.95)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(beam.x1, beam.y1);
    ctx.lineTo(beam.x2, beam.y2);
    ctx.stroke();
    ctx.restore();
  });
}

function drawSafeCorridors() {
  const routeYs = [250, 470];

  routeYs.forEach((routeY) => {
    let segmentStart = null;
    ctx.save();
    ctx.strokeStyle = "rgba(119, 230, 184, 0.72)";
    ctx.lineWidth = 3;
    ctx.setLineDash([4, 10]);

    ctx.beginPath();
    for (let x = 10; x <= WORLD.width + 10; x += 12) {
      const safe = !sentries.some((sentry) => pointInSentryZone(x, routeY, sentry));
      if (safe && segmentStart === null) segmentStart = x;
      if ((!safe || x > WORLD.width) && segmentStart !== null) {
        ctx.moveTo(segmentStart, routeY);
        ctx.lineTo(x - 12, routeY);
        segmentStart = null;
      }
    }
    ctx.stroke();
    ctx.restore();
  });
}

function drawWindGusts() {
  const active = isWindGustActive();
  if (!active) return;

  windGust.zones.forEach((zone) => {
    ctx.save();
    ctx.strokeStyle = "rgba(225, 248, 245, 0.82)";
    ctx.lineWidth = 3;
    ctx.setLineDash([10, 8]);
    for (let y = zone.y - 8; y < zone.y + zone.height; y += 20) {
      ctx.beginPath();
      const offset = (state.elapsed * 70 * zone.direction) % 40;
      for (let x = zone.x; x <= zone.x + zone.width; x += 24) {
        const ribbonX = ((x + offset - zone.x + 40) % (zone.width + 40)) + zone.x - 20;
        const wave = Math.sin(ribbonX * 0.05 + state.elapsed * 4) * 5;
        if (x === zone.x) ctx.moveTo(ribbonX, y + wave);
        else ctx.lineTo(ribbonX, y + wave);
      }
      ctx.stroke();
    }
    ctx.restore();
  });
}

function drawWindTokens() {
  windTokens.forEach((token) => {
    if (token.escorted) return;
    ctx.save();
    ctx.translate(token.x, token.y);
    ctx.rotate(state.elapsed * 2 + token.phase);
    ctx.fillStyle = token.protected
      ? "#86e5bd"
      : isTokenInDangerZone(token)
        ? "#ff8068"
        : "#f6df8c";
    ctx.shadowColor = "rgba(246, 223, 140, 0.85)";
    ctx.shadowBlur = 10;
    ctx.beginPath();
    ctx.moveTo(0, -token.radius);
    ctx.lineTo(token.radius, 0);
    ctx.lineTo(0, token.radius);
    ctx.lineTo(-token.radius, 0);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "#fff5bd";
    ctx.beginPath();
    ctx.arc(0, 0, 2.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  });
}

function drawFallingHazards() {
  fallingHazards.forEach((hazard) => {
    ctx.save();
    ctx.translate(hazard.x, hazard.y);
    ctx.rotate(state.elapsed * 3 + hazard.phase);
    ctx.fillStyle = hazard.hit ? "#86e5bd" : "#d86658";
    ctx.strokeStyle = "#f3b0a3";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, -hazard.radius);
    ctx.lineTo(hazard.radius, -hazard.radius * 0.25);
    ctx.lineTo(hazard.radius * 0.55, hazard.radius);
    ctx.lineTo(-hazard.radius * 0.55, hazard.radius);
    ctx.lineTo(-hazard.radius, -hazard.radius * 0.25);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  });
}

function drawPlayerShield() {
  if (!state.shieldActive) return;
  ctx.save();
  ctx.strokeStyle = "rgba(137, 229, 211, 0.95)";
  ctx.fillStyle = "rgba(137, 229, 211, 0.12)";
  ctx.lineWidth = 3;
  ctx.setLineDash([8, 5]);
  ctx.beginPath();
  ctx.arc(
    state.player.x,
    state.player.y,
    state.player.width * 0.82,
    0,
    Math.PI * 2
  );
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

function hasAny(keysPressed, keySet) {
  for (const key of keySet) {
    if (keysPressed.has(key)) return true;
  }
  return false;
}

function setReady() {
  state.mode = GAME_STATE.READY;
  state.elapsed = 0;
  generateWindSchedule();
  state.challengeRemaining = state.challengeDuration;
  state.loseReason = "";
  state.sentryDetected = false;
  state.sentryOverlapCount = 0;
  state.prismBeamDetected = false;
  state.windTokensCollected = 0;
  state.escortedTokens = 0;
  state.shieldActive = false;
  state.shieldTime = 0;
  state.shieldCooldown = 0;
  state.shieldHits = 0;
  state.tutorialDismissed = false;
  windTokens.forEach((token) => {
    token.x = token.baseX;
    token.protected = false;
    token.escorted = false;
    token.lost = false;
  });
  periscopeTargets.forEach((target) => {
    target.active = false;
  });
  prismAssemblies.forEach((assembly) => {
    assembly.angle = 0;
    assembly.previousAngle = 0;
    assembly.angularVelocity = 0;
    assembly.tension = 0;
    assembly.snapped = false;
    assembly.recoveryTime = 0;
    assembly.precisionLock = false;
  });
  state.player.x = 480;
  state.player.y = 500;
}

function startGame() {
  if (state.mode === GAME_STATE.RUNNING) return;
  if (
    state.mode === GAME_STATE.READY ||
    state.mode === GAME_STATE.GAME_OVER ||
    state.mode === GAME_STATE.COMPLETE
  ) {
    setReady();
  }
  state.mode = GAME_STATE.RUNNING;
  state.lastTime = performance.now();
  state.transitionTime = 0.6;
  playSound(330, 0.12, 0.05, "triangle");
}

function togglePause() {
  if (state.mode === GAME_STATE.RUNNING) {
    state.mode = GAME_STATE.PAUSED;
  } else if (state.mode === GAME_STATE.PAUSED) {
    state.mode = GAME_STATE.RUNNING;
    state.lastTime = performance.now();
  }
}

function endChallenge(reason) {
  if (state.mode !== GAME_STATE.RUNNING) return;
  state.loseReason = reason;
  state.mode = GAME_STATE.GAME_OVER;
  state.transitionTime = 0.8;
  playSound(110, 0.45, 0.07, "sawtooth");
}

function update(dt) {
  const player = state.player;
  let dx = 0;
  let dy = 0;

  state.challengeRemaining = Math.max(0, state.challengeRemaining - dt);
  if (state.challengeRemaining <= 0) {
    endChallenge("TIME EXPIRED");
  }

  updateSentryPatrols();
  updateWindTokens(dt);
  updateFallingHazards(dt);
  updateProtection(dt);

  updateCableTension(dt);

  state.sentryDetected = isPlayerDetected();
  state.sentryOverlapCount = countSentryOverlaps(player.x, player.y);
  state.prismBeamDetected = prismStalks.some((stalk) => {
    const beam = getPrismBeam(stalk);
    return pointToSegmentDistance(
      player.x,
      player.y,
      beam.x1,
      beam.y1,
      beam.x2,
      beam.y2
    ) < 22;
  });

  const prismRotation = 1.2 * dt;
  if (keys.has("KeyQ")) {
    const assembly = prismAssemblies[0];
    if (!assembly.snapped) {
      assembly.angle = clamp(assembly.angle - prismRotation, assembly.minAngle, assembly.maxAngle);
    }
  }
  if (keys.has("KeyE")) {
    const assembly = prismAssemblies[0];
    if (!assembly.snapped) {
      assembly.angle = clamp(assembly.angle + prismRotation, assembly.minAngle, assembly.maxAngle);
    }
  }
  if (keys.has("KeyR")) {
    const assembly = prismAssemblies[1];
    if (!assembly.snapped) {
      assembly.angle = clamp(assembly.angle - prismRotation, assembly.minAngle, assembly.maxAngle);
    }
  }
  if (keys.has("KeyT")) {
    const assembly = prismAssemblies[1];
    if (!assembly.snapped) {
      assembly.angle = clamp(assembly.angle + prismRotation, assembly.minAngle, assembly.maxAngle);
    }
  }

  if (hasAny(keys, MOVE_KEYS.left)) dx -= 1;
  if (hasAny(keys, MOVE_KEYS.right)) dx += 1;
  if (hasAny(keys, MOVE_KEYS.up)) dy -= 1;
  if (hasAny(keys, MOVE_KEYS.down)) dy += 1;

  if (dx !== 0 || dy !== 0) {
    const length = Math.hypot(dx, dy);
    dx /= length;
    dy /= length;
    const previousX = player.x;
    const previousY = player.y;

    player.x += dx * player.speed * dt;
    if (player.x - player.width / 2 < 0 ||
        player.x + player.width / 2 > WORLD.width ||
        platforms.some((platform) => playerTouchesPlatform(player, platform))) {
      player.x = previousX;
    }

    player.y += dy * player.speed * dt;
    if (player.y - player.height / 2 < 0 ||
        player.y + player.height / 2 > WORLD.height ||
        platforms.some((platform) => playerTouchesPlatform(player, platform))) {
      player.y = previousY;
    }
  }

  player.x = clamp(player.x, player.width / 2, WORLD.width - player.width / 2);
  player.y = clamp(player.y, player.height / 2, WORLD.height - player.height / 2);
  state.route = player.y < WORLD.height * 0.5 ? "upper" : "lower";

  const playerCircle = {
    x: player.x,
    y: player.y,
    radius: player.width * 0.42,
  };

  const routeHazards = getRouteHazards();
  const activeHazards = state.route === "upper"
    ? routeHazards.upper
    : routeHazards.lower;

  if (
    sentries
      .filter((sentry) => sentry.route === state.route)
      .some((sentry) =>
        Math.hypot(playerCircle.x - sentry.x, playerCircle.y - sentry.y) <
        playerCircle.radius + sentry.patrolWidth + 2
      ) ||
    activeHazards.some((hazard) => circlesCollide(playerCircle, hazard, 0))
  ) {
    endChallenge("SENTRY OR HAZARD CONTACT");
  }

  if (platforms.some((platform) =>
    platform.type === "danger" && playerTouchesPlatform(player, platform)
  )) {
    endChallenge("DANGER LEDGE");
  }

  fallingHazards.forEach((hazard) => {
    if (!circlesCollide(playerCircle, hazard, 0)) return;
    if (state.shieldActive) {
      if (!hazard.hit) {
        hazard.hit = true;
        state.shieldHits += 1;
      }
    } else {
      endChallenge("FALLING DEBRIS");
    }
  });

  periscopeTargets.forEach((target, index) => {
    const previousTargetActive = index === 0 || periscopeTargets[index - 1].active;
    if (
      !target.active &&
      previousTargetActive &&
      circlesCollide(playerCircle, target, 6) &&
      isPeriscopeTargetAligned(target)
    ) {
      target.active = true;
      playSound(440 + index * 110, 0.18, 0.05, "triangle");
      if (target.assembly !== null) {
        prismAssemblies[target.assembly].precisionLock = true;
      } else {
        prismAssemblies.forEach((assembly) => {
          assembly.precisionLock = true;
        });
      }
    }
  });

  const allTargetsActive = periscopeTargets.every((target) => target.active);
  const allTokensEscorted = state.escortedTokens === windTokens.length;
  if (allTargetsActive && allTokensEscorted && circlesCollide(playerCircle, exitBeacon, 8)) {
    state.mode = GAME_STATE.COMPLETE;
    state.transitionTime = 0.8;
    playSound(660, 0.35, 0.06, "triangle");
  }

  state.elapsed += dt;
}

function drawBackground() {
  const sky = ctx.createLinearGradient(0, 0, 0, WORLD.height);
  sky.addColorStop(0, "#102d47");
  sky.addColorStop(0.58, "#3d7182");
  sky.addColorStop(1, "#79a99a");
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, WORLD.width, WORLD.height);
  drawSkyWhale();

  ctx.fillStyle = "rgba(244, 224, 170, 0.9)";
  ctx.beginPath();
  ctx.arc(804, 82, 38, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "rgba(255, 244, 197, 0.18)";
  ctx.beginPath();
  ctx.arc(804, 82, 58, 0, Math.PI * 2);
  ctx.fill();

  drawCloud(48, 82, 0.9, 0.72);
  drawCloud(250, 118, 0.58, 0.52);
  drawCloud(506, 66, 1.05, 0.68);
  drawCloud(820, 148, 0.62, 0.42);

  drawDistantIsland(0, 430, 190, 86);
  drawDistantIsland(770, 430, 190, 92);
  drawDistantIsland(568, 438, 118, 62);

  const sea = ctx.createLinearGradient(0, 420, 0, WORLD.height);
  sea.addColorStop(0, "rgba(54, 128, 139, 0.48)");
  sea.addColorStop(1, "rgba(8, 45, 67, 0.95)");
  ctx.fillStyle = sea;
  ctx.fillRect(0, 420, WORLD.width, 120);

  ctx.strokeStyle = "rgba(202, 239, 232, 0.38)";
  ctx.lineWidth = 2;
  for (let y = 438; y < WORLD.height; y += 24) {
    ctx.beginPath();
    const offset = Math.sin(state.elapsed * 0.9 + y) * 8;
    for (let x = -20; x <= WORLD.width + 20; x += 28) {
      const wave = Math.sin(x * 0.035 + state.elapsed * 1.3 + y) * 3;
      if (x === -20) ctx.moveTo(x + offset, y + wave);
      else ctx.lineTo(x + offset, y + wave);
    }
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

function drawHudFrame() {
  ctx.save();
  ctx.fillStyle = "rgba(8, 17, 31, 0.72)";
  roundedRect(ctx, 8, 8, 230, 244, 8);
  ctx.fill();
  ctx.strokeStyle = "rgba(101, 197, 216, 0.38)";
  ctx.lineWidth = 1;
  ctx.stroke();

  const remainingRatio = clamp(state.challengeRemaining / state.challengeDuration, 0, 1);
  ctx.fillStyle = remainingRatio < 0.25 ? "#ff8068" : "#65c5d8";
  ctx.fillRect(16, 28, 214 * remainingRatio, 5);

  const targetsSet = periscopeTargets.filter((target) => target.active).length;
  ctx.fillStyle = "#86e5bd";
  ctx.fillRect(16, 216, 214 * (targetsSet / periscopeTargets.length), 4);
  ctx.fillStyle = "#f2c94c";
  ctx.font = "700 12px monospace";
  ctx.fillText("LEVEL 1 - SKY-WHALE DOCK", 16, 236);
  ctx.restore();
}

function drawTransitionFade() {
  if (state.transitionTime <= 0) return;
  const fade = Math.min(1, state.transitionTime);
  ctx.fillStyle = `rgba(8, 17, 31, ${fade * 0.28})`;
  ctx.fillRect(0, 0, WORLD.width, WORLD.height);
}

function drawChallengeSummary() {
  const targetCount = periscopeTargets.filter((target) => target.active).length;
  ctx.textAlign = "center";
  ctx.fillStyle = "#b8dce1";
  ctx.font = "16px monospace";
  ctx.fillText(
    `Targets ${targetCount}/${periscopeTargets.length}  |  Escorts ${state.escortedTokens}/${windTokens.length}`,
    WORLD.width / 2,
    WORLD.height / 2 + 58
  );
  ctx.fillStyle = "#86e5bd";
  ctx.fillText(
    `Time remaining ${state.challengeRemaining.toFixed(1)}s`,
    WORLD.width / 2,
    WORLD.height / 2 + 82
  );
}

function drawTutorial() {
  const panelX = 250;
  const panelY = 82;
  const panelWidth = 460;
  const panelHeight = 348;

  ctx.fillStyle = "rgba(8, 17, 31, 0.88)";
  roundedRect(ctx, panelX, panelY, panelWidth, panelHeight, 12);
  ctx.fill();
  ctx.strokeStyle = "rgba(101, 197, 216, 0.65)";
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.textAlign = "left";
  ctx.fillStyle = "#dff8ff";
  ctx.font = "700 24px monospace";
  ctx.fillText("LEVEL 1  -  SKY-WHALE DOCK", panelX + 22, panelY + 34);

  ctx.fillStyle = "#65c5d8";
  ctx.font = "700 15px monospace";
  ctx.fillText("HOW TO PLAY", panelX + 22, panelY + 66);
  ctx.fillStyle = "#dff8ff";
  ctx.font = "14px monospace";
  ctx.fillText("WASD / Arrow keys - Move", panelX + 22, panelY + 92);
  ctx.fillText("Q / E - Rotate Prism Assembly A", panelX + 22, panelY + 116);
  ctx.fillText("R / T - Rotate Prism Assembly B", panelX + 22, panelY + 140);
  ctx.fillText("F - Activate timed shield", panelX + 22, panelY + 164);
  ctx.fillText("P - Pause / Resume", panelX + 22, panelY + 188);
  ctx.fillText("Mouse drag - Select and aim a prism", panelX + 22, panelY + 212);

  ctx.fillStyle = "#f2c94c";
  ctx.font = "700 15px monospace";
  ctx.fillText("LEVEL OBJECTIVE", panelX + 22, panelY + 244);
  ctx.fillStyle = "#dff8ff";
  ctx.font = "13px monospace";
  ctx.fillText("Escort all six tokens through the safe corridors.", panelX + 22, panelY + 268);
  ctx.fillText("Align the three prism targets, then reach the gold exit.", panelX + 22, panelY + 292);

  ctx.fillStyle = "#ff9a82";
  ctx.fillText("Avoid sentries, red ledges, falling debris and cable snaps.", panelX + 22, panelY + 316);

  ctx.fillStyle = "#f2c94c";
  ctx.font = "700 14px monospace";
  ctx.fillText("PRESS START, ENTER, OR SPACE", panelX + 22, panelY + 340);
}

function drawExitBeacon() {
  const pulse = 6 + Math.sin(state.elapsed * 3) * 3;
  ctx.save();
  ctx.strokeStyle = "rgba(242, 201, 76, 0.65)";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(exitBeacon.x, exitBeacon.y, exitBeacon.radius + pulse, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = "#f2c94c";
  ctx.beginPath();
  ctx.arc(exitBeacon.x, exitBeacon.y, 13, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#08111f";
  ctx.beginPath();
  ctx.arc(exitBeacon.x, exitBeacon.y, 5, 0, Math.PI * 2);
  ctx.fill();

  ctx.textAlign = "center";
  ctx.fillStyle = "#ffe6a3";
  ctx.font = "12px monospace";
  ctx.fillText("EXIT", exitBeacon.x, exitBeacon.y - exitBeacon.radius - 8);
  ctx.restore();
}

function drawPeriscopeTargets() {
  periscopeTargets.forEach((target) => {
    const pulse = 5 + Math.sin(state.elapsed * 4 + target.x) * 3;
    ctx.save();
    ctx.strokeStyle = target.active
      ? "rgba(134, 229, 189, 0.95)"
      : "rgba(242, 201, 76, 0.82)";
    ctx.fillStyle = target.active
      ? "rgba(134, 229, 189, 0.22)"
      : "rgba(242, 201, 76, 0.12)";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(target.x, target.y, target.radius + pulse, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = target.active ? "#86e5bd" : "#f2c94c";
    ctx.beginPath();
    ctx.arc(target.x, target.y, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.textAlign = "center";
    ctx.font = "11px monospace";
    const requirement = target.assembly !== null
      ? `${target.assembly === 0 ? "A" : "B"} ${target.requiredAngle > 0 ? "+" : "-"}`
      : "A/B JOIN";
    ctx.fillText(
      target.active ? "SET" : requirement,
      target.x,
      target.y - target.radius - 10
    );
    ctx.restore();
  });
}

function render() {
  drawBackground();
  drawHudFrame();
  ctx.save();
  ctx.textAlign = "right";
  ctx.fillStyle = "rgba(185, 225, 232, 0.72)";
  ctx.font = "13px monospace";
  ctx.fillText("UPPER ROUTE", WORLD.width - 20, 28);
  ctx.fillStyle = "rgba(239, 181, 157, 0.72)";
  ctx.fillText("LOWER ROUTE", WORLD.width - 20, WORLD.height - 18);
  ctx.restore();

  for (const platform of platforms) {
    drawPlatform(platform);
  }
  drawDockConnections();
  drawSafeCorridors();
  drawWindGusts();
  drawWindTokens();
  drawFallingHazards();
  drawSentryZones();
  drawRouteHazards();
  for (const winch of winches) {
    drawWinchTether(winch);
    drawAssemblyTethers(winch);
  }
  drawExitBeacon();
  drawPeriscopeTargets();
  drawPrismBeams();
  for (let index = 0; index < prismStalks.length; index++) {
    drawPrismStalk(prismStalks[index], index);
  }
  drawPlayer();
  drawPlayerShield();

  ctx.fillStyle = "#dff8ff";
  ctx.font = "16px monospace";
  ctx.textAlign = "left";
  ctx.fillText(`TIME ${state.elapsed.toFixed(1)}s`, 16, 28);
  ctx.fillStyle = state.challengeRemaining < 20 ? "#ff9a82" : "#dff8ff";
  ctx.fillText(`CHALLENGE ${state.challengeRemaining.toFixed(1)}s`, WORLD.width - 180, 28);
  ctx.fillStyle = "#b4dbe1";
  ctx.font = "14px monospace";
  ctx.fillText("A: Q/E  B: R/T  |  MOUSE DRAG", 16, 50);
  const gustActive = isWindGustActive();
  const nextGustStart = getNextWindGustStart();
  ctx.fillStyle = gustActive ? "#e6f7f3" : "#a8c8d0";
  ctx.fillText(
    gustActive
      ? `HIGH GUST ${Math.round(windGust.currentStrength)}`
      : nextGustStart === null
        ? "WIND CALM"
        : `NEXT GUST ${Math.max(0, nextGustStart - state.elapsed).toFixed(1)}s`,
    16,
    158
  );
  ctx.fillStyle = "#f6df8c";
  ctx.fillText(`ESCORTED TOKENS ${state.escortedTokens}/${windTokens.length}`, 16, 176);
  const targetsSet = periscopeTargets.filter((target) => target.active).length;
  ctx.fillStyle = targetsSet === periscopeTargets.length ? "#86e5bd" : "#f2c94c";
  ctx.fillText(`PERISCOPE TARGETS ${targetsSet}/${periscopeTargets.length}`, 16, 230);
  const ledge = getPlayerLedge(state.player);
  ctx.fillStyle = ledge ? "#dff4ed" : "#9ab5bd";
  ctx.fillText(ledge ? "LEDGE CONTACT" : "AIRBORNE", 16, 194);
  if (state.shieldActive) {
    ctx.fillStyle = "#86e5d3";
    ctx.fillText(`SHIELD ${state.shieldTime.toFixed(1)}s`, 16, 212);
  } else if (state.shieldCooldown > 0) {
    ctx.fillStyle = "#f3b0a3";
    ctx.fillText(`SHIELD READY ${state.shieldCooldown.toFixed(1)}s`, 16, 212);
  } else {
    ctx.fillStyle = "#86e5d3";
    ctx.fillText("SHIELD READY [F]", 16, 212);
  }
  prismAssemblies.forEach((assembly, index) => {
    ctx.fillStyle = assembly.snapped
      ? "#ff8068"
      : assembly.tension > 70
        ? "#ffb46f"
        : "#86e5bd";
    ctx.fillText(
      `${assembly.name}: ${assembly.snapped ? `SNAPPED ${assembly.recoveryTime.toFixed(1)}s` : `CABLE ${Math.round(assembly.tension)}%`}`,
      16,
      116 + index * 18
    );
    const alignmentStatus =
      getAlignmentStatus().find((status) => status.assembly === index) ||
      getAlignmentStatus().find((status) => status.assembly === null);
    if (alignmentStatus) {
      ctx.fillStyle = alignmentStatus.aligned ? "#86e5bd" : "#b4dbe1";
      ctx.fillText(
        `  ERROR ${alignmentStatus.error.toFixed(3)} rad`,
        16,
        234 + index * 18
      );
    }
  });
  ctx.fillStyle = state.route === "upper" ? "#a5dce5" : "#e7b19d";
  ctx.fillText(`${state.route.toUpperCase()} ROUTE`, 16, 116);
  ctx.fillStyle = state.sentryDetected ? "#ff9a82" : "#86e5bd";
  ctx.fillText(
    state.sentryDetected ? "SENTRY ALERT" : "SAFE FROM SENTRY ZONES",
    16,
    72
  );
  if (state.prismBeamDetected) {
    ctx.fillStyle = "#a9ffe8";
    ctx.fillText("LIGHT BEAM CONTACT", 16, 94);
  }
  if (state.sentryOverlapCount > 1) {
    ctx.fillStyle = "#ff8068";
    ctx.fillText(`DANGER OVERLAP x${state.sentryOverlapCount}`, 16, 112);
  }

  if (state.mode === GAME_STATE.READY) {
    drawTutorial();
  } else if (state.mode === GAME_STATE.PAUSED) {
    drawOverlay("PAUSED", "Press P to resume");
  } else if (state.mode === GAME_STATE.GAME_OVER) {
    drawOverlay(
      state.loseReason || "GAME OVER",
      "Press Enter or Space to restart"
    );
    drawChallengeSummary();
  } else if (state.mode === GAME_STATE.COMPLETE) {
    drawOverlay("LEVEL COMPLETE", "Press Enter or Space to play again");
    drawChallengeSummary();
  }
  drawTransitionFade();
}

function gameLoop(timestamp) {
  if (!state.lastTime) {
    state.lastTime = timestamp;
  }

  const dt = Math.min((timestamp - state.lastTime) / 1000, 0.05);
  state.lastTime = timestamp;
  state.transitionTime = Math.max(0, state.transitionTime - dt);

  if (state.mode === GAME_STATE.RUNNING) {
    update(dt);
  }

  render();
  requestAnimationFrame(gameLoop);
}

window.addEventListener("keydown", (event) => {
  if (CONTROLLED_KEYS.has(event.code)) {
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
  if (event.code === "KeyF") {
    activateShield();
  }
  if (event.code === "KeyX") {
    setReady();
    state.mode = GAME_STATE.RUNNING;
    state.lastTime = performance.now();
    state.transitionTime = 0.6;
    playSound(280, 0.1, 0.04, "triangle");
  }
});

window.addEventListener("keyup", (event) => {
  keys.delete(event.code);
});

function canvasPointerPosition(event) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: (event.clientX - rect.left) * (canvas.width / rect.width),
    y: (event.clientY - rect.top) * (canvas.height / rect.height),
  };
}

function selectNearestPrism(x, y) {
  let nearestAssembly = selectedAssembly;
  let nearestDistance = Infinity;

  prismStalks.forEach((stalk, index) => {
    const topY = stalk.y - stalk.height;
    const distance = Math.hypot(x - stalk.x, y - topY);
    if (distance < nearestDistance) {
      nearestDistance = distance;
      nearestAssembly = stalk.assembly;
    }
  });

  if (nearestDistance < 110) {
    selectedAssembly = nearestAssembly;
  }
}

canvas.addEventListener("pointermove", (event) => {
  const position = canvasPointerPosition(event);
  pointer.x = position.x;
  pointer.y = position.y;
  pointer.inside = true;
  selectNearestPrism(position.x, position.y);

  if (draggingPrism) {
    const assemblyStalk = prismStalks.find((stalk) => stalk.assembly === selectedAssembly);
    const assembly = prismAssemblies[selectedAssembly];
    if (!assembly.snapped) {
      const offset = position.x - assemblyStalk.x;
      assembly.angle = clamp(
        offset / Math.max(assemblyStalk.height, 1),
        assembly.minAngle,
        assembly.maxAngle
      );
    }
  }
});

canvas.addEventListener("pointerdown", (event) => {
  const position = canvasPointerPosition(event);
  selectNearestPrism(position.x, position.y);
  pointer.inside = true;
  draggingPrism = true;
  canvas.setPointerCapture(event.pointerId);

  const assemblyStalk = prismStalks.find((stalk) => stalk.assembly === selectedAssembly);
  const assembly = prismAssemblies[selectedAssembly];
  if (!assembly.snapped) {
    assembly.angle = clamp(
      (position.x - assemblyStalk.x) / Math.max(assemblyStalk.height, 1),
      assembly.minAngle,
      assembly.maxAngle
    );
  }
});

canvas.addEventListener("pointerup", (event) => {
  draggingPrism = false;
  if (canvas.hasPointerCapture(event.pointerId)) {
    canvas.releasePointerCapture(event.pointerId);
  }
});

canvas.addEventListener("pointerleave", () => {
  pointer.inside = false;
  draggingPrism = false;
});

window.addEventListener("blur", () => {
  keys.clear();
  if (state.mode === GAME_STATE.RUNNING) {
    state.mode = GAME_STATE.PAUSED;
  }
});

const startButton = document.getElementById("startButton");
const pauseButton = document.getElementById("pauseButton");
const restartButton = document.getElementById("restartButton");
const soundButton = document.getElementById("soundButton");

startButton?.addEventListener("click", startGame);
pauseButton?.addEventListener("click", togglePause);
restartButton?.addEventListener("click", () => {
  setReady();
  state.mode = GAME_STATE.RUNNING;
  state.lastTime = performance.now();
  state.transitionTime = 0.6;
  playSound(280, 0.1, 0.04, "triangle");
});
soundButton?.addEventListener("click", () => {
  soundMuted = !soundMuted;
  soundButton.textContent = soundMuted ? "Sound: Off" : "Sound: On";
  soundButton.setAttribute("aria-pressed", String(soundMuted));
  if (!soundMuted) playSound(520, 0.08, 0.035, "triangle");
});

setReady();
requestAnimationFrame(gameLoop);
