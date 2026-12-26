const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const path = require('path');
const fs = require('fs');
const { init3DServer } = require('./server3d');

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  cors: { origin: '*' }
});

app.use(express.static(path.join(__dirname, 'public')));

let threeDServer = null;
app.get('/health', (_req, res) => {
  res.status(200).json({
    status: 'ok',
    activeArenas: arenas.size,
    active3DArenas: threeDServer ? threeDServer.getActiveArenaCount() : 0
  });
});

const PORT = process.env.PORT || 3000;

// 4:4 벨트스크롤 난투극 아레나 상수 (상하 이동 공간 대폭 확장)
const ARENA_WIDTH = 1400;
const Z_MIN = 250;
const Z_MAX = 575;
const GRAVITY = 0.78;
const TICK_RATE = 30;
const WEAPON_COOLDOWN = 2 * TICK_RATE; // 모든 캐릭터 J 기본 원거리 무기 2초(60틱) 쿨타임
const ROUND_SECONDS = 150;
const TARGET_KILLS = 30;
const TEAM_SIZE = 4;

const HERO_STATS = {
  // 1. 공격대 (Striker): 연타 투사체 정상화 + 생존 체력 보강 및 최상급 단일/전방 DPS
  ironman: { name: '아이언맨', role: 'striker', roleName: '공격대', maxHp: 135, speed: 8.7, jumpPower: 15.2, attackCooldown: 11, skillCooldown: 155, meleeMult: 1.2, accent: '#ffb703' },
  mystique: { name: '미스틱', role: 'striker', roleName: '공격대', maxHp: 130, speed: 9.9, jumpPower: 16.2, attackCooldown: 10, skillCooldown: 145, meleeMult: 1.25, accent: '#f8fafc' },
  shangchi: { name: '샹치', icon: '🐉', role: 'striker', roleName: '공격대', maxHp: 135, speed: 9.4, jumpPower: 16.0, attackCooldown: 11, skillCooldown: 155, meleeMult: 1.3, accent: '#f59e0b' },
  // 2. 탱커 (Tank): 토르 과열 완화 & 캡틴·헐크 전열 장악력으로 3대 탱커 균형 구성
  captain: { name: '캡틴 아메리카', role: 'tank', roleName: '탱커', maxHp: 220, speed: 7.9, jumpPower: 14.6, attackCooldown: 13, skillCooldown: 170, meleeMult: 1.05, accent: '#e63946' },
  thor: { name: '토르', role: 'tank', roleName: '탱커', maxHp: 195, speed: 7.4, jumpPower: 14.5, attackCooldown: 17, skillCooldown: 205, meleeMult: 1.05, accent: '#90e0ef' },
  hulk: { name: '헐크', icon: '🟢', role: 'tank', roleName: '탱커', maxHp: 235, speed: 7.6, jumpPower: 16.2, attackCooldown: 16, skillCooldown: 185, meleeMult: 1.2, accent: '#4ade80' },
  // 3. 마법사 (Mage): 생존력(115->125) 보강 + 로키 삼중 단검·전방 투사 마법진 리워크 & 사이클롭스 2인 관통
  cyclops: { name: '사이클롭스', role: 'mage', roleName: '마법사', maxHp: 125, speed: 8.3, jumpPower: 14.9, attackCooldown: 11, skillCooldown: 160, meleeMult: 0.9, accent: '#ef4444' },
  loki: { name: '로키', role: 'mage', roleName: '마법사', maxHp: 125, speed: 8.6, jumpPower: 15.2, attackCooldown: 12, skillCooldown: 160, meleeMult: 0.9, accent: '#facc15' },
  // 4. 힐러 (Healer): 승률 80~100% 인비저블 우먼 하향 & 0픽 스파이더맨 상향 평준화
  invisible: { name: '인비저블 우먼', icon: '4️⃣', role: 'healer', roleName: '힐러', maxHp: 130, speed: 8.2, jumpPower: 15.2, attackCooldown: 15, skillCooldown: 210, meleeMult: 0.75, accent: '#bae6fd' },
  spiderman: { name: '스파이더맨', icon: '🕸️', role: 'healer', roleName: '힐러', maxHp: 140, speed: 9.5, jumpPower: 16.5, attackCooldown: 11, skillCooldown: 175, meleeMult: 0.95, accent: '#ef233c' }
};

const HERO_ICONS = {
  ironman: '🦾',
  mystique: '🎭',
  shangchi: '🐉',
  captain: '🔵',
  thor: '⚡',
  hulk: '🟢',
  cyclops: '🕶️',
  loki: '🦌',
  invisible: '4️⃣',
  spiderman: '🕸️'
};

const HERO_KEYS = Object.keys(HERO_STATS);
const BLUE_BOT_NAMES = ['블루봇-1', '블루봇-2', '블루봇-3', '블루봇-4'];
const RED_BOT_NAMES = ['둠봇-1', '둠봇-2', '둠봇-3', '둠봇-4'];

const arenas = new Map();

// =========================================================
// 캐릭터별 사용률(Pick Rate) · 승리율(Win Rate) 통계 집계 스토어
// =========================================================
const STATS_DIR = path.join(__dirname, 'data');
const STATS_FILE = path.join(STATS_DIR, 'hero_stats.json');

function createEmptyHeroStat() {
  return {
    picks: 0,
    botPicks: 0,
    humanMatches: 0,
    humanWins: 0,
    humanDraws: 0,
    humanKills: 0,
    humanDeaths: 0,
    allMatches: 0,
    allWins: 0,
    allDraws: 0,
    allKills: 0,
    allDeaths: 0
  };
}

const statsStore = {
  startedAt: new Date().toISOString(),
  updatedAt: new Date().toISOString(),
  totalCompletedRounds: 0,
  heroes: Object.fromEntries(HERO_KEYS.map((k) => [k, createEmptyHeroStat()]))
};

try {
  if (fs.existsSync(STATS_FILE)) {
    const raw = JSON.parse(fs.readFileSync(STATS_FILE, 'utf8'));
    if (typeof raw.totalCompletedRounds === 'number') {
      statsStore.totalCompletedRounds = raw.totalCompletedRounds;
    }
    if (raw.startedAt) statsStore.startedAt = raw.startedAt;
    if (raw.heroes && typeof raw.heroes === 'object') {
      for (const k of HERO_KEYS) {
        if (raw.heroes[k]) {
          Object.assign(statsStore.heroes[k], raw.heroes[k]);
        }
      }
    }
  }
} catch (err) {
  console.warn('Stats load skipped:', err.message);
}

let saveStatsTimer = null;
function scheduleSaveStats() {
  statsStore.updatedAt = new Date().toISOString();
  if (saveStatsTimer) return;
  saveStatsTimer = setTimeout(() => {
    saveStatsTimer = null;
    fs.promises
      .mkdir(STATS_DIR, { recursive: true })
      .then(() => fs.promises.writeFile(STATS_FILE, JSON.stringify(statsStore, null, 2), 'utf8'))
      .catch(() => {});
  }, 800);
}

app.get(['/stats', '/stats/'], (_req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'stats.html'));
});

app.get('/api/stats', (_req, res) => {
  let activeHumans = 0;
  const activeByHero = Object.fromEntries(HERO_KEYS.map((k) => [k, 0]));
  for (const arena of arenas.values()) {
    for (const f of arena.fighters.values()) {
      if (!f.isBot && f.heroConfirmed && activeByHero[f.hero] !== undefined) {
        activeHumans += 1;
        activeByHero[f.hero] += 1;
      }
    }
  }

  let totalHumanPicks = 0;
  let totalAllPicks = 0;
  let totalHumanKills = 0;
  let totalAllKills = 0;

  for (const k of HERO_KEYS) {
    const h = statsStore.heroes[k];
    totalHumanPicks += h.picks;
    totalAllPicks += h.picks + h.botPicks;
    totalHumanKills += h.humanKills;
    totalAllKills += h.allKills;
  }

  const heroes = HERO_KEYS.map((k) => {
    const s = HERO_STATS[k];
    const h = statsStore.heroes[k];
    const humanLosses = Math.max(0, h.humanMatches - h.humanWins - h.humanDraws);
    const allLosses = Math.max(0, h.allMatches - h.allWins - h.allDraws);
    const combinedPicks = h.picks + h.botPicks;

    return {
      key: k,
      name: s.name,
      icon: HERO_ICONS[k] || '⚔️',
      role: s.role,
      roleName: s.roleName,
      maxHp: s.maxHp,
      accent: s.accent,
      activeNow: activeByHero[k] || 0,
      // 실제 유저 기준
      picks: h.picks,
      pickRate: totalHumanPicks > 0 ? Number(((h.picks / totalHumanPicks) * 100).toFixed(1)) : 0,
      matches: h.humanMatches,
      wins: h.humanWins,
      losses: humanLosses,
      draws: h.humanDraws,
      winRate: h.humanMatches > 0 ? Number(((h.humanWins / h.humanMatches) * 100).toFixed(1)) : 0,
      kills: h.humanKills,
      deaths: h.humanDeaths,
      kd: h.humanDeaths > 0 ? Number((h.humanKills / h.humanDeaths).toFixed(2)) : h.humanKills,
      // 봇 포함 전체 기준
      allPicks: combinedPicks,
      allPickRate: totalAllPicks > 0 ? Number(((combinedPicks / totalAllPicks) * 100).toFixed(1)) : 0,
      allMatches: h.allMatches,
      allWins: h.allWins,
      allLosses,
      allDraws: h.allDraws,
      allWinRate: h.allMatches > 0 ? Number(((h.allWins / h.allMatches) * 100).toFixed(1)) : 0,
      allKills: h.allKills,
      allDeaths: h.allDeaths,
      allKd: h.allDeaths > 0 ? Number((h.allKills / h.allDeaths).toFixed(2)) : h.allKills
    };
  });

  res.json({
    startedAt: statsStore.startedAt,
    updatedAt: statsStore.updatedAt,
    totalCompletedRounds: statsStore.totalCompletedRounds,
    totalHumanPicks,
    totalAllPicks,
    totalHumanKills,
    totalAllKills,
    activeArenas: arenas.size,
    activeHumans,
    heroes
  });
});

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
    weaponCd: 0,
    attackAnim: 0,
    skillCd: 0,
    skillAnim: 0,
    pendingSkill: null,
    dodgePopupCd: 0,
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
    atkBuffTimer: 0,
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

function generateTeamRoomCode() {
  const usedCodes = new Set();
  for (const a of arenas.values()) {
    for (const f of a.fighters.values()) {
      if (!f.isBot && f.roomCode) usedCodes.add(f.roomCode);
    }
  }
  for (let tries = 0; tries < 50; tries++) {
    const code = String(1000 + Math.floor(Math.random() * 9000));
    if (!usedCodes.has(code)) return code;
  }
  return String(1000 + Math.floor(Math.random() * 9000));
}

function findArenaAndTeam(roomCode) {
  // 1. 방번호를 입력한 경우: 같은 방번호 유저가 있는 아레나 우선 탐색 -> 같은 팀에 배정
  if (roomCode) {
    for (const arena of arenas.values()) {
      const humans = Array.from(arena.fighters.values()).filter((f) => !f.isBot);
      const sameRoomUser = humans.find((f) => f.roomCode === roomCode);
      if (sameRoomUser) {
        const sameTeamCount = humans.filter((f) => f.team === sameRoomUser.team).length;
        if (sameTeamCount < TEAM_SIZE) {
          return { arena, team: sameRoomUser.team };
        }
      }
    }
  }

  // 2. 바로입장 또는 새로운 방번호인 경우 -> 열린 아레나 중 인원수가 적은 팀에 균형 배분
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
      if (statsStore.heroes[hero]) {
        statsStore.heroes[hero].botPicks += 1;
        scheduleSaveStats();
      }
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
    f.weaponCd = 0;
    f.attackAnim = 0;
    f.skillCd = 0;
    f.skillAnim = 0;
    f.pendingSkill = null;
    f.dodgePopupCd = 0;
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
    f.atkBuffTimer = 0;
    f.slowTimer = 0;
    f.pendingSkill = null;
    f.respawnTimer = 0;
    f.kills = 0;
    f.deaths = 0;
    f.score = 0;
  }
  syncAllBots(arena);
}

function healFighter(arena, target, amount, healer) {
  if (target.respawnTimer > 0) return;
  const before = target.hp;
  target.hp = Math.min(target.maxHp, target.hp + amount);
  target.slowTimer = 0; // 둔화 디버프 정화
  const actual = target.hp - before;
  if (healer && actual > 0) {
    healer.score += actual;
  }
  arena.effects.push({
    type: 'heal_impact',
    x: target.x,
    y: target.z + target.airY - 52,
    value: amount,
    healerId: healer ? healer.id : null
  });
}

function damageFighter(arena, target, amount, attacker, opts = {}) {
  if (target.respawnTimer > 0) return;
  if (attacker && attacker.team === target.team) return;

  // L키 슬라이딩 회피 중 적의 공격/필살기를 무적으로 흘려냈을 때 '회피!' 피드백 표시
  if (target.invulnTimer > 0 || target.shieldTimer > 0) {
    if (target.slideTimer > 0 && target.dodgePopupCd <= 0) {
      target.dodgePopupCd = 20;
      arena.effects.push({ type: 'dodge', x: target.x, y: target.z + target.airY - 62 });
    }
    return;
  }

  let finalDmg = amount;
  if (attacker && attacker.atkBuffTimer > 0) {
    finalDmg = Math.round(finalDmg * 1.35);
  }

  const { knockback = 5.5, launchY = 0, heavy = false, noPostInvuln = false, dir = 0 } = opts;
  const pushDir = dir || (attacker ? (target.x >= attacker.x ? 1 : -1) : -target.facing);

  target.hp = Math.max(0, target.hp - finalDmg);
  if (!noPostInvuln && heavy) {
    target.invulnTimer = Math.max(target.invulnTimer, 9);
  }
  target.hitFlashTimer = heavy ? 8 : 5;
  target.hitStunTimer = heavy ? 8 : 3;
  target.vx = pushDir * knockback;
  if (launchY < 0 && target.airY >= -12) {
    target.vy = launchY;
  }

  let combo = 1;
  if (attacker) {
    attacker.score += finalDmg;
    attacker.comboCount = attacker.comboTimer > 0 ? attacker.comboCount + 1 : 1;
    attacker.comboTimer = 55;
    combo = attacker.comboCount;
  }

  const killed = target.hp <= 0;
  arena.effects.push({
    type: 'hit_impact',
    x: target.x,
    y: target.z + target.airY - 48,
    value: finalDmg,
    attackerId: attacker ? attacker.id : null,
    hero: attacker ? attacker.hero : 'ironman',
    heavy: heavy || killed,
    killed,
    combo,
    facing: pushDir
  });

  if (killed) {
    target.pendingSkill = null;
    target.deaths += 1;
    target.respawnTimer = 3 * TICK_RATE;
    if (target.hero && statsStore.heroes[target.hero]) {
      statsStore.heroes[target.hero].allDeaths += 1;
      if (!target.isBot) statsStore.heroes[target.hero].humanDeaths += 1;
    }
    if (attacker) {
      attacker.kills += 1;
      attacker.score += 100;
      if (attacker.hero && statsStore.heroes[attacker.hero]) {
        statsStore.heroes[attacker.hero].allKills += 1;
        if (!attacker.isBot) statsStore.heroes[attacker.hero].humanKills += 1;
      }
      if (attacker.team === 'blue') arena.blueKills += 1;
      else arena.redKills += 1;
      arena.effects.push({
        type: 'banner',
        text: `${attacker.nickname}님이 ${target.nickname}님을 처치! (블루 ${arena.blueKills} : ${arena.redKills} 레드)`
      });
    }
    scheduleSaveStats();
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
  const baseRangedDist = bot.hero === 'thor' || bot.hero === 'hulk' ? 52 : bot.hero === 'shangchi' || bot.hero === 'captain' ? 95 : 210;
  // 원거리 무기가 2초 쿨타임 중일 때는 봇도 적극적으로 근접해 펀치 난투전을 펼침
  const prefDist = bot.weaponCd > 0 ? 52 : baseRangedDist;

  bot.input.left = dx < -prefDist;
  bot.input.right = dx > prefDist;
  bot.input.up = dz < -18;
  bot.input.down = dz > 18;
  bot.facing = dx >= 0 ? 1 : -1;

  const sameLane = Math.abs(dz) < 42;
  const inMelee = sameLane && Math.abs(dx) < 92;
  const botStats = HERO_STATS[bot.hero] || HERO_STATS.ironman;
  const allyNeedsHeal =
    botStats.role === 'healer' &&
    activeFighters.some((a) => a.team === bot.team && a.respawnTimer === 0 && a.hp < a.maxHp * 0.75);

  bot.input.attack = inMelee ? tickCount % 9 === 0 : sameLane && bot.weaponCd <= 0 && Math.abs(dx) < 420;
  bot.input.skill =
    bot.skillCd <= 0 &&
    (allyNeedsHeal || (sameLane && Math.abs(dx) < 280 && tickCount % 45 === 0));
  bot.input.jump = tickCount % 110 === 0;
  bot.input.dash = Math.abs(dx) < 85 && tickCount % 80 === 0;
}

function finishRound(arena, activeFighters, reason) {
  arena.status = 'finished';
  let winnerTeam = 'draw';
  if (arena.blueKills > arena.redKills) winnerTeam = 'blue';
  else if (arena.redKills > arena.blueKills) winnerTeam = 'red';

  statsStore.totalCompletedRounds += 1;
  for (const f of activeFighters) {
    const h = statsStore.heroes[f.hero];
    if (!h) continue;
    h.allMatches += 1;
    if (winnerTeam === 'draw') h.allDraws += 1;
    else if (f.team === winnerTeam) h.allWins += 1;

    if (!f.isBot) {
      h.humanMatches += 1;
      if (winnerTeam === 'draw') h.humanDraws += 1;
      else if (f.team === winnerTeam) h.humanWins += 1;
    }
  }
  scheduleSaveStats();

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
        p.weaponCd = 0;
        p.invulnTimer = 45;
      }
      continue;
    }

    if (p.isBot) updateBotAI(p, activeFighters, arena.tickCount);

    const stats = HERO_STATS[p.hero] || HERO_STATS.ironman;
    if (p.attackCd > 0) p.attackCd--;
    if (p.weaponCd > 0) p.weaponCd--;
    if (p.attackAnim > 0) p.attackAnim--;
    if (p.skillCd > 0) p.skillCd--;
    if (p.skillAnim > 0) p.skillAnim--;
    if (p.dashCd > 0) p.dashCd--;
    if (p.dodgePopupCd > 0) p.dodgePopupCd--;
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
    if (p.atkBuffTimer > 0) p.atkBuffTimer--;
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

    // 방향키 + L(회피) -> 공격 판정이 없는 순수 저자세 지면 슬라이딩 회피!
    if (p.input.dash && p.dashCd <= 0) {
      let sx = 0;
      let sz = 0;
      if (p.input.left) sx -= 1;
      if (p.input.right) sx += 1;
      if (p.input.up) sz -= 0.7;
      if (p.input.down) sz += 0.7;
      if (sx === 0 && sz === 0) sx = p.facing;
      const len = Math.hypot(sx, sz) || 1;
      p.vx = (sx / len) * 21;
      p.vz = (sz / len) * 12.5;
      if (p.airY < 0) p.vy = Math.max(p.vy, 7); // 공중에서 눌러도 빠르게 바닥으로 착지해 슬라이딩
      if (sx !== 0) p.facing = sx > 0 ? 1 : -1;
      p.attackAnim = 0;
      p.dashCd = 26;
      p.slideTimer = 17;
      p.invulnTimer = Math.max(p.invulnTimer, 22);
      arena.effects.push({ type: 'slide', x: p.x, y: p.z + p.airY, facing: p.facing, color: stats.accent });
    }

    if (p.slideTimer > 0 || p.hitStunTimer > 0) {
      p.vx *= 0.88;
      p.vz *= 0.88;
    } else {
      p.vx = p.vx * 0.45 + moveX * 0.55;
      if (Math.abs(moveX) > 0 && Math.abs(p.vx) < stats.speed) p.vx = moveX;
      p.vz = moveZ;
    }

    const maxJumps =
      p.hero === 'spiderman' || p.hero === 'ironman' || p.hero === 'mystique' || p.hero === 'shangchi' ? 2 : 1;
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

    // 슬라이딩 회피 중(p.slideTimer > 0)에는 공격 기능이 발동하지 않는 순수 회피 상태 유지
    if (p.input.attack && p.attackCd <= 0 && p.hitStunTimer === 0 && p.slideTimer === 0) {
      const projY = p.z + p.airY - 40;
      const meleeTargets = opponents.filter((o) => {
        const dx = (o.x - p.x) * p.facing;
        return dx > -22 && dx < 92 && Math.abs(o.z - p.z) < 48 && Math.abs(o.airY - p.airY) < 58;
      });

      // 1) 적과 근접해 있거나, 원거리 기본 무기가 2초 쿨타임 중일 때는 즉각 3연타 펀치(잽->훅->어퍼컷) 발동!
      if (meleeTargets.length > 0 || p.weaponCd > 0) {
        p.meleeStep = p.meleeWindow > 0 ? (p.meleeStep % 3) + 1 : 1;
        p.meleeWindow = 26;
        p.attackAnim = 10;

        const isFinisher = p.meleeStep === 3;
        p.attackCd = isFinisher ? 13 : p.meleeStep === 2 ? 8 : 7;
        p.vx = p.facing * (meleeTargets.length > 0 ? (isFinisher ? 8.5 : 4.8) : 3.8);

        const baseDmg = isFinisher ? 30 : p.meleeStep === 2 ? 18 : 14;
        const dmg = Math.round(baseDmg * (stats.meleeMult || 1));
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
        // 2) 원거리 상태 & 2초 쿨타임 준비 완료 시에만 고유 기본 무기 발사 (2초 = 60틱 쿨타임 적용!)
        p.weaponCd = WEAPON_COOLDOWN;
        p.attackCd = 9; // 무기 발사 직후에도 적이 붙으면 곧바로 근접 펀치 가능하도록 짧은 모션 후딜만 적용
        p.attackAnim = 10;
        if (p.hero === 'ironman') {
          // [공격대] 고화력 트윈 리펄서 2연발 (13 x 2 = 합산 26 정상 적중)
          [-6, 6].forEach((offsetY, idx) => {
            arena.projectiles.push({ id: arena.nextEntityId++, ownerId: p.id, team: p.team, z: p.z, kind: 'repulsor', x: p.x + p.facing * (22 + idx * 10), y: projY + offsetY, vx: p.facing * 18, vy: 0, damage: 13, knockback: 4.5, life: 42, color: '#00f5d4' });
          });
        } else if (p.hero === 'mystique') {
          // [공격대] 초고속 듀얼 피스톨 2연사 (12 x 2 = 합산 24 정상 적중)
          [0, 22].forEach((leadX) => {
            arena.projectiles.push({ id: arena.nextEntityId++, ownerId: p.id, team: p.team, z: p.z, kind: 'bullet', x: p.x + p.facing * (20 + leadX), y: projY, vx: p.facing * 19.5, vy: 0, damage: 12, knockback: 4, life: 38, color: '#fbbf24' });
          });
        } else if (p.hero === 'shangchi') {
          // [공격대] 텐 링즈 2연쇄 비전 고리 투척 (13 x 2 = 합산 26, 각 최대 2인 관통)
          [0, 22].forEach((leadX, idx) => {
            arena.projectiles.push({ id: arena.nextEntityId++, ownerId: p.id, team: p.team, z: p.z, kind: 'ten_ring', x: p.x + p.facing * (22 + leadX), y: projY + (idx === 0 ? -4 : 4), vx: p.facing * 18.5, vy: 0, damage: 13, knockback: 6, pierce: true, maxHits: 2, life: 36, color: idx === 0 ? '#f59e0b' : '#38bdf8' });
          });
        } else if (p.hero === 'captain') {
          // [탱커] 고속 비브라늄 방패 부메랑 (출발 18 + 복귀 12 = 최대 30, 고넉백)
          arena.projectiles.push({ id: arena.nextEntityId++, ownerId: p.id, team: p.team, z: p.z, kind: 'shield', x: p.x + p.facing * 20, y: projY, vx: p.facing * 15.5, vy: 0, damage: 18, knockback: 13, heavy: true, pierce: true, boomerang: true, life: 36, color: '#e63946' });
        } else if (p.hero === 'thor') {
          // [탱커] 스톰브레이커 투척 (출발 17 + 복귀 11 = 최대 28로 원거리 과열 조정)
          arena.projectiles.push({ id: arena.nextEntityId++, ownerId: p.id, team: p.team, z: p.z, kind: 'hammer', x: p.x + p.facing * 24, y: projY, vx: p.facing * 14, vy: 0, damage: 17, knockback: 12.5, heavy: true, pierce: true, boomerang: true, life: 36, color: '#90e0ef' });
        } else if (p.hero === 'hulk') {
          // [탱커] 선더클랩(Thunderclap) 감마 음파 충격파 (강력한 중거리 넉백·2인 관통)
          arena.projectiles.push({ id: arena.nextEntityId++, ownerId: p.id, team: p.team, z: p.z, kind: 'gamma_wave', x: p.x + p.facing * 26, y: projY, vx: p.facing * 15, vy: 0, damage: 21, knockback: 15, heavy: true, pierce: true, maxHits: 2, life: 30, color: '#4ade80' });
        } else if (p.hero === 'cyclops') {
          // [마법사] 장거리 고출력 루비 광선 (데미지 25, 최대 2명 관통)
          arena.projectiles.push({ id: arena.nextEntityId++, ownerId: p.id, team: p.team, z: p.z, kind: 'optic', x: p.x + p.facing * 22, y: p.z + p.airY - 56, vx: p.facing * 20.5, vy: 0, damage: 25, knockback: 9, heavy: true, pierce: true, maxHits: 2, life: 40, color: '#ff2a2a' });
        } else if (p.hero === 'loki') {
          // [마법사] 비전 삼중 관통 단검 (정면 중앙 탄도 포함 3발 부채꼴, 발당 10 · 근중거리 20~30)
          [-0.65, 0, 0.65].forEach((vzOff) => {
            arena.projectiles.push({ id: arena.nextEntityId++, ownerId: p.id, team: p.team, z: p.z, kind: 'magic_dagger', x: p.x + p.facing * 22, y: projY, vx: p.facing * 16.5, vy: 0, vz: vzOff, damage: 10, knockback: 4.5, pierce: true, life: 38, color: '#4ade80' });
          });
        } else if (p.hero === 'invisible') {
          // [힐러] 견제용 관통 포스 스피어 (승률 과열 조정: 데미지 15 -> 13, 넉백 10 -> 8)
          arena.projectiles.push({ id: arena.nextEntityId++, ownerId: p.id, team: p.team, z: p.z, kind: 'force_bolt', x: p.x + p.facing * 22, y: projY, vx: p.facing * 14, vy: 0, damage: 13, knockback: 8, pierce: true, life: 35, color: '#7dd3fc' });
        } else if (p.hero === 'spiderman') {
          // [힐러] 고속 트윈 거미줄 2연발 (9 x 2 = 합산 18 정상 적중 + 강력 둔화)
          [0, 18].forEach((leadX, idx) => {
            arena.projectiles.push({ id: arena.nextEntityId++, ownerId: p.id, team: p.team, z: p.z, kind: 'web', x: p.x + p.facing * (20 + leadX), y: projY + (idx === 0 ? -3 : 3), vx: p.facing * 17, vy: 0, damage: 9, knockback: 3.5, slow: 80, life: 38, color: '#f8f9fa' });
          });
        }
      }
    }

    // 0.23초(7틱) 전조 차징이 끝난 원거리·광역 공격형 필살기 발동 처리
    if (p.pendingSkill) {
      p.pendingSkill.timer--;
      if (p.pendingSkill.timer <= 0) {
        const castFacing = p.pendingSkill.facing;
        p.pendingSkill = null;
        const skillY = p.z + p.airY - 40;

        if (p.hero === 'ironman') {
          p.atkBuffTimer = 155;
          p.invulnTimer = Math.max(p.invulnTimer, 16);
          arena.effects.push({ type: 'unibeam', x: p.x, y: skillY, facing: castFacing });
          [-2.2, 2.2].forEach((vzOff) => {
            arena.projectiles.push({ id: arena.nextEntityId++, ownerId: p.id, team: p.team, z: p.z, kind: 'repulsor', x: p.x + castFacing * 20, y: skillY - 10, vx: castFacing * 18, vy: 0, vz: vzOff, damage: 20, knockback: 8, life: 42, color: '#ffb703' });
          });
          for (const opp of opponents) {
            const dx = (opp.x - p.x) * castFacing;
            if (dx > -20 && dx < 560 && Math.abs(opp.z - p.z) < 58) {
              damageFighter(arena, opp, 52, p, { knockback: 15, launchY: -5, heavy: true, dir: castFacing });
            }
          }
        } else if (p.hero === 'mystique') {
          p.atkBuffTimer = 155;
          const startX = p.x;
          p.x = Math.max(35, Math.min(ARENA_WIDTH - 35, p.x + castFacing * 265));
          p.invulnTimer = Math.max(p.invulnTimer, 28);
          [0.25, 0.55, 0.85].forEach((ratio) => {
            arena.effects.push({ type: 'slash', x: startX + (p.x - startX) * ratio, y: skillY, facing: castFacing, color: '#fbbf24' });
          });
          for (const opp of opponents) {
            const minX = Math.min(startX, p.x) - 44;
            const maxX = Math.max(startX, p.x) + 44;
            if (opp.x >= minX && opp.x <= maxX && Math.abs(opp.z - p.z) < 58) {
              const missingBonus = Math.round((opp.maxHp - opp.hp) * 0.3);
              damageFighter(arena, opp, 46 + missingBonus, p, { knockback: 14, launchY: -7, heavy: true, dir: castFacing });
            }
          }
        } else if (p.hero === 'shangchi') {
          // [1. 공격대 필살기] 텐 링즈 용신 파동 (전방 500px 황금/청룡 고리 폭격 + 5초 공격력 +35% 증폭!)
          p.atkBuffTimer = 155;
          p.invulnTimer = Math.max(p.invulnTimer, 20);
          arena.effects.push({ type: 'tenrings_blast', x: p.x, y: skillY, facing: castFacing });
          for (const opp of opponents) {
            const dx = (opp.x - p.x) * castFacing;
            if (dx > -24 && dx < 500 && Math.abs(opp.z - p.z) < 62) {
              damageFighter(arena, opp, 50, p, { knockback: 16, launchY: -7, heavy: true, dir: castFacing });
            }
          }
        } else if (p.hero === 'hulk') {
          // [2. 탱커 필살기] 감마 월드브레이커 스매시 (전방 도약 강타 + 자가회복·슈퍼아머 + 광역 공중 에어본!)
          p.x = Math.max(45, Math.min(ARENA_WIDTH - 45, p.x + castFacing * 105));
          p.shieldTimer = Math.max(p.shieldTimer, 70);
          healFighter(arena, p, 28, p);
          arena.effects.push({ type: 'shockwave', x: p.x, y: p.z + p.airY - 18, color: '#4ade80' });
          arena.effects.push({ type: 'explosion', x: p.x, y: p.z + p.airY - 18, color: '#22c55e' });
          for (const opp of opponents) {
            if (Math.hypot(opp.x - p.x, (opp.z - p.z) * 1.35) < 245) {
              if (opp.slideTimer === 0) opp.slowTimer = 100;
              damageFighter(arena, opp, 34, p, { knockback: 18, launchY: -10.5, heavy: true });
              if (opp.slideTimer === 0 && opp.invulnTimer <= 12) opp.hitStunTimer = 12;
            }
          }
        } else if (p.hero === 'thor') {
          // 토르 필살기 과열 조정: 반경 340 -> 225(예고 마법진과 일치), 보호막·자가회복·스턴 적정화 및 L키 둔화 회피 적용
          p.shieldTimer = 72;
          healFighter(arena, p, 24, p);
          let struck = 0;
          for (const opp of opponents) {
            if (Math.hypot(opp.x - p.x, (opp.z - p.z) * 1.35) < 225) {
              arena.effects.push({ type: 'thunder', x: opp.x, y: opp.z + opp.airY });
              if (opp.slideTimer === 0) opp.slowTimer = 95;
              damageFighter(arena, opp, 28, p, { knockback: 13, launchY: -7, heavy: true });
              if (opp.slideTimer === 0 && opp.invulnTimer <= 12) opp.hitStunTimer = 12;
              struck++;
            }
          }
          if (struck === 0) {
            arena.effects.push({ type: 'thunder', x: p.x + castFacing * 110, y: p.z });
          }
        } else if (p.hero === 'cyclops') {
          arena.effects.push({ type: 'opticbeam', x: p.x, y: p.z + p.airY - 56, facing: castFacing });
          for (const opp of opponents) {
            const dx = (opp.x - p.x) * castFacing;
            if (dx > -20 && dx < 680 && Math.abs(opp.z - p.z) < 66) {
              if (opp.slideTimer === 0) opp.shieldTimer = 0;
              damageFighter(arena, opp, 60, p, { knockback: 18, launchY: -6, heavy: true, dir: castFacing });
            }
          }
        } else if (p.hero === 'loki') {
          // 로키 필살기 리워크: 자기 몸이 아닌 전방 145px 지점에 시공간 붕괴 마법진 투사 + 환영 회피 무적 부여!
          const vortexX = Math.max(55, Math.min(ARENA_WIDTH - 55, p.x + castFacing * 145));
          p.invulnTimer = Math.max(p.invulnTimer, 28);
          arena.effects.push({ type: 'shockwave', x: vortexX, y: skillY, color: '#22c55e' });
          for (const opp of opponents) {
            if (Math.hypot(opp.x - vortexX, (opp.z - p.z) * 1.35) < 250) {
              if (opp.slideTimer === 0) {
                opp.shieldTimer = 0;
                opp.slowTimer = 140;
              }
              const pullDir = vortexX >= opp.x ? 1 : -1;
              damageFighter(arena, opp, 54, p, { knockback: 12, launchY: -5, heavy: true, dir: pullDir });
            }
          }
        }
      }
    }

    // 4대 역할군(Role) 정체성이 발현되는 필살기 스킬 시작 (슬라이딩 중 발동 잠금)
    if (p.input.skill && p.skillCd <= 0 && !p.pendingSkill && p.slideTimer === 0) {
      p.skillCd = stats.skillCooldown;
      p.skillAnim = 22;
      const skillY = p.z + p.airY - 40;

      if (['cyclops', 'ironman', 'loki', 'thor', 'mystique', 'shangchi', 'hulk'].includes(p.hero)) {
        // 원거리·광역 공격형 필살기는 0.23초(7틱) 특별 전조 효과를 먼저 보여줘 상대가 L키로 회피 가능!
        p.pendingSkill = { timer: 7, facing: p.facing };
        arena.effects.push({
          type: 'skill_charge',
          x: p.x,
          y: p.hero === 'cyclops' ? p.z + p.airY - 56 : skillY,
          z: p.z,
          facing: p.facing,
          hero: p.hero
        });
      } else if (p.hero === 'captain') {
        // [2. 탱커 필살기] 비브라늄 요새 (아군 전원 3.2초 방어막 & +18 전열 회복 + 주변 적 강력 밀침 & 둔화)
        arena.effects.push({ type: 'shockwave', x: p.x, y: p.z + p.airY - 25, color: '#4ea8de' });
        for (const ally of allies) {
          ally.shieldTimer = Math.max(ally.shieldTimer, 96);
          healFighter(arena, ally, 18, p);
        }
        for (const opp of opponents) {
          if (Math.hypot(opp.x - p.x, (opp.z - p.z) * 1.35) < 255) {
            if (opp.slideTimer === 0) opp.slowTimer = 100;
            damageFighter(arena, opp, 32, p, { knockback: 20, launchY: -7, heavy: true });
          }
        }
      } else if (p.hero === 'invisible') {
        // [4. 힐러 필살기] 생명의 포스 성역 (승률 80~100% 과열 조정: 치유 +38 -> +32, 보호막 42 -> 32틱)
        arena.effects.push({ type: 'heal_wave', x: p.x, y: skillY, color: '#4ade80' });
        for (const ally of allies) {
          healFighter(arena, ally, 32, p);
          ally.shieldTimer = Math.max(ally.shieldTimer, 32);
        }
        for (const opp of opponents) {
          if (Math.hypot(opp.x - p.x, (opp.z - p.z) * 1.4) < 190) {
            damageFighter(arena, opp, 16, p, { knockback: 14, launchY: -4, heavy: false });
          }
        }
      } else if (p.hero === 'spiderman') {
        // [4. 힐러 필살기] 나노 메디-웹 지원 (0픽 상향: 아군 전원 +34 치유 & 3.5초 공증 버프 + 적 광역 속박 26 피해)
        arena.effects.push({ type: 'heal_wave', x: p.x, y: skillY, color: '#38bdf8' });
        for (const ally of allies) {
          healFighter(arena, ally, 34, p);
          ally.atkBuffTimer = Math.max(ally.atkBuffTimer, 105);
        }
        for (const opp of opponents) {
          if (Math.hypot(opp.x - p.x, (opp.z - p.z) * 1.35) < 235) {
            if (opp.slideTimer === 0) opp.slowTimer = 140;
            damageFighter(arena, opp, 26, p, { knockback: 9, launchY: -4, heavy: false });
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
    if (!proj.hitIds) proj.hitIds = new Set();
    if (proj.boomerang && proj.life === 18) {
      proj.vx = -proj.vx;
      proj.isReturn = true;
      proj.hitIds.clear();
    }

    let remove = proj.life <= 0;
    const attacker = activeFighters.find((f) => f.id === proj.ownerId);

    for (const target of activeFighters) {
      if (target.team === proj.team || target.respawnTimer > 0) continue;
      if (proj.hitIds.has(target.id)) continue;
      if (Math.abs(proj.x - target.x) < 28 && Math.abs(proj.z - target.z) < 38 && Math.abs(target.airY) < 60) {
        proj.hitIds.add(target.id);
        const hitDmg = proj.isReturn ? Math.round(proj.damage * 0.65) : proj.damage;
        damageFighter(arena, target, hitDmg, attacker, {
          knockback: proj.knockback || 5.5,
          heavy: Boolean(proj.heavy),
          noPostInvuln: true,
          dir: proj.vx >= 0 ? 1 : -1
        });
        if (proj.slow && target.slideTimer === 0 && target.invulnTimer === 0 && target.shieldTimer === 0) {
          target.slowTimer = Math.max(target.slowTimer, proj.slow);
        }
        proj.hitsCount = (proj.hitsCount || 0) + 1;
        if (!proj.pierce || (proj.maxHits && proj.hitsCount >= proj.maxHits)) {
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
      x: Math.round(p.x * 10) / 10,
      z: Math.round(p.z * 10) / 10,
      airY: Math.round(p.airY * 10) / 10,
      vx: Math.round(p.vx * 10) / 10,
      vz: Math.round(p.vz * 10) / 10,
      vy: Math.round(p.vy * 10) / 10,
      moving: Math.abs(p.vx) > 0.35 || Math.abs(p.vz) > 0.35 || p.slideTimer > 0,
      facing: p.facing,
      hp: p.hp,
      maxHp: p.maxHp,
      attackAnim: p.attackAnim,
      skillAnim: p.skillAnim,
      slideTimer: p.slideTimer,
      hitFlashTimer: p.hitFlashTimer,
      meleeStep: p.meleeStep,
      weaponCd: p.weaponCd,
      skillCd: p.skillCd,
      shieldTimer: p.shieldTimer,
      atkBuffTimer: p.atkBuffTimer,
      invulnTimer: p.invulnTimer,
      respawnTimer: p.respawnTimer,
      kills: p.kills,
      deaths: p.deaths,
      score: p.score
    })),
    projectiles: arena.projectiles.map((pr) => ({
      id: pr.id,
      kind: pr.kind,
      x: Math.round(pr.x * 10) / 10,
      y: Math.round(pr.y * 10) / 10,
      z: Math.round(pr.z * 10) / 10,
      vx: Math.round((pr.vx || 0) * 10) / 10,
      vy: Math.round(((pr.vy || 0) + (pr.vz || 0)) * 10) / 10,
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

  socket.on('enter_brawl', ({ userId, roomCode, password, requireRoomCode }, cb) => {
    const cleanUser = String(userId || '').trim();
    const rawRoom = roomCode !== undefined ? roomCode : password;
    const cleanRoom = String(rawRoom || '').trim();

    if (!cleanUser) return cb?.({ ok: false, error: '사용자 아이디를 입력해주세요.' });

    if (requireRoomCode || cleanRoom.length > 0) {
      if (!isValidFourDigits(cleanRoom)) {
        return cb?.({ ok: false, error: '방번호는 4자리 숫자(0000~9999)로 입력해주세요.' });
      }
    }

    const { arena, team } = findArenaAndTeam(cleanRoom || null);
    let assignedRoomCode = cleanRoom;
    if (!assignedRoomCode) {
      const mateWithCode = Array.from(arena.fighters.values()).find(
        (f) => !f.isBot && f.team === team && f.roomCode
      );
      assignedRoomCode = mateWithCode ? mateWithCode.roomCode : generateTeamRoomCode();
    }

    const fighter = createFighter(socket.id, cleanUser, null, team, false);
    fighter.roomCode = assignedRoomCode;
    arena.fighters.set(socket.id, fighter);
    currentPass = arena.id;
    socket.join(arena.id);

    cb?.({
      ok: true,
      roomCode: assignedRoomCode,
      password: assignedRoomCode,
      team,
      worldWidth: ARENA_WIDTH,
      zMin: Z_MIN,
      zMax: Z_MAX
    });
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

    if (statsStore.heroes[heroKey]) {
      statsStore.heroes[heroKey].picks += 1;
      scheduleSaveStats();
    }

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
    for (const f of arena.fighters.values()) {
      if (!f.isBot && f.heroConfirmed && statsStore.heroes[f.hero]) {
        statsStore.heroes[f.hero].picks += 1;
      }
    }
    scheduleSaveStats();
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

threeDServer = init3DServer(app, io, { statsStore, scheduleSaveStats });

server.listen(PORT, '0.0.0.0', () => {
  console.log(`Avengers: Doomsday 4v4 Brawl Server (2.5D + /3d) running on http://0.0.0.0:${PORT}`);
});
