const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");
ctx.imageSmoothingEnabled = false;

const statusText = document.getElementById("statusText");
const playerHpBar = document.getElementById("playerHpBar");
const enemyHpBar = document.getElementById("enemyHpBar");

const WORLD = {
  tile: 16,
  cols: 32,
  rows: 18,
};

const input = {
  left: false,
  right: false,
  up: false,
  down: false,
  light: false,
  heavy: false,
  jump: false,
  block: false,
};

const comboBuffer = [];
const comboWindowMs = 650;

const game = {
  mode: "explore",
  lastTime: 0,
  rivalsDefeated: 0,
  map: generateMap(),
  player: {
    x: 72,
    y: 96,
    w: 12,
    h: 14,
    speed: 80,
    dir: 1,
    hp: 100,
    maxHp: 100,
    vy: 0,
    onGround: true,
    blocking: false,
    attackCooldown: 0,
  },
  enemy: null,
  npcs: spawnNPCs(),
  particles: [],
};

function generateMap() {
  const data = [];
  for (let y = 0; y < WORLD.rows; y++) {
    const row = [];
    for (let x = 0; x < WORLD.cols; x++) {
      const border = x === 0 || y === 0 || x === WORLD.cols - 1 || y === WORLD.rows - 1;
      if (border) row.push(2);
      else if ((x + y) % 11 === 0) row.push(1);
      else row.push(0);
    }
    data.push(row);
  }
  for (let i = 10; i < 22; i++) {
    data[9][i] = 3;
  }
  return data;
}

function spawnNPCs() {
  const npcs = [];
  for (let i = 0; i < 6; i++) {
    npcs.push({
      x: 40 + i * 65,
      y: 35 + (i % 3) * 65,
      w: 12,
      h: 14,
      vibe: i % 2 ? "rival" : "wanderer",
      t: Math.random() * 10,
      alive: true,
    });
  }
  return npcs;
}

function startFight(npc) {
  game.mode = "fight";
  game.enemy = {
    x: 370,
    y: 230,
    w: 16,
    h: 20,
    hp: 100,
    maxHp: 100,
    attackCooldown: 0,
    blockChance: 0.18,
    phase: 0,
  };
  game.player.x = 120;
  game.player.y = 230;
  game.player.vy = 0;
  game.player.onGround = true;
  game.player.hp = Math.min(game.player.hp + 10, game.player.maxHp);
  statusText.textContent = "Fight! Use Light/Heavy, jump-ins, and block to outplay your rival.";
  npc.alive = false;
}

function update(dt) {
  if (game.mode === "explore") updateExplore(dt);
  else updateFight(dt);

  game.particles = game.particles.filter((p) => p.life > 0);
  game.particles.forEach((p) => {
    p.life -= dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
  });

  updateBars();
}

function updateExplore(dt) {
  const p = game.player;
  const dx = (Number(input.right) - Number(input.left)) * p.speed * dt;
  const dy = (Number(input.down) - Number(input.up)) * p.speed * dt;
  p.x = clamp(p.x + dx, 18, canvas.width - 24);
  p.y = clamp(p.y + dy, 18, canvas.height - 24);

  game.npcs.forEach((npc) => {
    if (!npc.alive) return;
    npc.t += dt;
    npc.x += Math.sin(npc.t) * 10 * dt;
    npc.y += Math.cos(npc.t * 1.4) * 8 * dt;
    npc.x = clamp(npc.x, 20, canvas.width - 20);
    npc.y = clamp(npc.y, 20, canvas.height - 20);

    const near = dist(p.x, p.y, npc.x, npc.y) < 20;
    if (near && (input.light || input.heavy) && npc.vibe === "rival") {
      startFight(npc);
    }
  });

  if (game.npcs.every((n) => !n.alive || n.vibe !== "rival")) {
    statusText.textContent = "You cleared every rival! Keep roaming; new challengers are coming...";
    if (Math.random() < 0.005) {
      game.npcs = spawnNPCs();
    }
  } else {
    statusText.textContent = "Roam around town. Attack near a rival (red shirt) to challenge them.";
  }
}

function updateFight(dt) {
  const p = game.player;
  const e = game.enemy;
  if (!e) return;

  p.attackCooldown = Math.max(0, p.attackCooldown - dt);
  e.attackCooldown = Math.max(0, e.attackCooldown - dt);

  const move = (Number(input.right) - Number(input.left)) * 140 * dt;
  p.x = clamp(p.x + move, 28, canvas.width - 28);
  p.dir = p.x <= e.x ? 1 : -1;

  if (input.jump && p.onGround) {
    p.vy = -240;
    p.onGround = false;
  }
  p.vy += 520 * dt;
  p.y += p.vy * dt;
  if (p.y >= 230) {
    p.y = 230;
    p.vy = 0;
    p.onGround = true;
  }

  p.blocking = input.block;

  if (input.light) doAttack("light");
  if (input.heavy) doAttack("heavy");

  e.phase += dt;
  const spacing = e.x - p.x;
  if (Math.abs(spacing) > 60) e.x += Math.sign(-spacing) * 55 * dt;
  else if (Math.random() < 0.009) e.x += (Math.random() > 0.5 ? 1 : -1) * 20;

  if (e.attackCooldown <= 0 && Math.abs(spacing) < 46 && Math.random() < 0.04) {
    enemyAttack();
    e.attackCooldown = 0.45 + Math.random() * 0.5;
  }

  if (e.hp <= 0) {
    game.mode = "explore";
    game.enemy = null;
    game.rivalsDefeated += 1;
    game.player.hp = Math.min(game.player.maxHp, game.player.hp + 20);
    statusText.textContent = `KO! Rivals beaten: ${game.rivalsDefeated}. Keep exploring for more fights.`;
    game.player.x = 120;
    game.player.y = 110;
  }

  if (p.hp <= 0) {
    p.hp = p.maxHp;
    game.mode = "explore";
    game.enemy = null;
    statusText.textContent = "You got knocked out! Train more combos and try another rival.";
    game.player.x = 78;
    game.player.y = 110;
  }
}

function doAttack(type) {
  const p = game.player;
  const e = game.enemy;
  if (!e || p.attackCooldown > 0) return;

  const inRange = Math.abs(e.x - p.x) < 42;
  if (!inRange) {
    p.attackCooldown = 0.12;
    return;
  }

  const now = performance.now();
  comboBuffer.push({ key: type, t: now });
  while (comboBuffer.length && now - comboBuffer[0].t > comboWindowMs) comboBuffer.shift();

  let dmg = type === "light" ? 8 : 14;
  let comboName = "";

  if (isCombo(["light", "light", "heavy"])) {
    dmg = 30;
    comboName = "FLASH FIST";
    shake(12);
  } else if (isCombo(["jump", "heavy"])) {
    dmg = 24;
    comboName = "SKY BREAKER";
    shake(8);
  }

  if (Math.random() < e.blockChance) {
    dmg = Math.floor(dmg * 0.35);
    spawnText(e.x, e.y - 28, "BLOCK");
  }

  e.hp = clamp(e.hp - dmg, 0, e.maxHp);
  p.attackCooldown = type === "light" ? 0.18 : 0.32;

  burst(e.x, e.y - 8, type === "light" ? "#7cf0ff" : "#ff986e", 8);
  spawnText(e.x, e.y - 36, `-${dmg}`);
  if (comboName) spawnText(p.x + 8, p.y - 40, comboName, "#ffe27a");
}

function enemyAttack() {
  const p = game.player;
  const e = game.enemy;
  if (!e) return;
  let dmg = 7 + Math.floor(Math.random() * 7);
  if (p.blocking) {
    dmg = Math.floor(dmg * 0.4);
    spawnText(p.x, p.y - 30, "GUARD", "#98f6a5");
  }
  p.hp = clamp(p.hp - dmg, 0, p.maxHp);
  burst(p.x, p.y - 8, "#ff5d5d", 7);
  spawnText(p.x, p.y - 36, `-${dmg}`, "#ffb3b3");
}

function isCombo(pattern) {
  if (comboBuffer.length < pattern.length) return false;
  for (let i = 0; i < pattern.length; i++) {
    const idx = comboBuffer.length - pattern.length + i;
    if (comboBuffer[idx].key !== pattern[i]) return false;
  }
  comboBuffer.length = 0;
  return true;
}

function updateBars() {
  playerHpBar.style.width = `${(game.player.hp / game.player.maxHp) * 100}%`;
  const enemyHp = game.enemy ? game.enemy.hp : 0;
  const enemyMax = game.enemy ? game.enemy.maxHp : 100;
  enemyHpBar.style.width = `${(enemyHp / enemyMax) * 100}%`;
  enemyHpBar.style.background = game.enemy ? "linear-gradient(90deg, #ff6565, #ff927a)" : "#4e5963";
}

let shakeMs = 0;
function shake(ms) { shakeMs = Math.max(shakeMs, ms); }

function render() {
  ctx.save();
  if (shakeMs > 0) {
    const x = (Math.random() - 0.5) * 4;
    const y = (Math.random() - 0.5) * 4;
    ctx.translate(x, y);
    shakeMs -= 1;
  }

  drawBackground();
  if (game.mode === "explore") drawExplore();
  else drawFight();
  drawParticles();

  ctx.restore();
}

function drawBackground() {
  for (let y = 0; y < WORLD.rows; y++) {
    for (let x = 0; x < WORLD.cols; x++) {
      const t = game.map[y][x];
      if (t === 0) ctx.fillStyle = "#3f8a47";
      else if (t === 1) ctx.fillStyle = "#2f6d35";
      else if (t === 2) ctx.fillStyle = "#4f6274";
      else ctx.fillStyle = "#ad8f5c";
      ctx.fillRect(x * WORLD.tile, y * WORLD.tile, WORLD.tile, WORLD.tile);
    }
  }
}

function drawExplore() {
  game.npcs.forEach((n) => {
    if (!n.alive) return;
    drawCharacter(n.x, n.y, n.vibe === "rival" ? "#de4f58" : "#7ca6d8");
  });
  drawCharacter(game.player.x, game.player.y, "#f8df6c");

  ctx.fillStyle = "rgba(0,0,0,0.35)";
  ctx.fillRect(8, canvas.height - 30, canvas.width - 16, 20);
  ctx.fillStyle = "#fff";
  ctx.font = "10px Courier New";
  ctx.fillText("Find red-shirt rivals and tap Light/Heavy nearby to start a fight.", 14, canvas.height - 16);
}

function drawFight() {
  ctx.fillStyle = "rgba(12,16,24,0.5)";
  ctx.fillRect(0, 182, canvas.width, 106);

  if (game.enemy) drawFighter(game.enemy.x, game.enemy.y, "#de4f58", -1);
  drawFighter(game.player.x, game.player.y, "#f8df6c", game.player.dir);

  ctx.fillStyle = "#fff";
  ctx.font = "10px Courier New";
  ctx.fillText("Battle mode: move, attack, jump-in, and block.", 10, 14);
}

function drawCharacter(x, y, color) {
  const px = Math.round(x);
  const py = Math.round(y);
  ctx.fillStyle = "#1c252d";
  ctx.fillRect(px - 6, py - 4, 12, 14);
  ctx.fillStyle = color;
  ctx.fillRect(px - 5, py - 10, 10, 8);
  ctx.fillStyle = "#101215";
  ctx.fillRect(px - 2, py - 7, 2, 2);
  ctx.fillRect(px + 1, py - 7, 2, 2);
}

function drawFighter(x, y, color, dir) {
  const px = Math.round(x);
  const py = Math.round(y);
  ctx.fillStyle = "#1f2631";
  ctx.fillRect(px - 8, py - 10, 16, 20);
  ctx.fillStyle = color;
  ctx.fillRect(px - 6, py - 20, 12, 10);
  ctx.fillStyle = "#0f0f0f";
  ctx.fillRect(px + (dir > 0 ? 1 : -3), py - 16, 2, 2);
}

function drawParticles() {
  game.particles.forEach((p) => {
    ctx.fillStyle = p.c;
    if (p.kind === "text") {
      ctx.font = "bold 10px Courier New";
      ctx.fillText(p.text, p.x, p.y);
    } else {
      ctx.fillRect(p.x, p.y, 2, 2);
    }
  });
}

function burst(x, y, color, count) {
  for (let i = 0; i < count; i++) {
    const a = (Math.PI * 2 * i) / count;
    game.particles.push({
      kind: "dot",
      x,
      y,
      vx: Math.cos(a) * (20 + Math.random() * 34),
      vy: Math.sin(a) * (20 + Math.random() * 34),
      life: 0.32,
      c: color,
    });
  }
}

function spawnText(x, y, text, c = "#ffffff") {
  game.particles.push({
    kind: "text",
    x,
    y,
    vx: -3 + Math.random() * 6,
    vy: -20,
    life: 0.55,
    c,
    text,
  });
}

function clamp(n, min, max) {
  return Math.max(min, Math.min(max, n));
}

function dist(x1, y1, x2, y2) {
  return Math.hypot(x1 - x2, y1 - y2);
}

function loop(ts) {
  if (!game.lastTime) game.lastTime = ts;
  const dt = Math.min(0.033, (ts - game.lastTime) / 1000);
  game.lastTime = ts;

  update(dt);
  render();
  requestAnimationFrame(loop);
}

const keyMap = {
  ArrowLeft: "left",
  ArrowRight: "right",
  ArrowUp: "up",
  ArrowDown: "down",
  a: "left",
  d: "right",
  w: "up",
  s: "down",
  j: "light",
  k: "heavy",
  l: "jump",
  i: "block",
};

window.addEventListener("keydown", (e) => {
  const k = keyMap[e.key];
  if (k) {
    input[k] = true;
    if (k === "jump") {
      comboBuffer.push({ key: "jump", t: performance.now() });
    }
    e.preventDefault();
  }
});
window.addEventListener("keyup", (e) => {
  const k = keyMap[e.key];
  if (k) {
    input[k] = false;
    e.preventDefault();
  }
});

function bindTouchButton(btn) {
  const action = btn.dataset.act;
  const set = (v) => {
    input[action] = v;
    btn.classList.toggle("active", v);
    if (action === "jump" && v) {
      comboBuffer.push({ key: "jump", t: performance.now() });
    }
  };

  btn.addEventListener("touchstart", (e) => {
    e.preventDefault();
    set(true);
  }, { passive: false });

  btn.addEventListener("touchend", (e) => {
    e.preventDefault();
    set(false);
  }, { passive: false });

  btn.addEventListener("mousedown", () => set(true));
  btn.addEventListener("mouseup", () => set(false));
  btn.addEventListener("mouseleave", () => set(false));
}

document.querySelectorAll("button[data-act]").forEach(bindTouchButton);

updateBars();
requestAnimationFrame(loop);
