const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const path = require('path');

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  cors: { origin: '*' }
});

app.use(express.static(path.join(__dirname, 'public')));

app.get('/health', (_req, res) => {
  res.status(200).json({ status: 'ok', activeArenas: arenas.size });
});

const PORT = process.env.PORT || 3000;

// 4:4 벨트스크롤 난투극 아레나 상수 (상하 이동 공간 대폭 확장)
const ARENA_WIDTH = 1400;
const Z_MIN = 250;
const Z_MAX = 575;
const GRAVITY = 0.78;
const TICK_RATE = 30;
const ROUND_SECONDS = 150;
const TARGET_KILLS = 30;
const TEAM_SIZE = 4;

const HERO_STATS = {
  ironman: { name: '아이언맨', maxHp: 120, speed: 8.4, jumpPower: 15.2, attackCooldown: 11, skillCooldown: 165, accent: '#ffb703' },
  captain: { name: '캡틴 아메리카', maxHp: 155, speed: 7.9, jumpPower: 14.8, attackCooldown: 13, skillCooldown: 180, accent: '#e63946' },
  thor: { name: '토르', maxHp: 145, speed: 7.7, jumpPower: 14.8, attackCooldown: 14, skillCooldown: 180, accent: '#90e0ef' },
  spiderman: { name: '스파이더맨', maxHp: 115, speed: 9.6, jumpPower: 16.5, attackCooldown: 10, skillCooldown: 150, accent: '#ef233c' },
  cyclops: { name: '사이클롭스', maxHp: 125, speed: 8.0, jumpPower: 14.8, attackCooldown: 12, skillCooldown: 170, accent: '#ef4444' },
  loki: { name: '로키', maxHp: 130, speed: 8.2, jumpPower: 15.2, attackCooldown: 12, skillCooldown: 175, accent: '#facc15' },
  mystique: { name: '미스틱', maxHp: 115, speed: 9.3, jumpPower: 16.0, attackCooldown: 10, skillCooldown: 155, accent: '#f8fafc' },
  invisible: { name: '인비저블 우먼', maxHp: 125, speed: 8.3, jumpPower: 15.2, attackCooldown: 12, skillCooldown: 170, accent: '#bae6fd' }
};

const HERO_KEYS = Object.keys(HERO_STATS);
const BLUE_BOT_NAMES = ['블루봇-1', '블루봇-2', '블루봇-3', '블루봇-4'];
const RED_BOT_NAMES = ['둠봇-1', '둠봇-2', '둠봇-3', '둠봇-4'];

const arenas = new Map();

function isValidFourDigits(val) {
  return typeof val === 'string' && /^\d{4}$/.test(val);
}

function teamSpawnX(team) {
  return team === 'blue'
    ? 90 + Math.floor(Math.random() * 260)
    : ARENA_WIDTH - 350 + Math.floor(Math.random() * 260);
}

function randomSpawnZ() {
  return Z_MIN + 20 + Math.floor(Math.random() * (Z_MAX - Z_MIN - 40));
}

function createFighter(id, nickname, heroKey, team, isBot = false) {
  const stats = HERO_STATS[heroKey] || HERO_STATS.ironman;
  return {
    id,
    nickname: (nickname || '영웅').slice(0, 12),
    hero: heroKey,
    heroConfirmed: Boolean(heroKey),
    team,
    isBot,
    x: teamSpawnX(team),
    z: randomSpawnZ(),
    airY: 0,
    vx: 0,
    vz: 0,
    vy: 0,
    facing: team === 'blue' ? 1 : -1,
    hp: stats.maxHp,
    maxHp: stats.maxHp,
    attackCd: 0,
    attackAnim: 0,
    skillCd: 0,
    skillAnim: 0,
    dashCd: 0,
    slideTimer: 0,
    hitFlashTimer: 0,
    hitStunTimer: 0,
    meleeStep: 0,
    meleeWindow: 0,
    comboCount: 0,
    comboTimer: 0,
    invulnTimer: 45,
    shieldTimer: 0,
    slowTimer: 0,
    jumpsLeft: 2,
    respawnTimer: 0,
    kills: 0,
    deaths: 0,
    score: 0,
    input: { left: false, right: false, up: false, down: false, jump: false, attack: false, skill: false, dash: false },
    prevJump: false
  };
}

function createArena(password) {
  return {
    id: password,
    status: 'playing',
    fighters: new Map(),
    projectiles: [],
    effects: [],
    blueKills: 0,
    redKills: 0,
    timeTicks: ROUND_SECONDS * TICK_RATE,
    tickCount: 0,
    nextEntityId: 1
  };
}

let nextArenaSeq = 1;

function findArenaAndTeam(password) {
  // 1. 같은 비번을 입력한 유저가 있는 아레나 우선 탐색 -> 같은 편에 배정
  for (const arena of arenas.values()) {
    const humans = Array.from(arena.fighters.values()).filter((f) => !f.isBot);
    const samePassUser = humans.find((f) => f.password === password);
    if (samePassUser) {
      const sameTeamCount = humans.filter((f) => f.team === samePassUser.team).length;
      if (sameTeamCount < TEAM_SIZE) {
        return { arena, team: samePassUser.team };
      }
    }
  }

  // 2. 전혀 다른 비번인 경우 -> 열린 아레나 중 인원수가 적은 팀에 무작위/균형 배분
  for (const arena of arenas.values()) {
    const humans = Array.from(arena.fighters.values()).filter((f) => !f.isBot);
    if (humans.length < TEAM_SIZE * 2) {
      const blueCount = humans.filter((f) => f.team === 'blue').length;
      const redCount = humans.filter((f) => f.team === 'red').length;
      let team;
      if (blueCount < redCount) team = 'blue';
      else if (redCount < blueCount) team = 'red';
      else team = Math.random() < 0.5 ? 'blue' : 'red';
      return { arena, team };
    }
  }

  // 3. 새 아레나 생성
  const arenaId = `arena_${nextArenaSeq++}`;
  const arena = createArena(arenaId);
  arenas.set(arenaId, arena);
  const team = Math.random() < 0.5 ? 'blue' : 'red';
  return { arena, team };
}

function syncTeamBots(arena, team, targetSize) {
  const members = Array.from(arena.fighters.values()).filter((f) => f.team === team);
  const humans = members.filter((f) => !f.isBot && f.heroConfirmed);
  const bots = members.filter((f) => f.isBot);
  const neededBots = Math.max(0, targetSize - humans.length);

  if (bots.length < neededBots) {
    const names = team === 'blue' ? BLUE_BOT_NAMES : RED_BOT_NAMES;
    for (let i = bots.length; i < neededBots; i++) {
      const botId = `bot_${team}_${arena.nextEntityId++}`;
      const hero = HERO_KEYS[Math.floor(Math.random() * HERO_KEYS.length)];
      const bot = createFighter(botId, names[i % names.length], hero, team, true);
      arena.fighters.set(botId, bot);
    }
  } else if (bots.length > neededBots) {
    const removeCount = bots.length - neededBots;
    for (let i = 0; i < removeCount; i++) {
      arena.fighters.delete(bots[i].id);
    }
  }
}

// 봇은 양 팀의 인원수를 동수(1:1, 2:2, 3:3, 4:4)로 맞추는 용도로만 투입
function syncAllBots(arena) {
  const confirmedHumans = Array.from(arena.fighters.values()).filter((f) => !f.isBot && f.heroConfirmed);
  if (confirmedHumans.length === 0) {
    for (const [id, f] of arena.fighters.entries()) {
      if (f.isBot) arena.fighters.delete(id);
    }
    return;
  }
  const blueHumans = confirmedHumans.filter((f) => f.team === 'blue').length;
  const redHumans = confirmedHumans.filter((f) => f.team === 'red').length;
  const targetSize = Math.min(TEAM_SIZE, Math.max(blueHumans, redHumans));

  syncTeamBots(arena, 'blue', targetSize);
  syncTeamBots(arena, 'red', targetSize);
}

function resetArenaRound(arena) {
  arena.status = 'playing';
  arena.projectiles = [];
  arena.effects = [{ type: 'banner', text: `팀 난투극 시작! 먼저 ${TARGET_KILLS}킬을 달성하는 팀이 승리!` }];
  arena.blueKills = 0;
  arena.redKills = 0;
  arena.timeTicks = ROUND_SECONDS * TICK_RATE;
  arena.tickCount = 0;

  for (const f of arena.fighters.values()) {
    const stats = HERO_STATS[f.hero] || HERO_STATS.ironman;
    f.x = teamSpawnX(f.team);
    f.z = randomSpawnZ();
    f.airY = 0;
    f.vx = 0;
    f.vz = 0;
    f.vy = 0;
    f.facing = f.team === 'blue' ? 1 : -1;
    f.hp = stats.maxHp;
    f.maxHp = stats.maxHp;
    f.attackCd = 0;
    f.attackAnim = 0;
    f.skillCd = 0;
    f.skillAnim = 0;
    f.dashCd = 0;
    f.slideTimer = 0;
    f.hitFlashTimer = 0;
    f.hitStunTimer = 0;
    f.meleeStep = 0;
    f.meleeWindow = 0;
    f.comboCount = 0;
    f.comboTimer = 0;
    f.invulnTimer = 45;
    f.shieldTimer = 0;
    f.slowTimer = 0;
    f.respawnTimer = 0;
    f.kills = 0;
    f.deaths = 0;
    f.score = 0;
  }
  syncAllBots(arena);
}

function damageFighter(arena, target, amount, attacker, opts = {}) {
  if (target.respawnTimer > 0 || target.invulnTimer > 0 || target.shieldTimer > 0) return;
  if (attacker && attacker.team === target.team) return;

  const { knockback = 5.5, launchY = 0, heavy = false, dir = 0 } = opts;
  const pushDir = dir || (attacker ? (target.x >= attacker.x ? 1 : -1) : -target.facing);

  target.hp = Math.max(0, target.hp - amount);
  target.invulnTimer = heavy ? 11 : 5;
  target.hitFlashTimer = heavy ? 8 : 5;
  target.hitStunTimer = heavy ? 8 : 3;
  target.vx = pushDir * knockback;
  if (launchY < 0 && target.airY >= -12) {
    target.vy = launchY;
  }

  let combo = 1;
  if (attacker) {
    attacker.score += amount;
    attacker.comboCount = attacker.comboTimer > 0 ? attacker.comboCount + 1 : 1;
    attacker.comboTimer = 55;
    combo = attacker.comboCount;
  }

  const killed = target.hp <= 0;
  arena.effects.push({
    type: 'hit_impact',
    x: target.x,
    y: target.z + target.airY - 48,
    value: amount,
    attackerId: attacker ? attacker.id : null,
    hero: attacker ? attacker.hero : 'ironman',
    heavy: heavy || killed,
    killed,
    combo,
    facing: pushDir
  });

  if (killed) {
    target.deaths += 1;
    target.respawnTimer = 3 * TICK_RATE;
    if (attacker) {
      attacker.kills += 1;
      attacker.score += 100;
      if (attacker.team === 'blue') arena.blueKills += 1;
      else arena.redKills += 1;
      arena.effects.push({
        type: 'banner',
        text: `${attacker.nickname}님이 ${target.nickname}님을 처치! (블루 ${arena.blueKills} : ${arena.redKills} 레드)`
      });
    }
    arena.effects.push({ type: 'explosion', x: target.x, y: target.z + target.airY - 30, color: '#ff9f1c' });
  }
}

function updateBotAI(bot, activeFighters, tickCount) {
  const others = activeFighters.filter((o) => o.team !== bot.team && o.respawnTimer === 0);
  if (others.length === 0) {
    bot.input = { left: false, right: false, up: false, down: false, jump: false, attack: false, skill: false, dash: false };
    return;
  }
  let target = others[0];
  let minDist = Math.hypot(target.x - bot.x, target.z - bot.z);
  for (const o of others) {
    const d = Math.hypot(o.x - bot.x, o.z - bot.z);
    if (d < minDist) {
      minDist = d;
      target = o;
    }
  }
  const dx = target.x - bot.x;
  const dz = target.z - bot.z;
  const prefDist = bot.hero === 'thor' ? 55 : 220;

  bot.input.left = dx < -prefDist;
  bot.input.right = dx > prefDist;
  bot.input.up = dz < -18;
  bot.input.down = dz > 18;
  bot.facing = dx >= 0 ? 1 : -1;

  const sameLane = Math.abs(dz) < 38;
  bot.input.attack = sameLane && Math.abs(dx) < 420 && tickCount % 18 === 0;
  bot.input.skill = sameLane && Math.abs(dx) < 280 && bot.skillCd <= 0 && tickCount % 45 === 0;
  bot.input.jump = tickCount % 110 === 0;
  bot.input.dash = Math.abs(dx) < 85 && tickCount % 80 === 0;
}

function finishRound(arena, activeFighters, reason) {
  arena.status = 'finished';
  let winnerTeam = 'draw';
  if (arena.blueKills > arena.redKills) winnerTeam = 'blue';
  else if (arena.redKills > arena.blueKills) winnerTeam = 'red';

  const leaderboard = activeFighters
    .map((f) => ({
      id: f.id,
      nickname: f.nickname,
      hero: f.hero,
      team: f.team,
      isBot: f.isBot,
      kills: f.kills,
      deaths: f.deaths,
      score: f.score
    }))
    .sort((a, b) => b.score - a.score || b.kills - a.kills);

  io.to(arena.id).emit('brawl_over', {
    leaderboard,
    reason,
    winnerTeam,
    blueKills: arena.blueKills,
    redKills: arena.redKills
  });
}

function updateArena(arena) {
  if (arena.status !== 'playing') return;
  arena.tickCount++;
  arena.timeTicks--;

  const activeFighters = Array.from(arena.fighters.values()).filter((f) => f.heroConfirmed);
  if (activeFighters.length === 0) return;

  // 어느 쪽이든 30킬(데스 톨 30) 도달 시 즉시 종료
  if (arena.blueKills >= TARGET_KILLS || arena.redKills >= TARGET_KILLS) {
    const winLabel = arena.blueKills >= TARGET_KILLS ? '블루팀' : '레드팀';
    finishRound(arena, activeFighters, `${winLabel} ${TARGET_KILLS}킬 달성!`);
    return;
  }
  if (arena.timeTicks <= 0) {
    finishRound(arena, activeFighters, '제한 시간 종료!');
    return;
  }

  for (const p of activeFighters) {
    if (p.respawnTimer > 0) {
      p.respawnTimer--;
      if (p.respawnTimer === 0) {
        p.x = teamSpawnX(p.team);
        p.z = randomSpawnZ();
        p.airY = 0;
        p.vx = 0;
        p.vz = 0;
        p.vy = 0;
        p.hp = p.maxHp;
        p.invulnTimer = 45;
      }
      continue;
    }

    if (p.isBot) updateBotAI(p, activeFighters, arena.tickCount);

    const stats = HERO_STATS[p.hero] || HERO_STATS.ironman;
    if (p.attackCd > 0) p.attackCd--;
    if (p.attackAnim > 0) p.attackAnim--;
    if (p.skillCd > 0) p.skillCd--;
    if (p.skillAnim > 0) p.skillAnim--;
    if (p.dashCd > 0) p.dashCd--;
    if (p.slideTimer > 0) p.slideTimer--;
    if (p.hitFlashTimer > 0) p.hitFlashTimer--;
    if (p.hitStunTimer > 0) p.hitStunTimer--;
    if (p.meleeWindow > 0) {
      p.meleeWindow--;
      if (p.meleeWindow === 0) p.meleeStep = 0;
    }
    if (p.comboTimer > 0) {
      p.comboTimer--;
      if (p.comboTimer === 0) p.comboCount = 0;
    }
    if (p.invulnTimer > 0) p.invulnTimer--;
    if (p.shieldTimer > 0) p.shieldTimer--;
    if (p.slowTimer > 0) p.slowTimer--;

    const speedFactor = p.slowTimer > 0 ? 0.45 : 1;
    let moveX = 0;
    let moveZ = 0;
    if (p.input.left) {
      moveX -= stats.speed * speedFactor;
      p.facing = -1;
    }
    if (p.input.right) {
      moveX += stats.speed * speedFactor;
      p.facing = 1;
    }
    if (p.input.up) moveZ -= stats.speed * 0.82 * speedFactor;
    if (p.input.down) moveZ += stats.speed * 0.82 * speedFactor;

    // 방향키 + L(대시) -> 무적 슬라이딩 회피
    if (p.input.dash && p.dashCd <= 0) {
      let sx = 0;
      let sz = 0;
      if (p.input.left) sx -= 1;
      if (p.input.right) sx += 1;
      if (p.input.up) sz -= 0.7;
      if (p.input.down) sz += 0.7;
      if (sx === 0 && sz === 0) sx = p.facing;
      const len = Math.hypot(sx, sz) || 1;
      p.vx = (sx / len) * 20;
      p.vz = (sz / len) * 12;
      if (sx !== 0) p.facing = sx > 0 ? 1 : -1;
      p.dashCd = 28;
      p.slideTimer = 14;
      p.invulnTimer = Math.max(p.invulnTimer, 18);
      arena.effects.push({ type: 'slide', x: p.x, y: p.z + p.airY - 12, facing: p.facing, color: stats.accent });
    }

    if (p.slideTimer > 0 || p.hitStunTimer > 0) {
      p.vx *= 0.88;
      p.vz *= 0.88;
    } else {
      p.vx = p.vx * 0.45 + moveX * 0.55;
      if (Math.abs(moveX) > 0 && Math.abs(p.vx) < stats.speed) p.vx = moveX;
      p.vz = moveZ;
    }

    const maxJumps = p.hero === 'spiderman' || p.hero === 'ironman' || p.hero === 'mystique' ? 2 : 1;
    if (p.input.jump && !p.prevJump && p.jumpsLeft > 0) {
      p.vy = -stats.jumpPower;
      p.jumpsLeft--;
    }
    p.prevJump = p.input.jump;

    if (p.hero === 'ironman' && p.input.jump && p.vy > 1.5) p.vy = 1.5;

    p.vy += GRAVITY;
    p.x += p.vx;
    p.z += p.vz;
    p.airY += p.vy;

    if (p.airY >= 0) {
      p.airY = 0;
      p.vy = 0;
      p.jumpsLeft = maxJumps;
    }

    p.x = Math.max(35, Math.min(ARENA_WIDTH - 35, p.x));
    p.z = Math.max(Z_MIN, Math.min(Z_MAX, p.z));

    const allies = activeFighters.filter((a) => a.team === p.team && a.respawnTimer === 0);
    const opponents = activeFighters.filter((o) => o.team !== p.team && o.respawnTimer === 0);

    if (p.input.attack && p.attackCd <= 0 && p.hitStunTimer === 0) {
      const projY = p.z + p.airY - 40;
      const meleeTargets = opponents.filter((o) => {
        const dx = (o.x - p.x) * p.facing;
        return dx > -18 && dx < 84 && Math.abs(o.z - p.z) < 46 && Math.abs(o.airY - p.airY) < 55;
      });

      if (meleeTargets.length > 0) {
        // 근접 시 벨트스크롤 3연타 격투 콤보 발동 (1타 잽 -> 2타 훅 -> 3타 스매시 어퍼컷 피니시!)
        p.meleeStep = p.meleeWindow > 0 ? (p.meleeStep % 3) + 1 : 1;
        p.meleeWindow = 24;
        p.attackAnim = 10;

        const isFinisher = p.meleeStep === 3;
        p.attackCd = isFinisher ? 14 : p.meleeStep === 2 ? 8 : 7;
        p.vx = p.facing * (isFinisher ? 9 : 5);

        const dmg = isFinisher ? 34 : p.meleeStep === 2 ? 20 : 16;
        const kb = isFinisher ? 16 : p.meleeStep === 2 ? 6.5 : 4;
        const launchY = isFinisher ? -8.5 : 0;

        arena.effects.push({
          type: 'melee_swing',
          x: p.x + p.facing * 36,
          y: projY,
          facing: p.facing,
          step: p.meleeStep,
          hero: p.hero
        });

        for (const mt of meleeTargets) {
          damageFighter(arena, mt, dmg, p, { knockback: kb, launchY, heavy: isFinisher, dir: p.facing });
        }
      } else {
        // 원거리 시 영웅별 고유 무기 발사
        p.attackCd = stats.attackCooldown;
        p.attackAnim = 10;
        if (p.hero === 'ironman') {
          [-6, 6].forEach((offsetY) => {
            arena.projectiles.push({ id: arena.nextEntityId++, ownerId: p.id, team: p.team, z: p.z, kind: 'repulsor', x: p.x + p.facing * 24, y: projY + offsetY, vx: p.facing * 16, vy: 0, damage: 13, knockback: 5, life: 42, color: '#00f5d4' });
          });
        } else if (p.hero === 'captain') {
          arena.projectiles.push({ id: arena.nextEntityId++, ownerId: p.id, team: p.team, z: p.z, kind: 'shield', x: p.x + p.facing * 20, y: projY, vx: p.facing * 14, vy: 0, damage: 25, knockback: 11, heavy: true, pierce: true, boomerang: true, life: 36, color: '#e63946' });
        } else if (p.hero === 'thor') {
          arena.projectiles.push({ id: arena.nextEntityId++, ownerId: p.id, team: p.team, z: p.z, kind: 'hammer', x: p.x + p.facing * 24, y: projY, vx: p.facing * 14.5, vy: 0, damage: 28, knockback: 13, heavy: true, pierce: true, boomerang: true, life: 36, color: '#90e0ef' });
        } else if (p.hero === 'spiderman') {
          [0, 12].forEach((leadX, idx) => {
            arena.projectiles.push({ id: arena.nextEntityId++, ownerId: p.id, team: p.team, z: p.z, kind: 'web', x: p.x + p.facing * (20 + leadX), y: projY + (idx === 0 ? -3 : 3), vx: p.facing * 15, vy: 0, damage: 11, knockback: 3.5, slow: 60, life: 36, color: '#f8f9fa' });
          });
        } else if (p.hero === 'cyclops') {
          arena.projectiles.push({ id: arena.nextEntityId++, ownerId: p.id, team: p.team, z: p.z, kind: 'optic', x: p.x + p.facing * 22, y: p.z + p.airY - 56, vx: p.facing * 19, vy: 0, damage: 25, knockback: 11, heavy: true, life: 35, color: '#ff2a2a' });
        } else if (p.hero === 'loki') {
          [-1.2, 1.2].forEach((vzOff) => {
            arena.projectiles.push({ id: arena.nextEntityId++, ownerId: p.id, team: p.team, z: p.z, kind: 'magic_dagger', x: p.x + p.facing * 22, y: projY, vx: p.facing * 15, vy: 0, vz: vzOff, damage: 14, knockback: 5, life: 36, color: '#4ade80' });
          });
        } else if (p.hero === 'mystique') {
          [0, 14].forEach((leadX) => {
            arena.projectiles.push({ id: arena.nextEntityId++, ownerId: p.id, team: p.team, z: p.z, kind: 'bullet', x: p.x + p.facing * (22 + leadX), y: projY, vx: p.facing * 18, vy: 0, damage: 11, knockback: 4, life: 34, color: '#fbbf24' });
          });
        } else if (p.hero === 'invisible') {
          arena.projectiles.push({ id: arena.nextEntityId++, ownerId: p.id, team: p.team, z: p.z, kind: 'force_bolt', x: p.x + p.facing * 22, y: projY, vx: p.facing * 14, vy: 0, damage: 22, knockback: 9, pierce: true, life: 36, color: '#7dd3fc' });
        }
      }
    }

    if (p.input.skill && p.skillCd <= 0) {
      p.skillCd = stats.skillCooldown;
      p.skillAnim = 16;
      const skillY = p.z + p.airY - 40;
      if (p.hero === 'ironman') {
        // 유니빔 + 에너지 미사일 일제사격
        arena.effects.push({ type: 'unibeam', x: p.x, y: skillY, facing: p.facing });
        [-2.5, 2.5].forEach((vzOff) => {
          arena.projectiles.push({ id: arena.nextEntityId++, ownerId: p.id, team: p.team, z: p.z, kind: 'repulsor', x: p.x + p.facing * 20, y: skillY - 10, vx: p.facing * 16, vy: 0, vz: vzOff, damage: 22, life: 42, color: '#ffb703' });
        });
        for (const opp of opponents) {
          const dx = (opp.x - p.x) * p.facing;
          if (dx > -20 && dx < 550 && Math.abs(opp.z - p.z) < 55) {
            damageFighter(arena, opp, 42, p, { knockback: 14, launchY: -5, heavy: true, dir: p.facing });
          }
        }
      } else if (p.hero === 'captain') {
        // 방패 강타 충격파 & 아군 전체 비브라늄 방어막
        arena.effects.push({ type: 'shockwave', x: p.x, y: p.z + p.airY - 25, color: '#4ea8de' });
        for (const ally of allies) ally.shieldTimer = 85;
        for (const opp of opponents) {
          if (Math.hypot(opp.x - p.x, (opp.z - p.z) * 1.5) < 210) {
            damageFighter(arena, opp, 40, p, { knockback: 15, launchY: -7, heavy: true });
          }
        }
      } else if (p.hero === 'thor') {
        // 토르 필살기: 주변 적들의 머리 위로 천둥 벼락 연쇄 낙하!
        let struck = 0;
        for (const opp of opponents) {
          if (Math.hypot(opp.x - p.x, (opp.z - p.z) * 1.3) < 360) {
            arena.effects.push({ type: 'thunder', x: opp.x, y: opp.z + opp.airY });
            opp.slowTimer = 90;
            damageFighter(arena, opp, 50, p, { knockback: 12, launchY: -8, heavy: true });
            struck++;
          }
        }
        if (struck === 0) {
          arena.effects.push({ type: 'thunder', x: p.x + p.facing * 120, y: p.z });
        }
      } else if (p.hero === 'spiderman') {
        // 스파이더 웹 스톰 (광역 거미줄 폭발 + 강력 둔화)
        arena.effects.push({ type: 'webblast', x: p.x, y: skillY });
        for (const opp of opponents) {
          if (Math.hypot(opp.x - p.x, (opp.z - p.z) * 1.5) < 230) {
            opp.slowTimer = 140;
            damageFighter(arena, opp, 42, p, { knockback: 10, launchY: -5, heavy: true });
          }
        }
      } else if (p.hero === 'cyclops') {
        // 풀 파워 메가 옵틱 빔
        arena.effects.push({ type: 'opticbeam', x: p.x, y: p.z + p.airY - 56, facing: p.facing });
        for (const opp of opponents) {
          const dx = (opp.x - p.x) * p.facing;
          if (dx > -20 && dx < 620 && Math.abs(opp.z - p.z) < 60) {
            damageFighter(arena, opp, 50, p, { knockback: 18, launchY: -6, heavy: true, dir: p.facing });
          }
        }
      } else if (p.hero === 'loki') {
        // 시간선 붕괴 폭풍
        arena.effects.push({ type: 'shockwave', x: p.x, y: skillY, color: '#22c55e' });
        for (const opp of opponents) {
          if (Math.hypot(opp.x - p.x, (opp.z - p.z) * 1.5) < 250) {
            opp.slowTimer = 140;
            damageFighter(arena, opp, 44, p, { knockback: 12, launchY: -6, heavy: true });
          }
        }
      } else if (p.hero === 'mystique') {
        // 팬텀 암살 3연속 베기 돌진
        const startX = p.x;
        p.x = Math.max(35, Math.min(ARENA_WIDTH - 35, p.x + p.facing * 220));
        p.invulnTimer = Math.max(p.invulnTimer, 22);
        [0.25, 0.55, 0.85].forEach((ratio) => {
          arena.effects.push({ type: 'slash', x: startX + (p.x - startX) * ratio, y: skillY, facing: p.facing, color: '#60a5fa' });
        });
        for (const opp of opponents) {
          const minX = Math.min(startX, p.x) - 40;
          const maxX = Math.max(startX, p.x) + 40;
          if (opp.x >= minX && opp.x <= maxX && Math.abs(opp.z - p.z) < 55) {
            damageFighter(arena, opp, 48, p, { knockback: 13, launchY: -7, heavy: true, dir: p.facing });
          }
        }
      } else if (p.hero === 'invisible') {
        // 완전 투명 은신 + 포스 필드 돔
        arena.effects.push({ type: 'shockwave', x: p.x, y: skillY, color: '#7dd3fc' });
        p.invulnTimer = 95;
        for (const ally of allies) ally.shieldTimer = 85;
        for (const opp of opponents) {
          if (Math.hypot(opp.x - p.x, (opp.z - p.z) * 1.5) < 230) {
            damageFighter(arena, opp, 42, p, { knockback: 16, launchY: -6, heavy: true });
          }
        }
      }
    }
  }

  for (let i = arena.projectiles.length - 1; i >= 0; i--) {
    const proj = arena.projectiles[i];
    proj.x += proj.vx;
    proj.y += proj.vy;
    if (proj.vz) {
      proj.z += proj.vz;
      proj.y += proj.vz;
    }
    proj.life--;
    if (proj.boomerang && proj.life === 18) proj.vx = -proj.vx;

    let remove = proj.life <= 0;
    const attacker = activeFighters.find((f) => f.id === proj.ownerId);

    for (const target of activeFighters) {
      if (target.team === proj.team || target.respawnTimer > 0) continue;
      if (Math.abs(proj.x - target.x) < 28 && Math.abs(proj.z - target.z) < 38 && Math.abs(target.airY) < 60) {
        damageFighter(arena, target, proj.damage, attacker, {
          knockback: proj.knockback || 5.5,
          heavy: Boolean(proj.heavy),
          dir: proj.vx >= 0 ? 1 : -1
        });
        if (proj.slow) target.slowTimer = Math.max(target.slowTimer, proj.slow);
        if (!proj.pierce) {
          remove = true;
          break;
        }
      }
    }
    if (remove) arena.projectiles.splice(i, 1);
  }

  io.to(arena.id).emit('brawl_state', {
    timeLeft: Math.ceil(arena.timeTicks / TICK_RATE),
    blueKills: arena.blueKills,
    redKills: arena.redKills,
    targetKills: TARGET_KILLS,
    participantCount: activeFighters.length,
    worldWidth: ARENA_WIDTH,
    zMin: Z_MIN,
    zMax: Z_MAX,
    players: activeFighters.map((p) => ({
      id: p.id,
      nickname: p.nickname,
      hero: p.hero,
      team: p.team,
      isBot: p.isBot,
      x: Math.round(p.x),
      z: Math.round(p.z),
      airY: Math.round(p.airY),
      facing: p.facing,
      hp: p.hp,
      maxHp: p.maxHp,
      attackAnim: p.attackAnim,
      skillAnim: p.skillAnim,
      slideTimer: p.slideTimer,
      hitFlashTimer: p.hitFlashTimer,
      meleeStep: p.meleeStep,
      skillCd: p.skillCd,
      shieldTimer: p.shieldTimer,
      invulnTimer: p.invulnTimer,
      respawnTimer: p.respawnTimer,
      kills: p.kills,
      deaths: p.deaths,
      score: p.score
    })),
    projectiles: arena.projectiles.map((pr) => ({
      id: pr.id,
      kind: pr.kind,
      x: Math.round(pr.x),
      y: Math.round(pr.y),
      z: Math.round(pr.z),
      color: pr.color
    })),
    effects: arena.effects
  });
  arena.effects = [];
}

setInterval(() => {
  for (const arena of arenas.values()) {
    updateArena(arena);
  }
}, 1000 / TICK_RATE);

io.on('connection', (socket) => {
  let currentPass = null;

  socket.on('enter_brawl', ({ userId, password }, cb) => {
    const cleanUser = String(userId || '').trim();
    const cleanPass = String(password || '').trim();

    if (!cleanUser) return cb?.({ ok: false, error: '사용자 아이디를 입력해주세요.' });
    if (!isValidFourDigits(cleanPass)) {
      return cb?.({ ok: false, error: '비밀번호는 4자리 숫자(0000~9999)여야 합니다.' });
    }

    const { arena, team } = findArenaAndTeam(cleanPass);
    const fighter = createFighter(socket.id, cleanUser, null, team, false);
    fighter.password = cleanPass;
    arena.fighters.set(socket.id, fighter);
    currentPass = arena.id;
    socket.join(arena.id);

    cb?.({ ok: true, password: cleanPass, team, worldWidth: ARENA_WIDTH, zMin: Z_MIN, zMax: Z_MAX });
  });

  socket.on('join_battle', (heroKey, cb) => {
    const arena = arenas.get(currentPass);
    if (!arena) return;
    const fighter = arena.fighters.get(socket.id);
    if (!fighter || !HERO_STATS[heroKey]) return;

    const stats = HERO_STATS[heroKey];
    fighter.hero = heroKey;
    fighter.heroConfirmed = true;
    fighter.maxHp = stats.maxHp;
    fighter.hp = stats.maxHp;
    fighter.x = teamSpawnX(fighter.team);
    fighter.z = randomSpawnZ();
    fighter.airY = 0;
    fighter.invulnTimer = 45;

    if (arena.status === 'finished') {
      resetArenaRound(arena);
    } else {
      syncAllBots(arena);
      const teamKo = fighter.team === 'blue' ? '블루팀' : '레드팀';
      arena.effects.push({ type: 'banner', text: `${fighter.nickname}(${stats.name}) ${teamKo} 합류!` });
    }

    cb?.({ ok: true, worldWidth: ARENA_WIDTH, zMin: Z_MIN, zMax: Z_MAX });
  });

  socket.on('restart_brawl', () => {
    const arena = arenas.get(currentPass);
    if (!arena) return;
    resetArenaRound(arena);
    io.to(arena.id).emit('brawl_restarted');
  });

  socket.on('player_input', (input) => {
    const arena = arenas.get(currentPass);
    if (!arena) return;
    const fighter = arena.fighters.get(socket.id);
    if (!fighter || !fighter.heroConfirmed) return;
    fighter.input = {
      left: Boolean(input.left),
      right: Boolean(input.right),
      up: Boolean(input.up),
      down: Boolean(input.down),
      jump: Boolean(input.jump),
      attack: Boolean(input.attack),
      skill: Boolean(input.skill),
      dash: Boolean(input.dash)
    };
  });

  function leaveCurrentArena() {
    if (!currentPass) return;
    const arena = arenas.get(currentPass);
    socket.leave(currentPass);
    currentPass = null;
    if (!arena) return;
    const f = arena.fighters.get(socket.id);
    arena.fighters.delete(socket.id);

    const humansLeft = Array.from(arena.fighters.values()).filter((p) => !p.isBot);
    if (humansLeft.length === 0) {
      arenas.delete(arena.id);
    } else {
      if (f && f.heroConfirmed) {
        arena.effects.push({ type: 'banner', text: `${f.nickname}님이 퇴장했습니다.` });
      }
      syncAllBots(arena);
    }
  }

  socket.on('leave_brawl', () => {
    leaveCurrentArena();
  });

  socket.on('disconnect', () => {
    leaveCurrentArena();
  });
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`Avengers: Doomsday 4v4 Brawl Server running on http://0.0.0.0:${PORT}`);
});
