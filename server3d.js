const express = require('express');
const path = require('path');

const TICK_RATE = 30;
const ROUND_SECONDS = 150;
const TARGET_KILLS = 30;
const TEAM_SIZE = 4;
const GRAVITY = 0.044;

// 다층 3D 라트베리아 성채 광장 지형/충돌 상수 (public/3d/arena3d.js와 1:1 동일)
const MAP_3D = {
  halfW: 36,
  halfD: 26,
  pillars: [
    { x: -12, z: -9, r: 2.2, h: 7.5 },
    { x: 12, z: -9, r: 2.2, h: 7.5 },
    { x: -12, z: 9, r: 2.2, h: 7.5 },
    { x: 12, z: 9, r: 2.2, h: 7.5 }
  ],
  platforms: [
    { id: 'north', xMin: -16, xMax: 16, zMin: -25, zMax: -17, y: 3.2 },
    { id: 'south', xMin: -16, xMax: 16, zMin: 17, zMax: 25, y: 3.2 }
  ],
  ramps: [
    { id: 'nw', xMin: -24, xMax: -16, zMin: -25, zMax: -17, yStart: 0, yEnd: 3.2 },
    { id: 'ne', xMin: 16, xMax: 24, zMin: -25, zMax: -17, yStart: 3.2, yEnd: 0 },
    { id: 'sw', xMin: -24, xMax: -16, zMin: 17, zMax: 25, yStart: 0, yEnd: 3.2 },
    { id: 'se', xMin: 16, xMax: 24, zMin: 17, zMax: 25, yStart: 3.2, yEnd: 0 }
  ]
};

// 10종 영웅 × 3종 고유 무기 세트 (Slot 0: 근접 / Slot 1: 권총·보조 / Slot 2: 메인 중화기·마법)
const HERO_3D_CONFIG = {
  ironman: {
    key: 'ironman', name: '아이언맨', icon: '🦾', role: 'striker', roleName: '공격대',
    maxHp: 135, speed: 0.34, jumpPower: 0.58, doubleJump: true, accent: '#ffb703', ultCd: 175,
    ultName: '오버드라이브 유니빔', ultDesc: '전방 장거리 빔 폭격 + 5초 공증 +35%',
    weapons: [
      { slot: 0, kind: 'melee', name: '에너지 블레이드', dmg: 18, cd: 8, range: 3.9, ammo: 0, reloadTicks: 0, color: '#00f5d4' },
      { slot: 1, kind: 'pistol', name: '리펄서 건', dmg: 13, cd: 7, projSpeed: 1.55, projLife: 34, spread: 0.018, ammo: 12, reloadTicks: 34, color: '#00f5d4' },
      { slot: 2, kind: 'main', name: '헤비 플라즈마 캐논', dmg: 26, cd: 14, projSpeed: 1.8, projLife: 40, spread: 0.01, ammo: 6, reloadTicks: 48, pierce: 2, heavy: true, color: '#ffb703' }
    ]
  },
  mystique: {
    key: 'mystique', name: '미스틱', icon: '🎭', role: 'striker', roleName: '공격대',
    maxHp: 130, speed: 0.38, jumpPower: 0.62, doubleJump: true, accent: '#f8fafc', ultCd: 160,
    ultName: '팬텀 암살 돌진', ultDesc: '고속 관통 돌진 처형 + 5초 공증 +35%',
    weapons: [
      { slot: 0, kind: 'melee', name: '쉐도우 단검', dmg: 19, cd: 7, range: 3.7, ammo: 0, reloadTicks: 0, color: '#fbbf24' },
      { slot: 1, kind: 'pistol', name: '택티컬 권총', dmg: 12, cd: 6, projSpeed: 1.75, projLife: 30, spread: 0.015, ammo: 14, reloadTicks: 30, color: '#fbbf24' },
      { slot: 2, kind: 'main', name: '플라즈마 SMG', dmg: 15, cd: 5, projSpeed: 1.65, projLife: 32, spread: 0.032, ammo: 18, reloadTicks: 46, color: '#60a5fa' }
    ]
  },
  shangchi: {
    key: 'shangchi', name: '샹치', icon: '🐉', role: 'striker', roleName: '공격대',
    maxHp: 135, speed: 0.37, jumpPower: 0.61, doubleJump: true, accent: '#f59e0b', ultCd: 170,
    ultName: '텐 링즈 용신 파동', ultDesc: '전방 나선형 고리 폭격 + 5초 공증 +35%',
    weapons: [
      { slot: 0, kind: 'melee', name: '용권 쌍봉', dmg: 20, cd: 7, range: 4.1, ammo: 0, reloadTicks: 0, color: '#f59e0b' },
      { slot: 1, kind: 'pistol', name: '텐 링즈 속사탄', dmg: 13, cd: 7, projSpeed: 1.6, projLife: 34, spread: 0.018, ammo: 10, reloadTicks: 32, color: '#f59e0b' },
      { slot: 2, kind: 'main', name: '텐 링즈 캐논', dmg: 25, cd: 13, projSpeed: 1.5, projLife: 38, spread: 0.012, ammo: 6, reloadTicks: 46, pierce: 2, heavy: true, color: '#38bdf8' }
    ]
  },
  captain: {
    key: 'captain', name: '캡틴 아메리카', icon: '🔵', role: 'tank', roleName: '탱커',
    maxHp: 220, speed: 0.31, jumpPower: 0.56, doubleJump: false, accent: '#e63946', ultCd: 185,
    ultName: '비브라늄 요새', ultDesc: '아군 전체 방어막·+20 회복 + 광역 격퇴',
    weapons: [
      { slot: 0, kind: 'melee', name: '비브라늄 방패 타격', dmg: 17, cd: 8, range: 3.9, ammo: 0, reloadTicks: 0, color: '#60a5fa' },
      { slot: 1, kind: 'pistol', name: '전술 권총', dmg: 12, cd: 7, projSpeed: 1.55, projLife: 34, spread: 0.018, ammo: 12, reloadTicks: 33, color: '#e2e8f0' },
      { slot: 2, kind: 'main', name: '방패 런처', dmg: 24, cd: 16, projSpeed: 1.35, projLife: 36, spread: 0.008, ammo: 4, reloadTicks: 45, boomerang: true, pierce: 3, knockback: 0.55, heavy: true, color: '#e63946' }
    ]
  },
  thor: {
    key: 'thor', name: '토르', icon: '⚡', role: 'tank', roleName: '탱커',
    maxHp: 195, speed: 0.30, jumpPower: 0.56, doubleJump: false, accent: '#90e0ef', ultCd: 210,
    ultName: '바이프로스트 낙뢰', ultDesc: '자가회복·보호막 + 주변 적 광역 벼락 마비',
    weapons: [
      { slot: 0, kind: 'melee', name: '스톰브레이커 도끼', dmg: 19, cd: 9, range: 4.3, ammo: 0, reloadTicks: 0, color: '#90e0ef' },
      { slot: 1, kind: 'pistol', name: '라이트닝 볼트', dmg: 13, cd: 8, projSpeed: 1.75, projLife: 34, spread: 0.018, ammo: 10, reloadTicks: 34, color: '#90e0ef' },
      { slot: 2, kind: 'main', name: '천둥 해머 투척기', dmg: 27, cd: 17, projSpeed: 1.38, projLife: 36, spread: 0.008, ammo: 4, reloadTicks: 50, boomerang: true, pierce: 2, knockback: 0.6, heavy: true, color: '#4cc9f0' }
    ]
  },
  hulk: {
    key: 'hulk', name: '헐크', icon: '🟢', role: 'tank', roleName: '탱커',
    maxHp: 235, speed: 0.30, jumpPower: 0.64, doubleJump: false, accent: '#4ade80', ultCd: 195,
    ultName: '감마 월드브레이커', ultDesc: '도약 강타 에어본 + 자가회복·슈퍼아머',
    weapons: [
      { slot: 0, kind: 'melee', name: '감마 핵주먹', dmg: 21, cd: 9, range: 4.5, ammo: 0, reloadTicks: 0, color: '#4ade80' },
      { slot: 1, kind: 'pistol', name: '암석 슬링샷', dmg: 14, cd: 9, projSpeed: 1.35, projLife: 30, spread: 0.025, ammo: 8, reloadTicks: 36, color: '#a3e635' },
      { slot: 2, kind: 'main', name: '선더클랩 캐논', dmg: 28, cd: 17, projSpeed: 1.25, projLife: 28, spread: 0.01, ammo: 4, reloadTicks: 52, pierce: 3, knockback: 0.72, heavy: true, color: '#22c55e' }
    ]
  },
  cyclops: {
    key: 'cyclops', name: '사이클롭스', icon: '🕶️', role: 'mage', roleName: '마법사',
    maxHp: 125, speed: 0.33, jumpPower: 0.57, doubleJump: false, accent: '#ef4444', ultCd: 175,
    ultName: '메가 옵틱 블래스트', ultDesc: '방어막 파쇄 + 초장거리 직선 루비 빔',
    weapons: [
      { slot: 0, kind: 'melee', name: '택티컬 바톤', dmg: 15, cd: 8, range: 3.7, ammo: 0, reloadTicks: 0, color: '#ef4444' },
      { slot: 1, kind: 'pistol', name: '옵틱 펄스 권총', dmg: 13, cd: 7, projSpeed: 1.85, projLife: 36, spread: 0.012, ammo: 10, reloadTicks: 32, color: '#ff2a2a' },
      { slot: 2, kind: 'main', name: '루비 바이저 라이플', dmg: 30, cd: 15, projSpeed: 2.2, projLife: 42, spread: 0.004, ammo: 5, reloadTicks: 50, pierce: 3, heavy: true, color: '#ff1e1e' }
    ]
  },
  loki: {
    key: 'loki', name: '로키', icon: '🦌', role: 'mage', roleName: '마법사',
    maxHp: 125, speed: 0.34, jumpPower: 0.58, doubleJump: false, accent: '#facc15', ultCd: 175,
    ultName: '타임-콜랩스 마법진', ultDesc: '전방 시공간 흡입 폭발 + 환영 회피 무적',
    weapons: [
      { slot: 0, kind: 'melee', name: '에메랄드 쌍단검', dmg: 17, cd: 7, range: 3.8, ammo: 0, reloadTicks: 0, color: '#4ade80' },
      { slot: 1, kind: 'pistol', name: '비전 마법탄', dmg: 12, cd: 7, projSpeed: 1.55, projLife: 36, spread: 0.02, ammo: 12, reloadTicks: 34, pierce: 2, color: '#4ade80' },
      { slot: 2, kind: 'main', name: '셉터 스태프 블래스트', dmg: 26, cd: 14, projSpeed: 1.5, projLife: 40, spread: 0.015, ammo: 6, reloadTicks: 48, pierce: 3, heavy: true, color: '#eab308' }
    ]
  },
  invisible: {
    key: 'invisible', name: '인비저블 우먼', icon: '4️⃣', role: 'healer', roleName: '힐러',
    maxHp: 130, speed: 0.33, jumpPower: 0.58, doubleJump: false, accent: '#bae6fd', ultCd: 215,
    ultName: '생명의 포스 성역', ultDesc: '아군 전원 +34 치유·보호막 + 주변 밀침',
    weapons: [
      { slot: 0, kind: 'melee', name: '포스 배리어 엣지', dmg: 14, cd: 8, range: 3.8, ammo: 0, reloadTicks: 0, color: '#7dd3fc' },
      { slot: 1, kind: 'pistol', name: '포스 스피어 건', dmg: 11, cd: 7, projSpeed: 1.5, projLife: 34, spread: 0.016, ammo: 12, reloadTicks: 32, pierce: 2, color: '#7dd3fc' },
      { slot: 2, kind: 'main', name: '스타라이트 힐 펄스건', dmg: 19, cd: 12, projSpeed: 1.55, projLife: 38, spread: 0.012, ammo: 8, reloadTicks: 44, allyHeal: 12, heavy: true, color: '#4ade80' }
    ]
  },
  spiderman: {
    key: 'spiderman', name: '스파이더맨', icon: '🕸️', role: 'healer', roleName: '힐러',
    maxHp: 140, speed: 0.38, jumpPower: 0.64, doubleJump: true, accent: '#ef233c', ultCd: 185,
    ultName: '나노 메디-웹 지원', ultDesc: '아군 전원 +36 치유·공증 + 적 광역 속박',
    weapons: [
      { slot: 0, kind: 'melee', name: '웹-임팩트 주먹', dmg: 16, cd: 7, range: 3.9, ammo: 0, reloadTicks: 0, color: '#f8fafc' },
      { slot: 1, kind: 'pistol', name: '웹 슈터', dmg: 11, cd: 6, projSpeed: 1.65, projLife: 34, spread: 0.018, ammo: 14, reloadTicks: 30, slow: 60, color: '#f8fafc' },
      { slot: 2, kind: 'main', name: '메디-웹 런처', dmg: 18, cd: 12, projSpeed: 1.55, projLife: 36, spread: 0.015, ammo: 8, reloadTicks: 44, slow: 110, allyHeal: 10, heavy: true, color: '#38bdf8' }
    ]
  }
};

const HERO_KEYS_3D = Object.keys(HERO_3D_CONFIG);
const BLUE_BOT_NAMES = ['블루봇-1', '블루봇-2', '블루봇-3', '블루봇-4'];
const RED_BOT_NAMES = ['둠봇-1', '둠봇-2', '둠봇-3', '둠봇-4'];

function isValidFourDigits(val) {
  return typeof val === 'string' && /^\d{4}$/.test(val);
}

function getFloorHeight(x, z, curY) {
  let floorY = 0;
  for (const pl of MAP_3D.platforms) {
    if (x >= pl.xMin && x <= pl.xMax && z >= pl.zMin && z <= pl.zMax) {
      if (curY >= pl.y - 1.35) floorY = Math.max(floorY, pl.y);
    }
  }
  for (const r of MAP_3D.ramps) {
    if (x >= r.xMin && x <= r.xMax && z >= r.zMin && z <= r.zMax) {
      const t = (x - r.xMin) / (r.xMax - r.xMin);
      const ry = r.yStart + (r.yEnd - r.yStart) * t;
      if (curY >= ry - 1.5) floorY = Math.max(floorY, ry);
    }
  }
  return floorY;
}

function resolveEntityCollisions(f) {
  const rad = 0.72;
  f.x = Math.max(-MAP_3D.halfW + rad, Math.min(MAP_3D.halfW - rad, f.x));
  f.z = Math.max(-MAP_3D.halfD + rad, Math.min(MAP_3D.halfD - rad, f.z));

  for (const pil of MAP_3D.pillars) {
    if (f.y > pil.h) continue;
    const dx = f.x - pil.x;
    const dz = f.z - pil.z;
    const dist = Math.hypot(dx, dz);
    const minDist = pil.r + rad;
    if (dist < minDist) {
      const nx = dist > 0.001 ? dx / dist : 1;
      const nz = dist > 0.001 ? dz / dist : 0;
      f.x = pil.x + nx * minDist;
      f.z = pil.z + nz * minDist;
    }
  }
}

function hitsMapObstacle(x, y, z) {
  if (Math.abs(x) > MAP_3D.halfW || Math.abs(z) > MAP_3D.halfD || y < 0) return true;
  for (const pil of MAP_3D.pillars) {
    if (y <= pil.h && Math.hypot(x - pil.x, z - pil.z) < pil.r) return true;
  }
  for (const pl of MAP_3D.platforms) {
    if (x >= pl.xMin && x <= pl.xMax && z >= pl.zMin && z <= pl.zMax && y <= pl.y && y >= 0) {
      return true;
    }
  }
  return false;
}

function spawnPoint(team) {
  const x = team === 'blue' ? -28 + (Math.random() - 0.5) * 6 : 28 + (Math.random() - 0.5) * 6;
  const z = (Math.random() - 0.5) * 16;
  return { x, y: 0, z, yaw: team === 'blue' ? -Math.PI / 2 : Math.PI / 2 };
}

function getClientHeroList() {
  return HERO_KEYS_3D.map((k) => {
    const h = HERO_3D_CONFIG[k];
    return {
      key: h.key,
      name: h.name,
      icon: h.icon,
      role: h.role,
      roleName: h.roleName,
      maxHp: h.maxHp,
      accent: h.accent,
      ultName: h.ultName,
      ultDesc: h.ultDesc,
      weapons: h.weapons.map((w) => ({
        slot: w.slot,
        kind: w.kind,
        name: w.name,
        ammo: w.ammo,
        reloadTicks: w.reloadTicks,
        color: w.color
      }))
    };
  });
}

function init3DServer(app, io, { statsStore, scheduleSaveStats }) {
  app.use('/vendor/three', express.static(path.join(__dirname, 'node_modules', 'three', 'build')));
  app.get(['/3d', '/3d/'], (_req, res) => {
    res.sendFile(path.join(__dirname, 'public', '3d.html'));
  });
  app.get('/api/3d/config', (_req, res) => {
    res.json({ map: MAP_3D, heroes: getClientHeroList() });
  });

  const io3d = io.of('/3d');
  const arenas3d = new Map();
  let nextArenaSeq = 1;

  function recordHeroPick(heroKey, isBot) {
    if (!statsStore || !statsStore.heroes[heroKey]) return;
    if (isBot) statsStore.heroes[heroKey].botPicks += 1;
    else statsStore.heroes[heroKey].picks += 1;
    scheduleSaveStats();
  }

  function createFighter3D(id, nickname, heroKey, team, isBot = false) {
    const cfg = HERO_3D_CONFIG[heroKey] || HERO_3D_CONFIG.ironman;
    const sp = spawnPoint(team);
    return {
      id,
      nickname: (nickname || '영웅').slice(0, 12),
      hero: heroKey || 'ironman',
      heroConfirmed: Boolean(heroKey),
      team,
      isBot,
      roomCode: '',
      x: sp.x,
      y: sp.y,
      z: sp.z,
      vx: 0,
      vy: 0,
      vz: 0,
      yaw: sp.yaw,
      pitch: 0,
      hp: cfg.maxHp,
      maxHp: cfg.maxHp,
      weaponSlot: 1, // 기본 시작 무기: 권총/보조 (Q/E 또는 1/2/3 교체)
      ammo: [0, cfg.weapons[1].ammo, cfg.weapons[2].ammo],
      maxAmmo: [0, cfg.weapons[1].ammo, cfg.weapons[2].ammo],
      fireCd: 0,
      swapCd: 0,
      reloadTimer: 0,
      reloadDuration: 0,
      attackAnim: 0,
      meleeStep: 0,
      meleeWindow: 0,
      rollTimer: 0,
      rollCd: 0,
      rollDirX: 0,
      rollDirZ: -1,
      invulnTimer: 45,
      dodgePopupCd: 0,
      hitFlashTimer: 0,
      hitStunTimer: 0,
      shieldTimer: 0,
      atkBuffTimer: 0,
      slowTimer: 0,
      ultCd: 0,
      ultAnim: 0,
      pendingUlt: null,
      jumpsLeft: cfg.doubleJump ? 2 : 1,
      grounded: true,
      respawnTimer: 0,
      comboCount: 0,
      comboTimer: 0,
      kills: 0,
      deaths: 0,
      score: 0,
      ads: false,
      prevJump: false,
      prevRoll: false,
      prevReload: false,
      prevUlt: false,
      input: {
        w: false, a: false, s: false, d: false,
        jump: false, fire: false, ads: false,
        roll: false, reload: false, ult: false,
        yaw: sp.yaw, pitch: 0
      }
    };
  }

  function applyHeroSelection(f, heroKey) {
    const cfg = HERO_3D_CONFIG[heroKey];
    const sp = spawnPoint(f.team);
    f.hero = heroKey;
    f.heroConfirmed = true;
    f.maxHp = cfg.maxHp;
    f.hp = cfg.maxHp;
    f.weaponSlot = 1;
    f.ammo = [0, cfg.weapons[1].ammo, cfg.weapons[2].ammo];
    f.maxAmmo = [0, cfg.weapons[1].ammo, cfg.weapons[2].ammo];
    f.reloadTimer = 0;
    f.reloadDuration = 0;
    f.x = sp.x;
    f.y = sp.y;
    f.z = sp.z;
    f.vx = 0;
    f.vy = 0;
    f.vz = 0;
    f.yaw = sp.yaw;
    f.pitch = 0;
    f.invulnTimer = 45;
    f.jumpsLeft = cfg.doubleJump ? 2 : 1;
  }

  function createArena3D(id) {
    return {
      id,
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

  function generateRoomCode() {
    const used = new Set();
    for (const a of arenas3d.values()) {
      for (const f of a.fighters.values()) {
        if (!f.isBot && f.roomCode) used.add(f.roomCode);
      }
    }
    for (let i = 0; i < 40; i++) {
      const code = String(1000 + Math.floor(Math.random() * 9000));
      if (!used.has(code)) return code;
    }
    return String(1000 + Math.floor(Math.random() * 9000));
  }

  function findArenaAndTeam(roomCode) {
    if (roomCode) {
      for (const arena of arenas3d.values()) {
        const humans = Array.from(arena.fighters.values()).filter((f) => !f.isBot);
        const same = humans.find((f) => f.roomCode === roomCode);
        if (same) {
          const teamCount = humans.filter((f) => f.team === same.team).length;
          if (teamCount < TEAM_SIZE) return { arena, team: same.team };
        }
      }
    }
    for (const arena of arenas3d.values()) {
      const humans = Array.from(arena.fighters.values()).filter((f) => !f.isBot);
      if (humans.length < TEAM_SIZE * 2) {
        const blue = humans.filter((f) => f.team === 'blue').length;
        const red = humans.filter((f) => f.team === 'red').length;
        const team = blue < red ? 'blue' : red < blue ? 'red' : Math.random() < 0.5 ? 'blue' : 'red';
        return { arena, team };
      }
    }
    const id = `arena3d_${nextArenaSeq++}`;
    const arena = createArena3D(id);
    arenas3d.set(id, arena);
    return { arena, team: Math.random() < 0.5 ? 'blue' : 'red' };
  }

  function syncTeamBots(arena, team, targetSize) {
    const members = Array.from(arena.fighters.values()).filter((f) => f.team === team);
    const humans = members.filter((f) => !f.isBot && f.heroConfirmed);
    const bots = members.filter((f) => f.isBot);
    const needed = Math.max(0, targetSize - humans.length);

    if (bots.length < needed) {
      const names = team === 'blue' ? BLUE_BOT_NAMES : RED_BOT_NAMES;
      for (let i = bots.length; i < needed; i++) {
        const botId = `bot3d_${team}_${arena.nextEntityId++}`;
        const hero = HERO_KEYS_3D[Math.floor(Math.random() * HERO_KEYS_3D.length)];
        const bot = createFighter3D(botId, names[i % names.length], hero, team, true);
        arena.fighters.set(botId, bot);
        recordHeroPick(hero, true);
      }
    } else if (bots.length > needed) {
      for (let i = 0; i < bots.length - needed; i++) {
        arena.fighters.delete(bots[i].id);
      }
    }
  }

  function syncAllBots(arena) {
    const confirmed = Array.from(arena.fighters.values()).filter((f) => !f.isBot && f.heroConfirmed);
    if (confirmed.length === 0) {
      for (const [id, f] of arena.fighters.entries()) {
        if (f.isBot) arena.fighters.delete(id);
      }
      return;
    }
    const blue = confirmed.filter((f) => f.team === 'blue').length;
    const red = confirmed.filter((f) => f.team === 'red').length;
    const target = Math.min(TEAM_SIZE, Math.max(blue, red));
    syncTeamBots(arena, 'blue', target);
    syncTeamBots(arena, 'red', target);
  }

  function resetRound(arena) {
    arena.status = 'playing';
    arena.projectiles = [];
    arena.effects = [{ type: 'banner', text: `3D 팀 난투극 시작! 먼저 ${TARGET_KILLS}킬 달성 팀 승리!` }];
    arena.blueKills = 0;
    arena.redKills = 0;
    arena.timeTicks = ROUND_SECONDS * TICK_RATE;
    arena.tickCount = 0;
    for (const f of arena.fighters.values()) {
      const cfg = HERO_3D_CONFIG[f.hero] || HERO_3D_CONFIG.ironman;
      const sp = spawnPoint(f.team);
      f.x = sp.x; f.y = sp.y; f.z = sp.z;
      f.vx = 0; f.vy = 0; f.vz = 0;
      f.yaw = sp.yaw; f.pitch = 0;
      f.hp = cfg.maxHp; f.maxHp = cfg.maxHp;
      f.ammo = [0, cfg.weapons[1].ammo, cfg.weapons[2].ammo];
      f.fireCd = 0; f.swapCd = 0; f.reloadTimer = 0; f.reloadDuration = 0;
      f.rollTimer = 0; f.rollCd = 0; f.ultCd = 0; f.ultAnim = 0; f.pendingUlt = null;
      f.invulnTimer = 45; f.shieldTimer = 0; f.atkBuffTimer = 0; f.slowTimer = 0;
      f.hitFlashTimer = 0; f.hitStunTimer = 0; f.respawnTimer = 0;
      f.comboCount = 0; f.comboTimer = 0; f.meleeStep = 0; f.meleeWindow = 0;
      f.kills = 0; f.deaths = 0; f.score = 0;
    }
    syncAllBots(arena);
  }

  function healFighter(arena, target, amount, healer) {
    if (target.respawnTimer > 0) return;
    const before = target.hp;
    target.hp = Math.min(target.maxHp, target.hp + amount);
    target.slowTimer = 0;
    const actual = target.hp - before;
    if (healer && actual > 0) healer.score += actual;
    arena.effects.push({
      type: 'heal_impact',
      x: target.x,
      y: target.y + 2.3,
      z: target.z,
      value: amount
    });
  }

  function damageFighter(arena, target, amount, attacker, opts = {}) {
    if (target.respawnTimer > 0) return;
    if (attacker && attacker.team === target.team) return;

    if (target.invulnTimer > 0 || target.shieldTimer > 0) {
      if (target.rollTimer > 0 && target.dodgePopupCd <= 0) {
        target.dodgePopupCd = 20;
        arena.effects.push({ type: 'dodge', x: target.x, y: target.y + 2.4, z: target.z });
      }
      return;
    }

    let dmg = amount;
    if (attacker && attacker.atkBuffTimer > 0) dmg = Math.round(dmg * 1.35);

    const { knockback = 0.25, launchY = 0, heavy = false, dirX = 0, dirZ = 0, noPostInvuln = false } = opts;
    const len = Math.hypot(dirX, dirZ);
    const nx = len > 0.01 ? dirX / len : (attacker ? (target.x - attacker.x) / (Math.hypot(target.x - attacker.x, target.z - attacker.z) || 1) : 0);
    const nz = len > 0.01 ? dirZ / len : (attacker ? (target.z - attacker.z) / (Math.hypot(target.x - attacker.x, target.z - attacker.z) || 1) : 0);

    target.hp = Math.max(0, target.hp - dmg);
    target.vx += nx * knockback;
    target.vz += nz * knockback;
    if (launchY > 0) {
      target.vy = Math.max(target.vy, launchY);
      target.grounded = false;
    }
    target.hitFlashTimer = heavy ? 8 : 5;
    target.hitStunTimer = heavy ? 7 : 2;
    if (!noPostInvuln && heavy) target.invulnTimer = Math.max(target.invulnTimer, 8);

    let combo = 1;
    if (attacker) {
      attacker.score += dmg;
      attacker.comboCount = attacker.comboTimer > 0 ? attacker.comboCount + 1 : 1;
      attacker.comboTimer = 65;
      combo = attacker.comboCount;
    }

    const killed = target.hp <= 0;
    arena.effects.push({
      type: 'hit_impact',
      x: target.x,
      y: target.y + 1.8,
      z: target.z,
      value: dmg,
      attackerId: attacker ? attacker.id : null,
      targetId: target.id,
      hero: attacker ? attacker.hero : 'ironman',
      heavy: heavy || killed,
      killed,
      combo
    });

    if (killed) {
      target.pendingUlt = null;
      target.reloadTimer = 0;
      target.deaths += 1;
      target.respawnTimer = 3 * TICK_RATE;
      if (statsStore && statsStore.heroes[target.hero]) {
        statsStore.heroes[target.hero].allDeaths += 1;
        if (!target.isBot) statsStore.heroes[target.hero].humanDeaths += 1;
      }
      if (attacker) {
        attacker.kills += 1;
        attacker.score += 100;
        if (statsStore && statsStore.heroes[attacker.hero]) {
          statsStore.heroes[attacker.hero].allKills += 1;
          if (!attacker.isBot) statsStore.heroes[attacker.hero].humanKills += 1;
        }
        if (attacker.team === 'blue') arena.blueKills += 1;
        else arena.redKills += 1;
        arena.effects.push({
          type: 'banner',
          text: `${attacker.nickname} → ${target.nickname} 처치! (블루 ${arena.blueKills} : ${arena.redKills} 레드)`
        });
      }
      scheduleSaveStats();
      arena.effects.push({ type: 'explosion', x: target.x, y: target.y + 1.2, z: target.z, color: '#ff9f1c' });
    }
  }

  function startReload(arena, f) {
    const cfg = HERO_3D_CONFIG[f.hero] || HERO_3D_CONFIG.ironman;
    const w = cfg.weapons[f.weaponSlot];
    if (!w || w.kind === 'melee' || f.reloadTimer > 0) return false;
    if (f.ammo[f.weaponSlot] >= w.ammo) return false;
    f.reloadTimer = w.reloadTicks;
    f.reloadDuration = w.reloadTicks;
    arena.effects.push({ type: 'reload_start', playerId: f.id, slot: f.weaponSlot, x: f.x, y: f.y + 1.6, z: f.z });
    return true;
  }

  function switchWeapon(arena, f, nextSlot) {
    const slot = ((nextSlot % 3) + 3) % 3;
    if (slot === f.weaponSlot || f.swapCd > 0) return;
    f.weaponSlot = slot;
    f.swapCd = 3;
    f.reloadTimer = 0;
    f.reloadDuration = 0;
    f.fireCd = Math.max(f.fireCd, 4);
    arena.effects.push({ type: 'weapon_swap', playerId: f.id, slot });
  }

  function updateBotAI(arena, bot, active, tickCount) {
    const enemies = active.filter((o) => o.team !== bot.team && o.respawnTimer === 0);
    if (enemies.length === 0) {
      bot.input.w = bot.input.a = bot.input.s = bot.input.d = bot.input.fire = false;
      return;
    }
    let target = enemies[0];
    let minD = Math.hypot(target.x - bot.x, target.z - bot.z);
    for (const e of enemies) {
      const d = Math.hypot(e.x - bot.x, e.z - bot.z);
      if (d < minD) { minD = d; target = e; }
    }

    const dx = target.x - bot.x;
    const dz = target.z - bot.z;
    const dy = (target.y + 1.2) - (bot.y + 1.3);
    bot.input.yaw = Math.atan2(-dx, -dz);
    bot.input.pitch = Math.max(-0.45, Math.min(0.45, Math.atan2(dy, Math.max(1, minD))));

    const cfg = HERO_3D_CONFIG[bot.hero] || HERO_3D_CONFIG.ironman;
    if (minD < 4.5) {
      if (bot.weaponSlot !== 0 && tickCount % 18 === 0) switchWeapon(arena, bot, 0);
    } else if (minD < 15) {
      if (bot.weaponSlot === 0 && tickCount % 15 === 0) switchWeapon(arena, bot, 1);
    } else {
      if (bot.weaponSlot !== 2 && tickCount % 22 === 0) switchWeapon(arena, bot, 2);
    }

    const prefDist = bot.weaponSlot === 0 ? 2.5 : cfg.role === 'tank' ? 8 : 13;
    bot.input.w = minD > prefDist + 1.2;
    bot.input.s = minD < prefDist - 2.0;
    bot.input.a = Math.sin(tickCount * 0.04 + bot.x * 0.1) > 0.35;
    bot.input.d = Math.sin(tickCount * 0.04 + bot.x * 0.1) < -0.35;
    bot.input.fire = minD < (bot.weaponSlot === 0 ? 4.4 : 34) && tickCount % 3 === 0;
    bot.input.ads = false;
    bot.input.roll = minD < 11 && tickCount % 95 === 0;
    bot.input.jump = tickCount % 140 === 0;
    const allyHurt = cfg.role === 'healer' && active.some((a) => a.team === bot.team && a.respawnTimer === 0 && a.hp < a.maxHp * 0.72);
    bot.input.ult = bot.ultCd <= 0 && (allyHurt || (minD < 16 && tickCount % 70 === 0));
    if (bot.weaponSlot > 0 && bot.ammo[bot.weaponSlot] <= 0) startReload(arena, bot);
  }

  function finishRound(arena, active, reason) {
    arena.status = 'finished';
    const winnerTeam = arena.blueKills > arena.redKills ? 'blue' : arena.redKills > arena.blueKills ? 'red' : 'draw';
    if (statsStore) {
      statsStore.totalCompletedRounds += 1;
      for (const f of active) {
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
    }
    const leaderboard = active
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
    io3d.to(arena.id).emit('brawl_over_3d', {
      leaderboard,
      reason,
      winnerTeam,
      blueKills: arena.blueKills,
      redKills: arena.redKills
    });
  }

  function updateArena3D(arena) {
    if (arena.status !== 'playing') return;
    arena.tickCount++;
    arena.timeTicks--;
    const active = Array.from(arena.fighters.values()).filter((f) => f.heroConfirmed);
    if (active.length === 0) return;

    if (arena.blueKills >= TARGET_KILLS || arena.redKills >= TARGET_KILLS) {
      finishRound(arena, active, `${arena.blueKills >= TARGET_KILLS ? '블루팀' : '레드팀'} ${TARGET_KILLS}킬 달성!`);
      return;
    }
    if (arena.timeTicks <= 0) {
      finishRound(arena, active, '제한 시간 종료!');
      return;
    }

    for (const f of active) {
      if (f.respawnTimer > 0) {
        f.respawnTimer--;
        if (f.respawnTimer === 0) {
          const cfg = HERO_3D_CONFIG[f.hero] || HERO_3D_CONFIG.ironman;
          const sp = spawnPoint(f.team);
          f.x = sp.x; f.y = sp.y; f.z = sp.z;
          f.vx = 0; f.vy = 0; f.vz = 0;
          f.hp = f.maxHp;
          f.ammo = [0, cfg.weapons[1].ammo, cfg.weapons[2].ammo];
          f.reloadTimer = 0;
          f.invulnTimer = 45;
        }
        continue;
      }

      if (f.isBot) updateBotAI(arena, f, active, arena.tickCount);
      const cfg = HERO_3D_CONFIG[f.hero] || HERO_3D_CONFIG.ironman;

      if (f.fireCd > 0) f.fireCd--;
      if (f.swapCd > 0) f.swapCd--;
      if (f.attackAnim > 0) f.attackAnim--;
      if (f.rollTimer > 0) f.rollTimer--;
      if (f.rollCd > 0) f.rollCd--;
      if (f.invulnTimer > 0) f.invulnTimer--;
      if (f.dodgePopupCd > 0) f.dodgePopupCd--;
      if (f.hitFlashTimer > 0) f.hitFlashTimer--;
      if (f.hitStunTimer > 0) f.hitStunTimer--;
      if (f.shieldTimer > 0) f.shieldTimer--;
      if (f.atkBuffTimer > 0) f.atkBuffTimer--;
      if (f.slowTimer > 0) f.slowTimer--;
      if (f.ultCd > 0) f.ultCd--;
      if (f.ultAnim > 0) f.ultAnim--;
      if (f.meleeWindow > 0) {
        f.meleeWindow--;
        if (f.meleeWindow === 0) f.meleeStep = 0;
      }
      if (f.comboTimer > 0) {
        f.comboTimer--;
        if (f.comboTimer === 0) f.comboCount = 0;
      }

      if (f.reloadTimer > 0) {
        f.reloadTimer--;
        if (f.reloadTimer === 0) {
          const w = cfg.weapons[f.weaponSlot];
          if (w && w.kind !== 'melee') {
            f.ammo[f.weaponSlot] = w.ammo;
            arena.effects.push({ type: 'reload_done', playerId: f.id, slot: f.weaponSlot });
          }
        }
      }

      f.yaw = Number(f.input.yaw) || 0;
      f.pitch = Math.max(-0.65, Math.min(0.72, Number(f.input.pitch) || 0));
      f.ads = Boolean(f.input.ads) && f.rollTimer === 0;

      const fwdX = -Math.sin(f.yaw);
      const fwdZ = -Math.cos(f.yaw);
      const rightX = Math.cos(f.yaw);
      const rightZ = -Math.sin(f.yaw);

      let moveX = 0;
      let moveZ = 0;
      if (f.input.w) { moveX += fwdX; moveZ += fwdZ; }
      if (f.input.s) { moveX -= fwdX; moveZ -= fwdZ; }
      if (f.input.d) { moveX += rightX; moveZ += rightZ; }
      if (f.input.a) { moveX -= rightX; moveZ -= rightZ; }
      const moveLen = Math.hypot(moveX, moveZ);
      if (moveLen > 0) { moveX /= moveLen; moveZ /= moveLen; }

      // C키 방향성 3D 구르기 (스태미나 없음, 쿨타임 1.1초, 순수 회피 무적)
      if (f.input.roll && !f.prevRoll && f.rollCd <= 0) {
        const rx = moveLen > 0 ? moveX : fwdX;
        const rz = moveLen > 0 ? moveZ : fwdZ;
        f.rollDirX = rx;
        f.rollDirZ = rz;
        f.rollTimer = 15;
        f.rollCd = 34;
        f.invulnTimer = Math.max(f.invulnTimer, 20);
        f.attackAnim = 0;
        f.reloadTimer = 0;
        f.reloadDuration = 0;
        f.vx = rx * 0.72;
        f.vz = rz * 0.72;
        arena.effects.push({ type: 'roll', playerId: f.id, x: f.x, y: f.y + 0.4, z: f.z, color: cfg.accent });
      }
      f.prevRoll = f.input.roll;

      // R키 수동 리로드
      if (f.input.reload && !f.prevReload && f.rollTimer === 0) {
        startReload(arena, f);
      }
      f.prevReload = f.input.reload;

      const speedFactor = (f.slowTimer > 0 ? 0.5 : 1) * (f.ads ? 0.68 : 1);
      if (f.rollTimer > 0) {
        f.vx = f.rollDirX * (0.48 + (f.rollTimer / 15) * 0.24);
        f.vz = f.rollDirZ * (0.48 + (f.rollTimer / 15) * 0.24);
      } else if (f.hitStunTimer > 0) {
        f.vx *= 0.85;
        f.vz *= 0.85;
      } else {
        const targetVx = moveX * cfg.speed * speedFactor;
        const targetVz = moveZ * cfg.speed * speedFactor;
        f.vx = f.vx * 0.45 + targetVx * 0.55;
        f.vz = f.vz * 0.45 + targetVz * 0.55;
      }

      if (f.input.jump && !f.prevJump && f.jumpsLeft > 0 && f.rollTimer === 0) {
        f.vy = cfg.jumpPower;
        f.grounded = false;
        f.jumpsLeft--;
      }
      f.prevJump = f.input.jump;
      if (f.hero === 'ironman' && f.input.jump && f.vy < -0.06) f.vy = -0.06;

      f.vy -= GRAVITY;
      f.x += f.vx;
      f.z += f.vz;
      f.y += f.vy;

      const floorY = getFloorHeight(f.x, f.z, f.y - f.vy);
      if (f.y <= floorY) {
        f.y = floorY;
        f.vy = 0;
        f.grounded = true;
        f.jumpsLeft = cfg.doubleJump ? 2 : 1;
      } else {
        f.grounded = false;
      }
      resolveEntityCollisions(f);

      const allies = active.filter((a) => a.team === f.team && a.respawnTimer === 0);
      const enemies = active.filter((o) => o.team !== f.team && o.respawnTimer === 0);

      // 좌클릭 공격/슈팅 (구르기·리로드 중 잠금)
      if (f.input.fire && f.fireCd <= 0 && f.rollTimer === 0 && f.reloadTimer === 0 && f.hitStunTimer === 0) {
        const w = cfg.weapons[f.weaponSlot];
        if (w.kind === 'melee') {
          f.meleeStep = f.meleeWindow > 0 ? (f.meleeStep % 3) + 1 : 1;
          f.meleeWindow = 28;
          const isFinisher = f.meleeStep === 3;
          f.fireCd = isFinisher ? w.cd + 6 : w.cd;
          f.attackAnim = isFinisher ? 13 : 9;
          f.vx += fwdX * (isFinisher ? 0.36 : 0.18);
          f.vz += fwdZ * (isFinisher ? 0.36 : 0.18);

          const mult = isFinisher ? 1.8 : f.meleeStep === 2 ? 1.25 : 1.0;
          const dmg = Math.round(w.dmg * mult);

          arena.effects.push({
            type: 'melee_swing',
            playerId: f.id,
            x: f.x + fwdX * 1.4,
            y: f.y + 1.45,
            z: f.z + fwdZ * 1.4,
            yaw: f.yaw,
            step: f.meleeStep,
            hero: f.hero,
            color: w.color
          });

          for (const opp of enemies) {
            const dx = opp.x - f.x;
            const dz = opp.z - f.z;
            const dist = Math.hypot(dx, dz);
            if (dist < w.range && Math.abs(opp.y - f.y) < 2.6) {
              const dot = dist > 0.01 ? (dx * fwdX + dz * fwdZ) / dist : 1;
              if (dot > 0.25 || dist < 1.6) {
                damageFighter(arena, opp, dmg, f, {
                  knockback: isFinisher ? 0.62 : 0.24,
                  launchY: isFinisher ? 0.38 : 0,
                  heavy: isFinisher,
                  dirX: fwdX,
                  dirZ: fwdZ
                });
              }
            }
          }
        } else {
          if (f.ammo[f.weaponSlot] <= 0) {
            startReload(arena, f);
          } else {
            f.ammo[f.weaponSlot] -= 1;
            f.fireCd = w.cd;
            f.attackAnim = 7;

            const sp = (f.ads ? 0.32 : 1) * (w.spread || 0.015);
            const ryaw = f.yaw + (Math.random() - 0.5) * sp;
            const rpitch = f.pitch + (Math.random() - 0.5) * sp;
            const aimX = -Math.sin(ryaw) * Math.cos(rpitch);
            const aimY = Math.sin(rpitch);
            const aimZ = -Math.cos(ryaw) * Math.cos(rpitch);

            arena.projectiles.push({
              id: arena.nextEntityId++,
              ownerId: f.id,
              team: f.team,
              hero: f.hero,
              kind: w.slot === 2 ? `${f.hero}_main` : 'bullet',
              x: f.x + rightX * 0.48 + aimX * 1.1,
              y: f.y + 1.55 + aimY * 0.5,
              z: f.z + rightZ * 0.48 + aimZ * 1.1,
              vx: aimX * w.projSpeed,
              vy: aimY * w.projSpeed,
              vz: aimZ * w.projSpeed,
              damage: w.dmg,
              knockback: w.knockback || 0.18,
              heavy: Boolean(w.heavy),
              pierce: w.pierce || 1,
              boomerang: Boolean(w.boomerang),
              slow: w.slow || 0,
              allyHeal: w.allyHeal || 0,
              life: w.projLife || 34,
              maxLife: w.projLife || 34,
              hitIds: new Set(),
              color: w.color
            });
            arena.effects.push({
              type: 'muzzle',
              playerId: f.id,
              x: f.x + rightX * 0.5 + aimX * 1.25,
              y: f.y + 1.55 + aimY * 0.5,
              z: f.z + rightZ * 0.5 + aimZ * 1.25,
              color: w.color
            });
            if (f.ammo[f.weaponSlot] <= 0) startReload(arena, f);
          }
        }
      }

      // 0.27초(8틱) 예고 후 공격형 필살기 발동
      if (f.pendingUlt) {
        f.pendingUlt.timer--;
        if (f.pendingUlt.timer <= 0) {
          const uy = f.pendingUlt.yaw;
          const ufx = -Math.sin(uy);
          const ufz = -Math.cos(uy);
          f.pendingUlt = null;

          if (f.hero === 'ironman' || f.hero === 'cyclops' || f.hero === 'shangchi') {
            const beamLen = f.hero === 'cyclops' ? 30 : f.hero === 'ironman' ? 24 : 20;
            const beamDmg = f.hero === 'cyclops' ? 58 : f.hero === 'ironman' ? 50 : 48;
            if (f.hero !== 'cyclops') f.atkBuffTimer = 155;
            arena.effects.push({
              type: 'ult_beam',
              hero: f.hero,
              x: f.x,
              y: f.y + 1.6,
              z: f.z,
              yaw: uy,
              length: beamLen,
              color: cfg.accent
            });
            for (const opp of enemies) {
              const dx = opp.x - f.x;
              const dz = opp.z - f.z;
              const proj = dx * ufx + dz * ufz;
              const perp = Math.abs(dx * ufz - dz * ufx);
              if (proj > -1 && proj < beamLen && perp < 2.6 && Math.abs(opp.y - f.y) < 3.6) {
                if (f.hero === 'cyclops' && opp.rollTimer === 0) opp.shieldTimer = 0;
                damageFighter(arena, opp, beamDmg, f, { knockback: 0.72, launchY: 0.34, heavy: true, dirX: ufx, dirZ: ufz });
              }
            }
          } else if (f.hero === 'mystique') {
            f.atkBuffTimer = 155;
            f.invulnTimer = Math.max(f.invulnTimer, 24);
            const sx = f.x; const sz = f.z;
            f.x += ufx * 11; f.z += ufz * 11;
            resolveEntityCollisions(f);
            arena.effects.push({ type: 'ult_dash', x1: sx, z1: sz, x2: f.x, z2: f.z, y: f.y + 1.4, color: '#fbbf24' });
            for (const opp of enemies) {
              const minX = Math.min(sx, f.x) - 2.4; const maxX = Math.max(sx, f.x) + 2.4;
              const minZ = Math.min(sz, f.z) - 2.4; const maxZ = Math.max(sz, f.z) + 2.4;
              if (opp.x >= minX && opp.x <= maxX && opp.z >= minZ && opp.z <= maxZ) {
                const exec = Math.round((opp.maxHp - opp.hp) * 0.28);
                damageFighter(arena, opp, 42 + exec, f, { knockback: 0.65, launchY: 0.35, heavy: true, dirX: ufx, dirZ: ufz });
              }
            }
          } else if (f.hero === 'thor') {
            f.shieldTimer = 75;
            healFighter(arena, f, 24, f);
            arena.effects.push({ type: 'ult_aoe', hero: 'thor', x: f.x, y: f.y + 0.4, z: f.z, radius: 11, color: '#90e0ef' });
            for (const opp of enemies) {
              if (Math.hypot(opp.x - f.x, opp.z - f.z) < 11) {
                if (opp.rollTimer === 0) opp.slowTimer = 95;
                damageFighter(arena, opp, 30, f, { knockback: 0.55, launchY: 0.36, heavy: true });
              }
            }
          } else if (f.hero === 'hulk') {
            f.x += ufx * 5.5; f.z += ufz * 5.5;
            resolveEntityCollisions(f);
            f.shieldTimer = 72;
            healFighter(arena, f, 28, f);
            arena.effects.push({ type: 'ult_aoe', hero: 'hulk', x: f.x, y: f.y + 0.4, z: f.z, radius: 11.5, color: '#4ade80' });
            for (const opp of enemies) {
              if (Math.hypot(opp.x - f.x, opp.z - f.z) < 11.5) {
                if (opp.rollTimer === 0) opp.slowTimer = 100;
                damageFighter(arena, opp, 36, f, { knockback: 0.72, launchY: 0.48, heavy: true });
              }
            }
          } else if (f.hero === 'loki') {
            const vx = f.x + ufx * 8;
            const vz = f.z + ufz * 8;
            f.invulnTimer = Math.max(f.invulnTimer, 24);
            arena.effects.push({ type: 'ult_aoe', hero: 'loki', x: vx, y: f.y + 0.5, z: vz, radius: 11, color: '#22c55e' });
            for (const opp of enemies) {
              if (Math.hypot(opp.x - vx, opp.z - vz) < 11) {
                if (opp.rollTimer === 0) { opp.shieldTimer = 0; opp.slowTimer = 135; }
                damageFighter(arena, opp, 52, f, { knockback: 0.5, launchY: 0.3, heavy: true, dirX: vx - opp.x, dirZ: vz - opp.z });
              }
            }
          }
        }
      }

      // F키 역할군 필살기 발동
      if (f.input.ult && !f.prevUlt && f.ultCd <= 0 && !f.pendingUlt && f.rollTimer === 0) {
        f.ultCd = cfg.ultCd;
        f.ultAnim = 24;
        if (['ironman', 'cyclops', 'shangchi', 'mystique', 'thor', 'hulk', 'loki'].includes(f.hero)) {
          f.pendingUlt = { timer: 8, yaw: f.yaw };
          arena.effects.push({
            type: 'skill_charge',
            hero: f.hero,
            x: f.x,
            y: f.y + 1.5,
            z: f.z,
            yaw: f.yaw,
            color: cfg.accent
          });
        } else if (f.hero === 'captain') {
          arena.effects.push({ type: 'ult_aoe', hero: 'captain', x: f.x, y: f.y + 0.4, z: f.z, radius: 12, color: '#4ea8de' });
          for (const ally of allies) {
            ally.shieldTimer = Math.max(ally.shieldTimer, 96);
            healFighter(arena, ally, 20, f);
          }
          for (const opp of enemies) {
            if (Math.hypot(opp.x - f.x, opp.z - f.z) < 12) {
              if (opp.rollTimer === 0) opp.slowTimer = 100;
              damageFighter(arena, opp, 30, f, { knockback: 0.78, launchY: 0.35, heavy: true });
            }
          }
        } else if (f.hero === 'invisible') {
          arena.effects.push({ type: 'heal_wave', x: f.x, y: f.y + 0.5, z: f.z, radius: 13, color: '#4ade80' });
          for (const ally of allies) {
            healFighter(arena, ally, 34, f);
            ally.shieldTimer = Math.max(ally.shieldTimer, 36);
          }
          for (const opp of enemies) {
            if (Math.hypot(opp.x - f.x, opp.z - f.z) < 9.5) {
              damageFighter(arena, opp, 16, f, { knockback: 0.6, launchY: 0.2, heavy: false });
            }
          }
        } else if (f.hero === 'spiderman') {
          arena.effects.push({ type: 'heal_wave', x: f.x, y: f.y + 0.5, z: f.z, radius: 13, color: '#38bdf8' });
          for (const ally of allies) {
            healFighter(arena, ally, 36, f);
            ally.atkBuffTimer = Math.max(ally.atkBuffTimer, 110);
          }
          for (const opp of enemies) {
            if (Math.hypot(opp.x - f.x, opp.z - f.z) < 11) {
              if (opp.rollTimer === 0) opp.slowTimer = 140;
              damageFighter(arena, opp, 24, f, { knockback: 0.38, launchY: 0.2, heavy: false });
            }
          }
        }
      }
      f.prevUlt = f.input.ult;
    }

    // 3D 투사체 이동 및 지형/플레이어 충돌
    for (let i = arena.projectiles.length - 1; i >= 0; i--) {
      const pr = arena.projectiles[i];
      pr.x += pr.vx;
      pr.y += pr.vy;
      pr.z += pr.vz;
      pr.life--;

      if (pr.boomerang && pr.life === Math.floor(pr.maxLife / 2)) {
        pr.vx = -pr.vx; pr.vy = -pr.vy; pr.vz = -pr.vz;
        pr.isReturn = true;
        pr.hitIds.clear();
      }

      let remove = pr.life <= 0 || hitsMapObstacle(pr.x, pr.y, pr.z);
      const attacker = active.find((a) => a.id === pr.ownerId);

      if (!remove) {
        for (const t of active) {
          if (t.respawnTimer > 0 || pr.hitIds.has(t.id) || t.id === pr.ownerId) continue;
          if (Math.hypot(pr.x - t.x, pr.z - t.z) < 1.35 && pr.y >= t.y - 0.3 && pr.y <= t.y + 2.9) {
            if (t.team === pr.team) {
              if (pr.allyHeal > 0) {
                pr.hitIds.add(t.id);
                healFighter(arena, t, pr.allyHeal, attacker);
                remove = true;
                break;
              }
              continue;
            }
            pr.hitIds.add(t.id);
            const dmg = pr.isReturn ? Math.round(pr.damage * 0.65) : pr.damage;
            damageFighter(arena, t, dmg, attacker, {
              knockback: pr.knockback,
              heavy: pr.heavy,
              noPostInvuln: true,
              dirX: pr.vx,
              dirZ: pr.vz
            });
            if (pr.slow && t.rollTimer === 0 && t.invulnTimer === 0 && t.shieldTimer === 0) {
              t.slowTimer = Math.max(t.slowTimer, pr.slow);
            }
            if (pr.hitIds.size >= (pr.pierce || 1)) {
              remove = true;
              break;
            }
          }
        }
      }
      if (remove) arena.projectiles.splice(i, 1);
    }

    io3d.to(arena.id).emit('brawl_state_3d', {
      timeLeft: Math.ceil(arena.timeTicks / TICK_RATE),
      blueKills: arena.blueKills,
      redKills: arena.redKills,
      targetKills: TARGET_KILLS,
      participantCount: active.length,
      players: active.map((p) => ({
        id: p.id,
        nickname: p.nickname,
        hero: p.hero,
        team: p.team,
        isBot: p.isBot,
        x: Math.round(p.x * 100) / 100,
        y: Math.round(p.y * 100) / 100,
        z: Math.round(p.z * 100) / 100,
        vx: Math.round(p.vx * 100) / 100,
        vy: Math.round(p.vy * 100) / 100,
        vz: Math.round(p.vz * 100) / 100,
        yaw: Math.round(p.yaw * 1000) / 1000,
        pitch: Math.round(p.pitch * 1000) / 1000,
        hp: p.hp,
        maxHp: p.maxHp,
        weaponSlot: p.weaponSlot,
        ammo: p.ammo,
        maxAmmo: p.maxAmmo,
        reloadTimer: p.reloadTimer,
        reloadDuration: p.reloadDuration,
        attackAnim: p.attackAnim,
        meleeStep: p.meleeStep,
        rollTimer: p.rollTimer,
        rollCd: p.rollCd,
        rollDirX: Math.round(p.rollDirX * 100) / 100,
        rollDirZ: Math.round(p.rollDirZ * 100) / 100,
        ultCd: p.ultCd,
        ultAnim: p.ultAnim,
        ads: p.ads,
        grounded: p.grounded,
        hitFlashTimer: p.hitFlashTimer,
        invulnTimer: p.invulnTimer,
        shieldTimer: p.shieldTimer,
        atkBuffTimer: p.atkBuffTimer,
        slowTimer: p.slowTimer,
        respawnTimer: p.respawnTimer,
        kills: p.kills,
        deaths: p.deaths,
        score: p.score
      })),
      projectiles: arena.projectiles.map((pr) => ({
        id: pr.id,
        kind: pr.kind,
        x: Math.round(pr.x * 100) / 100,
        y: Math.round(pr.y * 100) / 100,
        z: Math.round(pr.z * 100) / 100,
        vx: Math.round(pr.vx * 100) / 100,
        vy: Math.round(pr.vy * 100) / 100,
        vz: Math.round(pr.vz * 100) / 100,
        color: pr.color
      })),
      effects: arena.effects
    });
    arena.effects = [];
  }

  setInterval(() => {
    for (const arena of arenas3d.values()) updateArena3D(arena);
  }, 1000 / TICK_RATE);

  io3d.on('connection', (socket) => {
    let currentArenaId = null;
    socket.emit('init_config_3d', { map: MAP_3D, heroes: getClientHeroList() });

    socket.on('enter_brawl_3d', ({ userId, roomCode, requireRoomCode }, cb) => {
      const cleanUser = String(userId || '').trim();
      const cleanRoom = String(roomCode || '').trim();
      if (!cleanUser) return cb?.({ ok: false, error: '사용자 아이디를 입력해주세요.' });
      if ((requireRoomCode || cleanRoom.length > 0) && !isValidFourDigits(cleanRoom)) {
        return cb?.({ ok: false, error: '방번호는 4자리 숫자(0000~9999)로 입력해주세요.' });
      }
      const { arena, team } = findArenaAndTeam(cleanRoom || null);
      let assignedCode = cleanRoom;
      if (!assignedCode) {
        const mate = Array.from(arena.fighters.values()).find((f) => !f.isBot && f.team === team && f.roomCode);
        assignedCode = mate ? mate.roomCode : generateRoomCode();
      }
      const fighter = createFighter3D(socket.id, cleanUser, null, team, false);
      fighter.roomCode = assignedCode;
      arena.fighters.set(socket.id, fighter);
      currentArenaId = arena.id;
      socket.join(arena.id);
      cb?.({ ok: true, roomCode: assignedCode, team, map: MAP_3D, heroes: getClientHeroList() });
    });

    socket.on('join_battle_3d', (heroKey, cb) => {
      const arena = arenas3d.get(currentArenaId);
      if (!arena) return cb?.({ ok: false });
      const f = arena.fighters.get(socket.id);
      if (!f || !HERO_3D_CONFIG[heroKey]) return cb?.({ ok: false });
      applyHeroSelection(f, heroKey);
      recordHeroPick(heroKey, false);
      if (arena.status === 'finished') {
        resetRound(arena);
      } else {
        syncAllBots(arena);
        arena.effects.push({
          type: 'banner',
          text: `${f.nickname}(${HERO_3D_CONFIG[heroKey].name}) ${f.team === 'blue' ? '블루팀' : '레드팀'} 3D 전장 합류!`
        });
      }
      cb?.({ ok: true, myId: socket.id, team: f.team, hero: heroKey });
    });

    socket.on('input_3d', (inp) => {
      const arena = arenas3d.get(currentArenaId);
      if (!arena) return;
      const f = arena.fighters.get(socket.id);
      if (!f || !f.heroConfirmed || !inp) return;
      f.input = {
        w: Boolean(inp.w), a: Boolean(inp.a), s: Boolean(inp.s), d: Boolean(inp.d),
        jump: Boolean(inp.jump), fire: Boolean(inp.fire), ads: Boolean(inp.ads),
        roll: Boolean(inp.roll), reload: Boolean(inp.reload), ult: Boolean(inp.ult),
        yaw: Number(inp.yaw) || 0,
        pitch: Number(inp.pitch) || 0
      };
    });

    socket.on('swap_weapon_3d', (payload) => {
      const arena = arenas3d.get(currentArenaId);
      if (!arena) return;
      const f = arena.fighters.get(socket.id);
      if (!f || !f.heroConfirmed) return;
      if (payload && typeof payload.slot === 'number') {
        switchWeapon(arena, f, payload.slot);
      } else if (payload && typeof payload.delta === 'number') {
        switchWeapon(arena, f, f.weaponSlot + (payload.delta >= 0 ? 1 : -1));
      }
    });

    socket.on('restart_brawl_3d', () => {
      const arena = arenas3d.get(currentArenaId);
      if (!arena) return;
      for (const f of arena.fighters.values()) {
        if (!f.isBot && f.heroConfirmed) recordHeroPick(f.hero, false);
      }
      resetRound(arena);
      io3d.to(arena.id).emit('brawl_restarted_3d');
    });

    function leave() {
      if (!currentArenaId) return;
      const arena = arenas3d.get(currentArenaId);
      socket.leave(currentArenaId);
      currentArenaId = null;
      if (!arena) return;
      const f = arena.fighters.get(socket.id);
      arena.fighters.delete(socket.id);
      const humansLeft = Array.from(arena.fighters.values()).filter((p) => !p.isBot);
      if (humansLeft.length === 0) {
        arenas3d.delete(arena.id);
      } else {
        if (f && f.heroConfirmed) {
          arena.effects.push({ type: 'banner', text: `${f.nickname}님이 퇴장했습니다.` });
        }
        syncAllBots(arena);
      }
    }

    socket.on('leave_brawl_3d', leave);
    socket.on('disconnect', leave);
  });

  return {
    getActiveArenaCount: () => arenas3d.size
  };
}

module.exports = { init3DServer, MAP_3D, HERO_3D_CONFIG };
