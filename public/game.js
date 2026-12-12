const socket = io();

// 화면 DOM
const screenAuth = document.getElementById('screen-auth');
const screenSelect = document.getElementById('screen-select');
const screenGame = document.getElementById('screen-game');

// 입장 화면 DOM
const inputUserId = document.getElementById('input-userid');
const inputPass = document.getElementById('input-pass');
const btnEnter = document.getElementById('btn-enter');
const btnFriendToggle = document.getElementById('btn-friend-toggle');
const friendRoomBox = document.getElementById('friend-room-box');
const btnRoomEnter = document.getElementById('btn-room-enter');
const authError = document.getElementById('auth-error');

// 영웅 선택 화면 DOM
const heroCards = document.querySelectorAll('#hero-cards .hero-card');
const btnConfirmHero = document.getElementById('btn-confirm-hero');
const btnCopyInviteSel = document.getElementById('btn-copy-invite-sel');

// 인게임 HUD DOM
const hudParticipants = document.getElementById('hud-participants');
const hudBlueKills = document.getElementById('hud-blue-kills');
const hudRedKills = document.getElementById('hud-red-kills');
const hudTimer = document.getElementById('hud-timer');
const btnCopyInvite = document.getElementById('btn-copy-invite');
const btnMute = document.getElementById('btn-mute');
const btnHomeMute = document.getElementById('btn-home-mute');
const btnOpenExit = document.getElementById('btn-open-exit');

// 나가기 확인 & 리더보드 오버레이 DOM
const exitOverlay = document.getElementById('exit-overlay');
const btnExitCancel = document.getElementById('btn-exit-cancel');
const btnExitConfirm = document.getElementById('btn-exit-confirm');
const resultOverlay = document.getElementById('result-overlay');
const resultDesc = document.getElementById('result-desc');
const resultScores = document.getElementById('result-scores');
const btnRestart = document.getElementById('btn-restart');
const btnGoHome = document.getElementById('btn-go-home');
const toastEl = document.getElementById('toast');

const canvasStage = document.getElementById('canvas-stage');
const canvas = document.getElementById('game-canvas');
const ctx = canvas.getContext('2d', { alpha: false });
const joystickZone = document.getElementById('joystick-zone');
const joystickKnob = document.getElementById('joystick-knob');

const HERO_NAMES_KO = {
  ironman: '아이언맨',
  captain: '캡틴 아메리카',
  thor: '토르',
  hulk: '헐크',
  shangchi: '샹치',
  spiderman: '스파이더맨',
  cyclops: '사이클롭스',
  loki: '로키',
  mystique: '미스틱',
  invisible: '인비저블 우먼'
};

const HERO_ROLES_KO = {
  ironman: '공격대',
  mystique: '공격대',
  shangchi: '공격대',
  captain: '탱커',
  thor: '탱커',
  hulk: '탱커',
  cyclops: '마법사',
  loki: '마법사',
  invisible: '힐러',
  spiderman: '힐러'
};

// 상태 변수
let selectedHero = 'ironman';
let myRoomCode = '';
let worldWidth = 1400;
let zMin = 250;
let zMax = 575;
let cameraX = 0;
let latestState = null;
let prevPlayerPos = new Map();
const interpPlayers = new Map();
const interpProjectiles = new Map();
let lastFrameTime = 0;
let soundEnabled = true;
let animFrame = 0;

// 로컬 시각 이펙트 & 2.5D 파티클
const floatingTexts = [];
const visualEffects = [];
const particles = [];
const afterimages = [];
const ambientEmbers = Array.from({ length: 34 }, (_, i) => ({
  x: (i * 97) % 960,
  y: (i * 53) % 500,
  size: 1.5 + (i % 3),
  speedY: -0.4 - (i % 4) * 0.25,
  speedX: (i % 2 === 0 ? 1 : -1) * 0.35
}));
let screenShake = 0;
let hitStopFrames = 0;
let myComboCount = 0;
let myComboTimer = 0;
let myComboPop = 0;
let bannerText = '';
let bannerTimer = 0;

function spawnParticles(x, y, color, count = 12, speed = 5) {
  for (let i = 0; i < count; i++) {
    const angle = Math.random() * Math.PI * 2;
    const spd = (0.4 + Math.random() * 0.8) * speed;
    particles.push({
      x,
      y,
      vx: Math.cos(angle) * spd,
      vy: Math.sin(angle) * spd - 1.5,
      size: 2 + Math.random() * 3.5,
      color,
      life: 16 + Math.floor(Math.random() * 14),
      maxLife: 30
    });
  }
}

function openFriendRoomBox(focusInput = false) {
  if (!friendRoomBox) return;
  friendRoomBox.classList.remove('hidden');
  if (btnFriendToggle) btnFriendToggle.classList.add('active');
  if (focusInput && inputPass) {
    setTimeout(() => inputPass.focus(), 30);
  }
}

if (btnFriendToggle && friendRoomBox) {
  btnFriendToggle.addEventListener('click', () => {
    const isHidden = friendRoomBox.classList.contains('hidden');
    authError.textContent = '';
    if (isHidden) {
      openFriendRoomBox(true);
    } else {
      friendRoomBox.classList.add('hidden');
      btnFriendToggle.classList.remove('active');
    }
  });
}

// URL 파라미터 (?room=1234 또는 기존 ?pw=1234) 자동 입력 및 방번호 칸 자동 펼침
const urlParams = new URLSearchParams(window.location.search);
const presetRoom = urlParams.get('room') || urlParams.get('pw');
if (presetRoom) {
  inputPass.value = presetRoom.replace(/\D/g, '').slice(0, 4);
  if (inputPass.value) {
    openFriendRoomBox(false);
  }
}

inputPass.addEventListener('input', () => {
  inputPass.value = inputPass.value.replace(/\D/g, '').slice(0, 4);
});

heroCards.forEach((card) => {
  card.addEventListener('click', () => {
    heroCards.forEach((c) => c.classList.remove('selected'));
    card.classList.add('selected');
    selectedHero = card.dataset.hero;
  });
});

function isMobileViewport() {
  return window.matchMedia('(max-width: 920px), (hover: none) and (pointer: coarse)').matches;
}

function resizeCanvasToStage() {
  if (!screenGame.classList.contains('active') || !canvasStage) return;
  if (!isMobileViewport()) {
    if (canvas.width !== 960 || canvas.height !== 600) {
      canvas.width = 960;
      canvas.height = 600;
    }
    return;
  }

  const rect = canvasStage.getBoundingClientRect();
  if (rect.width < 40 || rect.height < 40) return;
  const aspect = rect.width / rect.height;

  let targetW;
  let targetH;
  if (aspect >= 1) {
    // 가로(Landscape) 화면: 세로 600 고정 + 화면 비율 1:1 매칭 와이드 시야
    targetH = 600;
    targetW = Math.round(targetH * aspect);
  } else {
    // 세로(Portrait) 화면: 상하 확장 시야로 중앙 전투 필드 + 하단 조이스틱 오버레이 공간 동시 확보
    targetW = 480;
    targetH = Math.round(targetW / aspect);
    if (targetH < 620) {
      targetH = 620;
      targetW = Math.round(targetH * aspect);
    }
  }

  if (Math.abs(canvas.width - targetW) > 2 || Math.abs(canvas.height - targetH) > 2) {
    canvas.width = targetW;
    canvas.height = targetH;
  }
}

window.addEventListener('resize', resizeCanvasToStage);
window.addEventListener('orientationchange', () => {
  setTimeout(resizeCanvasToStage, 80);
  setTimeout(resizeCanvasToStage, 260);
});

function showScreen(screen) {
  [screenAuth, screenSelect, screenGame].forEach((s) => s.classList.remove('active'));
  screen.classList.add('active');
  document.body.classList.toggle('in-game', screen === screenGame);
  if (screen === screenGame) {
    requestAnimationFrame(resizeCanvasToStage);
  }
}

function showToast(msg) {
  toastEl.textContent = msg;
  toastEl.classList.remove('hidden');
  clearTimeout(showToast._t);
  showToast._t = setTimeout(() => toastEl.classList.add('hidden'), 2400);
}

// 시네마틱 오디오 엔진 연동 (홈 화면 = 영화 OST / 인게임 = 고속 배틀 BGM)
function playSfx(kind) {
  if (window.DoomAudio) window.DoomAudio.playSfx(kind);
}

function toggleSound() {
  soundEnabled = !soundEnabled;
  if (window.DoomAudio) window.DoomAudio.setEnabled(soundEnabled);
  if (btnMute) btnMute.textContent = soundEnabled ? '🔊 소리 켜짐' : '🔇 소리 꺼짐';
  if (btnHomeMute) btnHomeMute.textContent = soundEnabled ? '🔊 배경음악 켜짐' : '🔇 배경음악 꺼짐';
}

btnMute.addEventListener('click', toggleSound);
if (btnHomeMute) btnHomeMute.addEventListener('click', toggleSound);

// 브라우저 첫 터치/클릭/키입력 시 홈 화면 영화 OST 자동 재생
function unlockHomeOst() {
  if (!screenGame.classList.contains('active') && window.DoomAudio) {
    if (window.DoomAudio.getCurrentTrack() !== 'home') {
      window.DoomAudio.startHomeOst();
    }
  }
}
window.addEventListener('pointerdown', unlockHomeOst, { passive: true });
window.addEventListener('keydown', unlockHomeOst, { passive: true });

function copyInvite() {
  const shareUrl = `${window.location.origin}${window.location.pathname}?room=${myRoomCode}`;
  const text = `[어벤져스: 둠스데이 난투극] 같이 붙자!\n접속 링크: ${shareUrl}\n방번호(4자리): ${myRoomCode}`;
  navigator.clipboard.writeText(text).then(
    () => showToast(`초대 문구가 복사되었습니다! (방번호: ${myRoomCode})`),
    () => prompt('아래 문구를 복사해서 친구에게 보내세요:', text)
  );
}

btnCopyInviteSel.addEventListener('click', copyInvite);
btnCopyInvite.addEventListener('click', copyInvite);

// 1. 난투극 바로입장 / 친구와 함께하기(방번호 입장)
function handleEnter(requireRoomCode = false) {
  const userId = inputUserId.value.trim();
  const roomBoxOpen = friendRoomBox && !friendRoomBox.classList.contains('hidden');
  const roomCode = roomBoxOpen ? inputPass.value.trim() : '';
  authError.textContent = '';

  socket.emit('enter_brawl', { userId, roomCode, requireRoomCode }, (res) => {
    if (!res || !res.ok) {
      authError.textContent = res?.error || '입장에 실패했습니다.';
      return;
    }
    myRoomCode = res.roomCode || res.password || '';
    worldWidth = res.worldWidth;
    zMin = res.zMin;
    zMax = res.zMax;
    showScreen(screenSelect);
    playSfx('ui');
    if (window.DoomAudio) window.DoomAudio.startHomeOst();
  });
}

btnEnter.addEventListener('click', () => handleEnter(false));
if (btnRoomEnter) {
  btnRoomEnter.addEventListener('click', () => handleEnter(true));
}
inputUserId.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') {
    const roomBoxOpen = friendRoomBox && !friendRoomBox.classList.contains('hidden') && inputPass.value.trim().length > 0;
    handleEnter(roomBoxOpen);
  }
});
inputPass.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') handleEnter(true);
});

// 2. 영웅 선택 후 즉시 난투극 출격
btnConfirmHero.addEventListener('click', () => {
  socket.emit('join_battle', selectedHero, (res) => {
    if (!res || !res.ok) return;
    worldWidth = res.worldWidth;
    zMin = res.zMin;
    zMax = res.zMax;
    resultOverlay.classList.add('hidden');
    showScreen(screenGame);
    playSfx('fanfare');
    if (window.DoomAudio) window.DoomAudio.startBgm();
  });
});

btnRestart.addEventListener('click', () => {
  socket.emit('restart_brawl');
});

if (btnGoHome) {
  btnGoHome.addEventListener('click', confirmExitBrawl);
}

socket.on('brawl_restarted', () => {
  resultOverlay.classList.add('hidden');
  playSfx('fanfare');
  if (window.DoomAudio) window.DoomAudio.startBgm();
});

// 입력 처리 (벨트스크롤 4방향 이동 + 별도 점프)
const inputState = {
  left: false,
  right: false,
  up: false,
  down: false,
  jump: false,
  attack: false,
  skill: false,
  dash: false
};

function sendInput() {
  if (!screenGame.classList.contains('active')) return;
  socket.emit('player_input', inputState);
}

const keyMap = {
  ArrowLeft: 'left',
  KeyA: 'left',
  ArrowRight: 'right',
  KeyD: 'right',
  ArrowUp: 'up',
  KeyW: 'up',
  ArrowDown: 'down',
  KeyS: 'down',
  Space: 'jump',
  KeyJ: 'attack',
  KeyZ: 'attack',
  KeyK: 'skill',
  KeyX: 'skill',
  ShiftLeft: 'dash',
  ShiftRight: 'dash',
  KeyL: 'dash',
  KeyC: 'dash'
};

let joyPointerId = null;

function resetJoystickVisual() {
  joyPointerId = null;
  if (joystickZone) joystickZone.classList.remove('active');
  if (joystickKnob) joystickKnob.style.transform = 'translate3d(0px, 0px, 0)';
}

function resetInputState() {
  resetJoystickVisual();
  document.querySelectorAll('#touch-controls button.pressed').forEach((b) => b.classList.remove('pressed'));
  Object.keys(inputState).forEach((k) => {
    inputState[k] = false;
  });
  sendInput();
}

function confirmExitBrawl() {
  resetInputState();
  exitOverlay.classList.add('hidden');
  resultOverlay.classList.add('hidden');
  latestState = null;
  interpPlayers.clear();
  interpProjectiles.clear();
  if (window.DoomAudio) window.DoomAudio.startHomeOst();
  socket.emit('leave_brawl');
  showScreen(screenAuth);
}

btnExitCancel.addEventListener('click', () => {
  exitOverlay.classList.add('hidden');
});

btnExitConfirm.addEventListener('click', confirmExitBrawl);

if (btnOpenExit) {
  btnOpenExit.addEventListener('click', () => {
    resetInputState();
    exitOverlay.classList.remove('hidden');
  });
}

window.addEventListener('keydown', (e) => {
  if (!screenGame.classList.contains('active')) return;
  if (e.key === 'Escape') {
    e.preventDefault();
    if (exitOverlay.classList.contains('hidden')) {
      resetInputState();
      exitOverlay.classList.remove('hidden');
    } else {
      confirmExitBrawl();
    }
    return;
  }
  if (!exitOverlay.classList.contains('hidden')) return;
  const action = keyMap[e.code];
  if (action) {
    e.preventDefault();
    if (!inputState[action]) {
      inputState[action] = true;
      sendInput();
    }
  }
});

window.addEventListener('keyup', (e) => {
  const action = keyMap[e.code];
  if (action && inputState[action]) {
    inputState[action] = false;
    sendInput();
  }
});

// 모바일 동그란 가상 아날로그 조이스틱 (멀티터치 분리 지원)
if (joystickZone && joystickKnob) {
  const applyJoystickPoint = (clientX, clientY) => {
    const rect = joystickZone.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const maxR = rect.width * 0.33;

    let dx = clientX - cx;
    let dy = clientY - cy;
    const dist = Math.hypot(dx, dy);
    if (dist > maxR && dist > 0) {
      dx = (dx / dist) * maxR;
      dy = (dy / dist) * maxR;
    }

    joystickKnob.style.transform = `translate3d(${dx.toFixed(1)}px, ${dy.toFixed(1)}px, 0)`;

    const deadzone = rect.width * 0.11;
    let nextLeft = false;
    let nextRight = false;
    let nextUp = false;
    let nextDown = false;

    if (dist > deadzone) {
      const nx = dx / dist;
      const ny = dy / dist;
      nextLeft = nx < -0.36;
      nextRight = nx > 0.36;
      nextUp = ny < -0.36;
      nextDown = ny > 0.36;
    }

    if (
      inputState.left !== nextLeft ||
      inputState.right !== nextRight ||
      inputState.up !== nextUp ||
      inputState.down !== nextDown
    ) {
      inputState.left = nextLeft;
      inputState.right = nextRight;
      inputState.up = nextUp;
      inputState.down = nextDown;
      sendInput();
    }
  };

  const endJoystick = (e) => {
    if (joyPointerId === null || e.pointerId !== joyPointerId) return;
    resetJoystickVisual();
    if (inputState.left || inputState.right || inputState.up || inputState.down) {
      inputState.left = false;
      inputState.right = false;
      inputState.up = false;
      inputState.down = false;
      sendInput();
    }
  };

  joystickZone.addEventListener('pointerdown', (e) => {
    if (joyPointerId !== null) return;
    e.preventDefault();
    joyPointerId = e.pointerId;
    joystickZone.classList.add('active');
    try {
      joystickZone.setPointerCapture(e.pointerId);
    } catch (_) {}
    applyJoystickPoint(e.clientX, e.clientY);
  });

  joystickZone.addEventListener('pointermove', (e) => {
    if (e.pointerId !== joyPointerId) return;
    e.preventDefault();
    applyJoystickPoint(e.clientX, e.clientY);
  });

  joystickZone.addEventListener('pointerup', endJoystick);
  joystickZone.addEventListener('pointercancel', endJoystick);
  joystickZone.addEventListener('lostpointercapture', endJoystick);
  joystickZone.addEventListener('contextmenu', (e) => e.preventDefault());
}

// 우측 하단 원형 아케이드 액션 버튼 (포인터 캡처로 연타·드래그 이탈 방지)
document.querySelectorAll('#touch-controls button[data-key]').forEach((btn) => {
  const key = btn.dataset.key;
  let btnPointerId = null;

  const press = (e) => {
    e.preventDefault();
    btnPointerId = e.pointerId;
    btn.classList.add('pressed');
    try {
      btn.setPointerCapture(e.pointerId);
    } catch (_) {}
    if (!inputState[key]) {
      inputState[key] = true;
      sendInput();
    }
  };

  const release = (e) => {
    if (btnPointerId !== null && e.pointerId !== undefined && e.pointerId !== btnPointerId) return;
    e.preventDefault();
    btnPointerId = null;
    btn.classList.remove('pressed');
    if (inputState[key]) {
      inputState[key] = false;
      sendInput();
    }
  };

  btn.addEventListener('pointerdown', press);
  btn.addEventListener('pointerup', release);
  btn.addEventListener('pointercancel', release);
  btn.addEventListener('lostpointercapture', release);
  btn.addEventListener('contextmenu', (e) => e.preventDefault());
});

// 난투극 상태 수신 + 60/120Hz 부드러운 보간 타겟 갱신
socket.on('brawl_state', (state) => {
  latestState = state;
  worldWidth = state.worldWidth || worldWidth;
  zMin = state.zMin || zMin;
  zMax = state.zMax || zMax;

  const pktNow = performance.now();
  const seenPlayers = new Set();
  for (const sp of state.players) {
    seenPlayers.add(sp.id);
    const existing = interpPlayers.get(sp.id);
    if (!existing || Math.hypot(sp.x - existing.renderX, sp.z - existing.renderZ) > 160) {
      interpPlayers.set(sp.id, {
        ...sp,
        targetX: sp.x,
        targetZ: sp.z,
        targetAirY: sp.airY,
        renderX: sp.x,
        renderZ: sp.z,
        renderAirY: sp.airY,
        packetTime: pktNow
      });
    } else {
      const rx = existing.renderX;
      const rz = existing.renderZ;
      const rAir = existing.renderAirY;
      Object.assign(existing, sp);
      existing.targetX = sp.x;
      existing.targetZ = sp.z;
      existing.targetAirY = sp.airY;
      existing.renderX = rx;
      existing.renderZ = rz;
      existing.renderAirY = rAir;
      existing.packetTime = pktNow;
    }
  }
  for (const id of interpPlayers.keys()) {
    if (!seenPlayers.has(id)) interpPlayers.delete(id);
  }

  const seenProj = new Set();
  for (const pr of state.projectiles) {
    seenProj.add(pr.id);
    const existing = interpProjectiles.get(pr.id);
    if (!existing || Math.hypot(pr.x - existing.renderX, pr.y - existing.renderY) > 180) {
      interpProjectiles.set(pr.id, {
        ...pr,
        targetX: pr.x,
        targetY: pr.y,
        renderX: pr.x,
        renderY: pr.y,
        packetTime: pktNow
      });
    } else {
      const rx = existing.renderX;
      const ry = existing.renderY;
      Object.assign(existing, pr);
      existing.targetX = pr.x;
      existing.targetY = pr.y;
      existing.renderX = rx;
      existing.renderY = ry;
      existing.packetTime = pktNow;
    }
  }
  for (const id of interpProjectiles.keys()) {
    if (!seenProj.has(id)) interpProjectiles.delete(id);
  }

  hudParticipants.textContent = state.participantCount;
  hudBlueKills.textContent = state.blueKills ?? 0;
  hudRedKills.textContent = state.redKills ?? 0;
  const mins = String(Math.floor(state.timeLeft / 60)).padStart(2, '0');
  const secs = String(state.timeLeft % 60).padStart(2, '0');
  hudTimer.textContent = `${mins}:${secs}`;

  for (const eff of state.effects) {
    if (eff.type === 'banner') {
      bannerText = eff.text;
      bannerTimer = 100;
      playSfx('ui');
    } else if (eff.type === 'hit_impact' || eff.type === 'dmg') {
      const isMine = eff.attackerId === socket.id;
      const isHeavy = Boolean(eff.heavy);
      floatingTexts.push({
        x: eff.x + (Math.random() - 0.5) * 18,
        y: eff.y - 16,
        text: isHeavy ? `-${eff.value}!` : `-${eff.value}`,
        color: isHeavy ? '#ffd166' : '#ff4d6d',
        size: isHeavy ? 20 : 15,
        life: 34
      });

      const sparkCols = {
        thor: '#90e0ef',
        captain: '#60a5fa',
        hulk: '#4ade80',
        ironman: '#00f5d4',
        shangchi: '#f59e0b',
        cyclops: '#ff2a2a',
        loki: '#4ade80',
        spiderman: '#f8fafc',
        mystique: '#fbbf24',
        invisible: '#7dd3fc'
      };
      const pCol = sparkCols[eff.hero] || '#ff4d6d';
      spawnParticles(eff.x, eff.y, pCol, isHeavy ? 16 : 9, isHeavy ? 6.5 : 4.5);
      visualEffects.push({
        type: 'hero_spark',
        x: eff.x,
        y: eff.y,
        hero: eff.hero || 'ironman',
        heavy: isHeavy,
        life: 14,
        maxLife: 14
      });

      if (window.DoomAudio && window.DoomAudio.playHeroHitSfx) {
        window.DoomAudio.playHeroHitSfx(eff.hero, isHeavy);
      } else {
        playSfx('hit');
      }

      if (eff.killed && window.DoomAudio && window.DoomAudio.playKillStinger) {
        window.DoomAudio.playKillStinger();
      }

      if (isMine) {
        myComboCount = eff.combo || myComboCount + 1;
        myComboTimer = 95;
        myComboPop = 8;
        screenShake = Math.max(screenShake, isHeavy ? 13 : 5);
        if (isHeavy) {
          hitStopFrames = Math.max(hitStopFrames, eff.killed ? 4 : 3);
        }
      }
    } else if (eff.type === 'heal_impact') {
      floatingTexts.push({
        x: eff.x + (Math.random() - 0.5) * 14,
        y: eff.y - 14,
        text: `+${eff.value} HP`,
        color: '#4ade80',
        size: 18,
        life: 38
      });
      spawnParticles(eff.x, eff.y, '#4ade80', 12, 4.5);
    } else if (eff.type === 'heal_wave') {
      playSfx('heal');
      visualEffects.push({ ...eff, life: 24, maxLife: 24 });
    } else if (eff.type === 'skill_charge') {
      playSfx('charge');
      visualEffects.push({ ...eff, life: 9, maxLife: 9 });
    } else if (eff.type === 'dodge') {
      playSfx('dodge');
      floatingTexts.push({
        x: eff.x,
        y: eff.y - 8,
        text: '⚡ 회피!',
        color: '#38bdf8',
        size: 19,
        life: 32
      });
      spawnParticles(eff.x, eff.y + 16, '#38bdf8', 10, 4.5);
    } else if (eff.type === 'melee_swing') {
      playSfx('punch');
      visualEffects.push({ ...eff, life: 10, maxLife: 10 });
    } else {
      visualEffects.push({ ...eff, life: 20, maxLife: 20 });
      if (eff.type === 'explosion') {
        playSfx('explosion');
        spawnParticles(eff.x, eff.y, eff.color || '#ff9f1c', 18, 6.5);
        screenShake = Math.max(screenShake, 8);
      }
      if (eff.type === 'unibeam' || eff.type === 'bifrost' || eff.type === 'opticbeam' || eff.type === 'thunder' || eff.type === 'tenrings_blast') {
        playSfx(eff.type === 'thunder' ? 'thunder' : 'beam');
        screenShake = Math.max(screenShake, 12);
        if (eff.type === 'thunder') spawnParticles(eff.x, eff.y, '#90e0ef', 16, 6);
        if (eff.type === 'tenrings_blast') spawnParticles(eff.x, eff.y, '#f59e0b', 18, 6.5);
      }
      if (eff.type === 'shockwave' || eff.type === 'webblast') {
        playSfx('shockwave');
        screenShake = Math.max(screenShake, 7);
        spawnParticles(eff.x, eff.y, eff.color || '#90e0ef', 16, 6);
      }
      if (eff.type === 'dash' || eff.type === 'slide') {
        playSfx('slide');
        const dir = eff.facing || 1;
        // 저자세 슬라이딩 궤적을 따라 바닥 가까이 2단 잔상 생성
        afterimages.push({ x: eff.x, y: eff.y, facing: dir, color: eff.color, isSlide: eff.type === 'slide', life: 13 });
        afterimages.push({ x: eff.x + dir * 24, y: eff.y, facing: dir, color: eff.color, isSlide: eff.type === 'slide', life: 16 });
        spawnParticles(eff.x - dir * 8, eff.y - 4, '#cbd5e1', 10, 4.2);
      }
    }
  }
});

// 게임 종료 -> 4:4 리더보드 표시
socket.on('brawl_over', ({ leaderboard, reason, winnerTeam, blueKills, redKills }) => {
  resultOverlay.classList.remove('hidden');
  const winText = winnerTeam === 'blue' ? '🔵 블루팀 승리!' : winnerTeam === 'red' ? '🔴 레드팀 승리!' : '🤝 무승부!';
  resultDesc.textContent = `${winText} · ${reason || ''} (블루 ${blueKills ?? 0} : ${redKills ?? 0} 레드)`;
  resultScores.innerHTML = '';

  leaderboard.forEach((entry, idx) => {
    const row = document.createElement('div');
    row.className = `lb-row${idx === 0 ? ' top-rank' : ''}`;
    const medal = idx === 0 ? '🥇 ' : idx === 1 ? '🥈 ' : idx === 2 ? '🥉 ' : `${idx + 1}위 `;
    const teamColor = entry.team === 'blue' ? '#4cc9f0' : '#ff4d6d';
    const teamTag = entry.team === 'blue' ? '[블루]' : '[레드]';
    row.innerHTML = `
      <span>${medal}<strong style="color:${teamColor}">${teamTag}</strong> ${entry.nickname}</span>
      <span>${HERO_NAMES_KO[entry.hero] || ''}</span>
      <span>${entry.kills} / ${entry.deaths}</span>
      <span>${entry.score}점</span>
    `;
    resultScores.appendChild(row);
  });
});

// ========================
// 2.5D 벨트스크롤 배경
// ========================
function drawBackground(camX) {
  // 1) 다크 에메랄드 인커전 하늘 + 간헐적 원경 번개 섬광
  const lightningFlash = animFrame % 230 < 4 ? 0.16 : 0;
  const grad = ctx.createLinearGradient(0, 0, 0, zMin);
  grad.addColorStop(0, '#07110b');
  grad.addColorStop(0.5, '#13261b');
  grad.addColorStop(0.85, '#1d192a');
  grad.addColorStop(1, '#261d24');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, canvas.width, zMin);

  if (lightningFlash > 0) {
    ctx.fillStyle = `rgba(112, 224, 0, ${lightningFlash})`;
    ctx.fillRect(0, 0, canvas.width, zMin);
  }

  // 2) 멀티버스 인커전 균열 + 이중 에너지 링 (0.08x)
  const portalX = 680 - camX * 0.08;
  const pulse = Math.sin(animFrame * 0.05) * 7;
  ctx.save();
  const portalGlow = ctx.createRadialGradient(portalX, 95, 10, portalX, 95, 175 + pulse);
  portalGlow.addColorStop(0, 'rgba(112, 224, 0, 0.42)');
  portalGlow.addColorStop(0.55, 'rgba(56, 176, 0, 0.16)');
  portalGlow.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = portalGlow;
  ctx.fillRect(portalX - 200, 0, 400, 260);

  ctx.strokeStyle = 'rgba(158, 240, 26, 0.55)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.ellipse(portalX, 95, 92 + pulse * 0.4, 34, -0.18, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(76, 201, 240, 0.35)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.ellipse(portalX, 95, 68 - pulse * 0.3, 22, -0.18, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  // 3) 원경 라트베리아 닥터 둠 성채 & 파괴된 어벤져스 타워 실루엣 (0.18x)
  for (let i = 0; i < 20; i++) {
    const bx = i * 185 - (camX * 0.18) % 185;
    const bh = 95 + ((i * 53) % 120);
    ctx.fillStyle = '#0e1517';
    ctx.fillRect(bx, zMin - bh, 118, bh);

    // 뾰족한 성탑 + 에메랄드 성채 창문
    if (i % 3 === 0) {
      ctx.beginPath();
      ctx.moveTo(bx + 32, zMin - bh);
      ctx.lineTo(bx + 59, zMin - bh - 44);
      ctx.lineTo(bx + 86, zMin - bh);
      ctx.fill();
      ctx.fillStyle = 'rgba(112, 224, 0, 0.35)';
      ctx.fillRect(bx + 53, zMin - bh + 18, 12, 22);
    } else if (i % 5 === 2) {
      // 부서진 어벤져스 타워 'A' 잔해
      ctx.fillStyle = 'rgba(76, 201, 240, 0.25)';
      ctx.font = 'bold 24px sans-serif';
      ctx.fillText('A', bx + 48, zMin - bh + 38);
    }
  }

  // 4) 중경 스테인드글라스 성벽 + 타오르는 전장 화염 (0.48x)
  for (let i = 0; i < 16; i++) {
    const px = i * 260 - (camX * 0.48) % 260;
    ctx.fillStyle = '#151d23';
    ctx.fillRect(px, zMin - 115, 48, 115);
    ctx.fillStyle = 'rgba(112, 224, 0, 0.2)';
    ctx.fillRect(px + 14, zMin - 98, 20, 46);

    // 화염 불빛 (2개마다)
    if (i % 2 === 1) {
      const flicker = Math.sin(animFrame * 0.25 + i) * 6;
      const fireGrad = ctx.createRadialGradient(px + 130, zMin - 10, 4, px + 130, zMin - 24, 42 + flicker);
      fireGrad.addColorStop(0, 'rgba(255, 183, 3, 0.55)');
      fireGrad.addColorStop(0.5, 'rgba(230, 57, 70, 0.28)');
      fireGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = fireGrad;
      ctx.beginPath();
      ctx.arc(px + 130, zMin - 20, 45 + flicker, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // 5) 벨트스크롤 2.5D 입체 석재 바닥 + 에메랄드 반사광 (1.0x)
  const floorGrad = ctx.createLinearGradient(0, zMin, 0, canvas.height);
  floorGrad.addColorStop(0, '#22302c');
  floorGrad.addColorStop(0.65, '#151e24');
  floorGrad.addColorStop(1, '#0a0e14');
  ctx.fillStyle = floorGrad;
  ctx.fillRect(0, zMin, canvas.width, canvas.height - zMin);

  // 바닥 에메랄드 균열 반사광
  const floorReflect = ctx.createRadialGradient(portalX, zMin + 40, 20, portalX, zMin + 70, 260);
  floorReflect.addColorStop(0, 'rgba(112, 224, 0, 0.14)');
  floorReflect.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = floorReflect;
  ctx.fillRect(0, zMin, canvas.width, canvas.height - zMin);

  // 원근 격자 & 레인 라인
  ctx.strokeStyle = 'rgba(112, 224, 0, 0.16)';
  ctx.lineWidth = 1.5;
  for (let i = -2; i < 20; i++) {
    const lx = i * 90 - (camX % 90);
    ctx.beginPath();
    ctx.moveTo(lx, zMin);
    ctx.lineTo(lx - 72, canvas.height);
    ctx.stroke();
  }
  for (let y = zMin + 45; y < canvas.height; y += 52) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(canvas.width, y);
    ctx.stroke();
  }

  // 상단 경계 연석 발광 라인
  ctx.fillStyle = '#38b000';
  ctx.fillRect(0, zMin, canvas.width, 3);
}

// ========================
// 코나미 1992 아케이드 스타일 다관절 2D 애니메이션
// ========================
function drawJointLimb(x1, y1, x2, y2, width, color, outline = '#0b0e14') {
  ctx.save();
  ctx.lineCap = 'round';
  ctx.strokeStyle = outline;
  ctx.lineWidth = width + 3;
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();

  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
  ctx.restore();
}

function drawArcadeHero(p, isMe) {
  const sx = p.x - cameraX;
  const groundZ = p.z;
  const sy = p.z + p.airY;

  const prev = prevPlayerPos.get(p.id) ?? { x: p.x, z: p.z };
  const isMoving = Math.hypot(p.x - prev.x, p.z - prev.z) > 0.6;
  prevPlayerPos.set(p.id, { x: p.x, z: p.z });

  const inAir = p.airY < -2;
  const walkPhase = animFrame * 0.34;
  const legStride = isMoving && !inAir ? Math.sin(walkPhase) * 11 : 0;
  const kneeLiftA = isMoving && !inAir ? Math.max(0, Math.cos(walkPhase)) * 6 : inAir ? 8 : 0;
  const kneeLiftB = isMoving && !inAir ? Math.max(0, -Math.cos(walkPhase)) * 6 : inAir ? 4 : 0;
  const bob = isMoving && !inAir ? Math.abs(Math.cos(walkPhase)) * 3.5 : Math.sin(animFrame * 0.09) * 1.2;

  const isAttacking = p.attackAnim > 0 || p.skillAnim > 0;
  const punchReach = isAttacking ? 22 : 0;

  ctx.save();
  if (p.invulnTimer > 0 && Math.floor(p.invulnTimer / 3) % 2 === 0) {
    ctx.globalAlpha = 0.55;
  }

  // 바닥 타원 그림자 + 팀 구분 링
  const shadowScale = Math.max(0.45, 1 + p.airY / 180);
  ctx.fillStyle = 'rgba(0, 0, 0, 0.48)';
  ctx.beginPath();
  ctx.ellipse(sx, groundZ + 4, 22 * shadowScale, 7 * shadowScale, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = p.team === 'blue' ? '#4cc9f0' : '#ff4d6d';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.ellipse(sx, groundZ + 4, 25 * shadowScale, 8 * shadowScale, 0, 0, Math.PI * 2);
  ctx.stroke();

  if (p.respawnTimer > 0) {
    ctx.fillStyle = 'rgba(255, 77, 109, 0.9)';
    ctx.font = 'bold 12px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`부활 대기 ${Math.ceil(p.respawnTimer / 30)}초`, sx, groundZ - 24);
    ctx.restore();
    return;
  }

  // 2.5D 깊이 원근 스케일링 (위로 갈수록 살짝 작고, 아래로 올수록 커짐)
  const depthScale = 0.88 + ((groundZ - zMin) / Math.max(1, zMax - zMin)) * 0.22;
  ctx.save();
  ctx.translate(sx, sy);
  ctx.scale(depthScale, depthScale);
  ctx.translate(-sx, -sy);

  // 슬라이딩 회피 중 포즈 (몸을 낮춰 앞으로 미끄러지며 무적 회피)
  if (p.slideTimer > 0) {
    ctx.save();
    ctx.translate(sx, sy - 14);
    ctx.rotate(-p.facing * 0.72);
    ctx.translate(-sx, -(sy - 14));
  }

  const palettes = {
    ironman: { suit: '#d90429', dark: '#8d0801', accent: '#ffb703', skin: '#ffb703', boot: '#d90429', detail: '#00f5d4' },
    captain: { suit: '#1d3557', dark: '#0f1e36', accent: '#e63946', skin: '#f3c6a5', boot: '#b51724', detail: '#ffffff' },
    thor: { suit: '#2b3a4a', dark: '#18222c', accent: '#94a3b8', skin: '#f3c6a5', boot: '#1e293b', detail: '#90e0ef' },
    spiderman: { suit: '#d90429', dark: '#1d3557', accent: '#1d3557', skin: '#d90429', boot: '#d90429', detail: '#ffffff' },
    cyclops: { suit: '#1d4ed8', dark: '#1e3a8a', accent: '#facc15', skin: '#f3c6a5', boot: '#facc15', detail: '#ff2a2a' },
    loki: { suit: '#15803d', dark: '#0f5132', accent: '#eab308', skin: '#f3c6a5', boot: '#14532d', detail: '#4ade80' },
    mystique: { suit: '#f8fafc', dark: '#cbd5e1', accent: '#1d4ed8', skin: '#2563eb', boot: '#1e293b', detail: '#facc15' },
    invisible: { suit: '#0369a1', dark: '#075985', accent: '#f8fafc', skin: '#f3c6a5', boot: '#0c4a6e', detail: '#bae6fd' }
  };
  const pal = palettes[p.hero] || palettes.ironman;
  const f = p.facing;

  // 1) 등 뒤 시그니처 파츠 (토르/로키 망토, 캡틴 비브라늄 날개, 아이언맨 제트 추진)
  if (p.hero === 'thor' || p.hero === 'loki') {
    const wave = Math.sin(animFrame * 0.22 + p.x * 0.04) * 7;
    ctx.fillStyle = p.hero === 'thor' ? '#9b111e' : '#166534';
    ctx.strokeStyle = '#0b0e14';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(sx - f * 6, sy - 54 - bob);
    ctx.quadraticCurveTo(sx - f * (24 + wave), sy - 34 - bob, sx - f * (28 + wave), sy - 10);
    ctx.lineTo(sx - f * 8, sy - 14);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (p.hero === 'captain') {
    // 샘 윌슨 캡틴 아메리카: 메탈릭 비브라늄 날개
    const wingLift = inAir ? -16 : isMoving ? Math.sin(walkPhase) * 4 : 0;
    ctx.fillStyle = '#475569';
    ctx.strokeStyle = '#e63946';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(sx - f * 8, sy - 48 - bob);
    ctx.lineTo(sx - f * 34, sy - 64 + wingLift - bob);
    ctx.lineTo(sx - f * 26, sy - 40 + wingLift - bob);
    ctx.lineTo(sx - f * 10, sy - 36 - bob);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  // 아이언맨 공중/이동 부츠 제트 추진 불꽃
  if (p.hero === 'ironman' && (inAir || isMoving)) {
    ctx.fillStyle = 'rgba(0, 245, 212, 0.85)';
    ctx.beginPath();
    ctx.moveTo(sx - 6, sy - 2);
    ctx.lineTo(sx - 2, sy + 10 + Math.random() * 6);
    ctx.lineTo(sx + 4, sy - 2);
    ctx.fill();
  }

  // 2) 뒷다리 (허벅지 + 종아리 + 부츠)
  const hipX = sx - f * 3;
  const hipY = sy - 26 - bob;
  const kneeBX = hipX - legStride * 0.5 + f * 3;
  const kneeBY = sy - 13 - kneeLiftB;
  const footBX = hipX - legStride;
  const footBY = sy - kneeLiftB * 0.6;
  drawJointLimb(hipX, hipY, kneeBX, kneeBY, 8, pal.dark);
  drawJointLimb(kneeBX, kneeBY, footBX, footBY, 7.5, pal.boot);

  // 3) 뒷팔 (공격 시 뒤로 당겨지는 반동)
  const shBackX = sx - f * 8;
  const shBackY = sy - 50 - bob;
  const handBackX = shBackX - f * (isAttacking ? 12 : 6) + legStride * 0.4;
  const handBackY = shBackY + 14;
  drawJointLimb(shBackX, shBackY, handBackX, handBackY, 6.5, pal.dark);

  // 4) 앞다리 (허벅지 + 무릎 보호대 + 종아리 + 부츠)
  const hipFrontX = sx + f * 4;
  const kneeFX = hipFrontX + legStride * 0.55 + f * 4;
  const kneeFY = sy - 13 - kneeLiftA;
  const footFX = hipFrontX + legStride;
  const footFY = sy - kneeLiftA * 0.6;
  drawJointLimb(hipFrontX, hipY, kneeFX, kneeFY, 9.5, pal.suit);
  drawJointLimb(kneeFX, kneeFY, footFX, footFY, 8.5, pal.boot);
  // 무릎 보호대 포인트
  ctx.fillStyle = pal.accent;
  ctx.beginPath();
  ctx.arc(kneeFX, kneeFY, 3.6, 0, Math.PI * 2);
  ctx.fill();

  // 골반 & 허리 유틸리티 벨트
  ctx.fillStyle = pal.dark;
  ctx.fillRect(sx - 11, sy - 29 - bob, 22, 7);
  ctx.fillStyle = pal.accent;
  ctx.fillRect(sx - 4, sy - 29 - bob, 8, 5);

  // 5) 근육질 상체 (메탈릭 그라데이션 아머 + 음영 + 필살기 오라)
  const torsoGrad = ctx.createLinearGradient(sx - 15, sy - 54 - bob, sx + 15, sy - 25 - bob);
  torsoGrad.addColorStop(0, pal.suit);
  torsoGrad.addColorStop(1, pal.dark);
  ctx.fillStyle = torsoGrad;
  ctx.strokeStyle = '#0b0e14';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(sx - 15, sy - 54 - bob);
  ctx.lineTo(sx + 15, sy - 54 - bob);
  ctx.lineTo(sx + 11, sy - 25 - bob);
  ctx.lineTo(sx - 11, sy - 25 - bob);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // 필살기 발동 시 영웅 오라 플래시
  if (p.skillAnim > 0) {
    ctx.save();
    ctx.strokeStyle = pal.detail;
    ctx.lineWidth = 3;
    ctx.globalAlpha = p.skillAnim / 16;
    ctx.beginPath();
    ctx.arc(sx, sy - 40 - bob, 32 + (16 - p.skillAnim) * 1.5, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // 어깨 패드 강조
  ctx.fillStyle = pal.accent;
  ctx.beginPath();
  ctx.arc(sx - 13, sy - 51 - bob, 5.5, 0, Math.PI * 2);
  ctx.arc(sx + 13, sy - 51 - bob, 5.5, 0, Math.PI * 2);
  ctx.fill();

  // 영웅별 가슴 & 슈트 현대화 디테일
  if (p.hero === 'ironman') {
    // 골드 흉갑 라인 + 발광 아크 리액터
    ctx.fillStyle = '#ffb703';
    ctx.fillRect(sx - 10, sy - 52 - bob, 20, 4);
    ctx.shadowColor = '#00f5d4';
    ctx.shadowBlur = 10;
    ctx.fillStyle = '#00f5d4';
    ctx.beginPath();
    ctx.arc(sx + f * 2, sy - 42 - bob, 4.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;
  } else if (p.hero === 'captain') {
    // 택티컬 레드/화이트 스트라이프 + 은빛 별
    ctx.fillStyle = '#e63946';
    ctx.fillRect(sx - 10, sy - 33 - bob, 20, 4);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 12px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('★', sx + f * 2, sy - 39 - bob);
  } else if (p.hero === 'spiderman') {
    // 네이비 옆구리 + 가슴 거미 엠블럼
    ctx.fillStyle = '#1d3557';
    ctx.fillRect(sx - 11, sy - 33 - bob, 22, 8);
    ctx.fillStyle = '#0b0e14';
    ctx.beginPath();
    ctx.ellipse(sx + f * 2, sy - 43 - bob, 3.5, 4.5, 0, 0, Math.PI * 2);
    ctx.fill();
  } else if (p.hero === 'cyclops') {
    // 노란 X-스트랩 + X 벨트
    ctx.strokeStyle = '#facc15';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(sx - 11, sy - 52 - bob);
    ctx.lineTo(sx + 10, sy - 28 - bob);
    ctx.moveTo(sx + 11, sy - 52 - bob);
    ctx.lineTo(sx - 10, sy - 28 - bob);
    ctx.stroke();
    ctx.fillStyle = '#facc15';
    ctx.fillRect(sx - 11, sy - 29 - bob, 22, 4.5);
    ctx.fillStyle = '#ef4444';
    ctx.beginPath();
    ctx.arc(sx, sy - 40 - bob, 3.5, 0, Math.PI * 2);
    ctx.fill();
  } else if (p.hero === 'thor') {
    // 빛나는 원형 아크 디스크 2개
    ctx.shadowColor = '#90e0ef';
    ctx.shadowBlur = 8;
    ctx.fillStyle = '#e2e8f0';
    ctx.beginPath();
    ctx.arc(sx - 5.5, sy - 44 - bob, 3.6, 0, Math.PI * 2);
    ctx.arc(sx + 5.5, sy - 44 - bob, 3.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;
  } else if (p.hero === 'loki') {
    // 금장 갑옷 라인
    ctx.strokeStyle = '#eab308';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(sx - 9, sy - 52 - bob);
    ctx.lineTo(sx, sy - 32 - bob);
    ctx.lineTo(sx + 9, sy - 52 - bob);
    ctx.stroke();
  } else if (p.hero === 'mystique') {
    // 파란 조끼 + 갈색 벨트
    ctx.fillStyle = '#1d4ed8';
    ctx.fillRect(sx - 12, sy - 53 - bob, 24, 13);
    ctx.fillStyle = '#78350f';
    ctx.fillRect(sx - 11, sy - 29 - bob, 22, 4);
  } else if (p.hero === 'invisible') {
    // 하얀 하이넥 칼라 + 은색 벨트 + 가슴 '4' 엠블럼
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(sx - 14, sy - 54 - bob, 28, 9);
    ctx.fillStyle = '#cbd5e1';
    ctx.fillRect(sx - 11, sy - 29 - bob, 22, 4);
    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    ctx.arc(sx + f * 1, sy - 38 - bob, 6.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#0369a1';
    ctx.font = 'bold 9.5px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('4', sx + f * 1, sy - 35 - bob);
  }

  // 6) 영웅별 구체화된 머리 · 투구 · 마스크 렌더링
  const hx = sx + f * 1;
  const hy = sy - 68 - bob;
  ctx.save();
  ctx.strokeStyle = '#0b0e14';
  ctx.lineWidth = 1.8;

  // 기본 두상 (턱선 있는 타원형)
  ctx.fillStyle = p.hero === 'ironman' ? '#b91c1c' : p.hero === 'captain' ? '#1d3557' : pal.skin;
  ctx.beginPath();
  ctx.ellipse(hx, hy, 10.5, 12, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  if (p.hero === 'ironman') {
    // 각진 크림슨 헬멧 + 금색 페이스플레이트 + 직선 발광 눈 슬릿
    ctx.fillStyle = '#ffb703';
    ctx.beginPath();
    ctx.moveTo(hx - 6 + f * 2, hy - 9);
    ctx.lineTo(hx + 7 + f * 2, hy - 8);
    ctx.lineTo(hx + 8 + f * 2, hy + 4);
    ctx.lineTo(hx + 2 + f * 2, hy + 10);
    ctx.lineTo(hx - 5 + f * 2, hy + 6);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // 이마 아머 라인 & 빛나는 눈 슬릿
    ctx.strokeStyle = '#7f1d1d';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(hx + f * 2, hy - 11);
    ctx.lineTo(hx + f * 2, hy - 5);
    ctx.stroke();
    ctx.shadowColor = '#00f5d4';
    ctx.shadowBlur = 8;
    ctx.fillStyle = '#00f5d4';
    ctx.fillRect(hx + (f > 0 ? 1 : -8), hy - 3, 7, 2.8);
    ctx.shadowBlur = 0;
  } else if (p.hero === 'captain') {
    // 전술 헬멧(상단) + 하관 얼굴 노출 + 고글 + A 마크
    ctx.fillStyle = '#f3c6a5';
    ctx.beginPath();
    ctx.arc(hx + f * 2, hy + 4, 7.5, 0, Math.PI);
    ctx.fill();
    // 턱끈
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(hx - 4, hy + 2);
    ctx.lineTo(hx + 2 + f * 2, hy + 10);
    ctx.stroke();
    // 전술 고글
    ctx.fillStyle = '#e63946';
    ctx.fillRect(hx + (f > 0 ? 1 : -9), hy - 4, 8.5, 4);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 8px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('A', hx + f * 2, hy - 6);
  } else if (p.hero === 'thor') {
    // 아스가르드 은빛 날개 전투 투구 + 턱수염
    ctx.fillStyle = '#94a3b8';
    ctx.beginPath();
    ctx.arc(hx, hy - 3, 11, Math.PI, 0);
    ctx.lineTo(hx + 11, hy + 1);
    ctx.lineTo(hx - 11, hy + 1);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // 투구 코 보호대
    ctx.fillStyle = '#cbd5e1';
    ctx.fillRect(hx + f * 4 - 1.5, hy - 5, 3, 8);
    // 투구 양옆 은빛 날개 장식
    ctx.fillStyle = '#e2e8f0';
    ctx.beginPath();
    ctx.moveTo(hx - f * 7, hy - 4);
    ctx.lineTo(hx - f * 20, hy - 18);
    ctx.lineTo(hx - f * 15, hy - 6);
    ctx.lineTo(hx - f * 8, hy - 1);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // 금발 수염 & 눈
    ctx.fillStyle = '#b45309';
    ctx.fillRect(hx - 4 + f * 3, hy + 5, 9, 5);
    ctx.fillStyle = '#90e0ef';
    ctx.fillRect(hx + (f > 0 ? 3 : -8), hy - 1, 5, 2.8);
  } else if (p.hero === 'spiderman') {
    // 거미줄 마스크 패턴 + 검은 테두리 흰색 날카로운 눈매
    ctx.strokeStyle = 'rgba(11, 14, 20, 0.45)';
    ctx.lineWidth = 1;
    for (let a = -2; a <= 2; a++) {
      ctx.beginPath();
      ctx.moveTo(hx + f * 3, hy - 1);
      ctx.lineTo(hx + f * 3 + Math.cos(a * 0.7) * 10, hy - 1 + Math.sin(a * 0.7) * 11);
      ctx.stroke();
    }
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#0b0e14';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(hx + f * 1, hy - 1);
    ctx.lineTo(hx + f * 9, hy - 6);
    ctx.lineTo(hx + f * 9, hy + 1);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (p.hero === 'cyclops') {
    // 파란 카울 + 삐죽한 갈색 머리 + 금속 루비 바이저 프레임
    ctx.fillStyle = '#1d4ed8';
    ctx.beginPath();
    ctx.arc(hx, hy - 2, 10.8, Math.PI, 0);
    ctx.fill();
    ctx.fillStyle = '#78350f';
    ctx.beginPath();
    ctx.moveTo(hx - 9, hy - 8);
    ctx.lineTo(hx - 4, hy - 17);
    ctx.lineTo(hx + 2, hy - 12);
    ctx.lineTo(hx + 8, hy - 16);
    ctx.lineTo(hx + 10, hy - 7);
    ctx.closePath();
    ctx.fill();
    // 바이저 금속 프레임 + 발광 루비 슬릿
    ctx.fillStyle = '#cbd5e1';
    ctx.fillRect(hx + (f > 0 ? -2 : -11), hy - 5, 14, 7.5);
    ctx.shadowColor = '#ff2a2a';
    ctx.shadowBlur = 12;
    ctx.fillStyle = '#ff2a2a';
    ctx.fillRect(hx + (f > 0 ? -1 : -10), hy - 3.2, 12.5, 4);
    ctx.shadowBlur = 0;
  } else if (p.hero === 'loki') {
    // 검은 장발 + 황금 왕관 투구 본체 + 거대 쌍뿔
    ctx.fillStyle = '#111827';
    ctx.fillRect(hx - f * 9 - 2, hy - 8, 7, 20);
    ctx.fillStyle = '#eab308';
    ctx.fillRect(hx - 10, hy - 11, 20, 6);
    ctx.strokeStyle = '#facc15';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(hx - 5, hy - 10);
    ctx.quadraticCurveTo(hx - 18, hy - 28, hx - 6, hy - 34);
    ctx.moveTo(hx + 5, hy - 10);
    ctx.quadraticCurveTo(hx + 18, hy - 28, hx + 6, hy - 34);
    ctx.stroke();
    ctx.fillStyle = '#4ade80';
    ctx.fillRect(hx + (f > 0 ? 3 : -8), hy - 2, 5, 3);
  } else if (p.hero === 'mystique') {
    // 풍성한 붉은 단발 헤어 + 이마 포인트 + 노란 눈
    ctx.fillStyle = '#b91c1c';
    ctx.beginPath();
    ctx.moveTo(hx - 11, hy - 3);
    ctx.quadraticCurveTo(hx - 10, hy - 16, hx + 2, hy - 15);
    ctx.quadraticCurveTo(hx + 12, hy - 13, hx + 11, hy - 2);
    ctx.lineTo(hx - f * 9, hy + 4);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    ctx.arc(hx + f * 3, hy - 7, 2.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#facc15';
    ctx.fillRect(hx + (f > 0 ? 3 : -8), hy - 2, 5, 3);
  } else if (p.hero === 'invisible') {
    // 다층 금발 헤어 + 푸른 눈빛
    ctx.fillStyle = '#fde047';
    ctx.beginPath();
    ctx.arc(hx, hy - 4, 11.5, Math.PI, 0);
    ctx.lineTo(hx + 11, hy + 10);
    ctx.lineTo(hx + 6, hy + 4);
    ctx.lineTo(hx - 11, hy + 12);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#38bdf8';
    ctx.fillRect(hx + (f > 0 ? 3 : -8), hy - 2, 5, 3);
  }
  ctx.restore();

  // 7) 앞팔 (공격 포즈 시 쭉 뻗기 + 무기/방패/스파크)
  const shFrontX = sx + f * 9;
  const shFrontY = sy - 50 - bob;
  const elbowFX = shFrontX + f * (isAttacking ? 12 : 4);
  const elbowFY = shFrontY + (isAttacking ? -2 : 9);
  const handFX = elbowFX + f * (isAttacking ? 14 + punchReach * 0.3 : 4) - legStride * 0.35;
  const handFY = elbowFY + (isAttacking ? -3 : 7);

  drawJointLimb(shFrontX, shFrontY, elbowFX, elbowFY, 7, pal.suit);
  drawJointLimb(elbowFX, elbowFY, handFX, handFY, 6.5, pal.accent);

  if (p.hero === 'thor') {
    ctx.strokeStyle = '#78350f';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(handFX, handFY);
    ctx.lineTo(handFX + f * 10, handFY - 18);
    ctx.stroke();
    ctx.fillStyle = '#94a3b8';
    ctx.fillRect(handFX + f * 10 - 6, handFY - 24, 13, 9);
    // 스톰브레이커 상시 번개 스파크
    if (animFrame % 8 < 4) {
      ctx.strokeStyle = '#90e0ef';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(handFX + f * 10 - 8, handFY - 26);
      ctx.lineTo(handFX + f * 10 + 4, handFY - 18);
      ctx.lineTo(handFX + f * 10 + 9, handFY - 28);
      ctx.stroke();
    }
  } else if (p.hero === 'loki') {
    // 로키 손끝 에메랄드 마법진
    ctx.strokeStyle = 'rgba(74, 222, 128, 0.8)';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(handFX + f * 3, handFY, 7, 0, Math.PI * 2);
    ctx.stroke();
  } else if (p.hero === 'captain') {
    ctx.fillStyle = '#e63946';
    ctx.beginPath();
    ctx.arc(handFX + f * 4, handFY, 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.arc(handFX + f * 4, handFY, 5.5, 0, Math.PI * 2);
    ctx.fill();
  }

  // 공격 시 아케이드 스윙 잔상 아크
  if (isAttacking) {
    ctx.strokeStyle = pal.detail;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(handFX + f * 6, handFY, 14, -1.0, 1.0);
    ctx.stroke();
  }

  // 쉴드 오라
  if (p.shieldTimer > 0) {
    ctx.strokeStyle = '#4ea8de';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(sx, sy - 40 - bob, 38, 0, Math.PI * 2);
    ctx.stroke();
  }

  if (p.slideTimer > 0) {
    ctx.restore();
  }

  ctx.restore(); // depthScale 복구

  // 닉네임 & 체력바 (팀 색상 구분)
  ctx.fillStyle = isMe ? '#ffd166' : p.team === 'blue' ? '#4cc9f0' : '#ff4d6d';
  ctx.font = 'bold 12px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(p.nickname, sx, sy - 92 - bob);

  ctx.fillStyle = '#1f2633';
  ctx.fillRect(sx - 21, sy - 86 - bob, 42, 5);
  ctx.fillStyle = p.team === 'blue' ? '#4cc9f0' : '#ff4d6d';
  ctx.fillRect(sx - 21, sy - 86 - bob, Math.max(0, (42 * p.hp) / p.maxHp), 5);

  ctx.restore();
}

function drawHUD(state, dtScale = 1) {
  const compact = canvas.width < 600;
  const me = state.players.find((p) => p.id === socket.id);
  if (me) {
    const boxW = compact ? 210 : 236;
    const barW = boxW - 25;
    ctx.fillStyle = 'rgba(13, 17, 24, 0.82)';
    ctx.fillRect(10, 12, boxW, 76);
    ctx.strokeStyle = '#2d3748';
    ctx.strokeRect(10, 12, boxW, 76);

    const teamTag = me.team === 'blue' ? '블루' : '레드';
    const roleKo = HERO_ROLES_KO[me.hero] || '';
    ctx.fillStyle = me.team === 'blue' ? '#4cc9f0' : '#ff4d6d';
    ctx.font = compact ? 'bold 11.5px sans-serif' : 'bold 12.5px sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(`[${teamTag}·${roleKo}] ${me.nickname} · ${HERO_NAMES_KO[me.hero] || ''}`, 20, 31);

    ctx.fillStyle = '#1f2633';
    ctx.fillRect(20, 39, barW, 8);
    ctx.fillStyle = '#e63946';
    ctx.fillRect(20, 39, Math.max(0, (barW * me.hp) / me.maxHp), 8);

    const wCd = me.weaponCd || 0;
    ctx.fillStyle = wCd <= 0 ? '#38bdf8' : '#cbd5e1';
    ctx.font = 'bold 10.5px sans-serif';
    ctx.fillText(
      wCd <= 0 ? '원거리 무기(J): 발사 가능 · 근접=펀치' : `원거리 무기: ${(wCd / 30).toFixed(1)}초 (근접 펀치 가능)`,
      20,
      60
    );

    ctx.fillStyle = me.skillCd <= 0 ? '#70e000' : '#8b949e';
    ctx.font = 'bold 10.5px sans-serif';
    ctx.fillText(
      me.skillCd <= 0 ? (compact ? '필살기 준비 완료!' : '필살기(K/X): 준비 완료!') : `필살기 대기: ${Math.ceil(me.skillCd / 30)}초`,
      20,
      77
    );
  }

  // 우측 상단 실시간 순위 (상위 3명)
  const lbW = compact ? 168 : 200;
  const lbX = canvas.width - lbW - 10;
  const top3 = [...state.players].sort((a, b) => b.score - a.score).slice(0, 3);
  ctx.fillStyle = 'rgba(13, 17, 24, 0.8)';
  ctx.fillRect(lbX, 12, lbW, 26 + top3.length * 19);
  ctx.strokeStyle = '#2d3748';
  ctx.strokeRect(lbX, 12, lbW, 26 + top3.length * 19);
  ctx.fillStyle = '#ffd166';
  ctx.font = 'bold 11.5px sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('🏆 실시간 순위', lbX + 10, 30);

  top3.forEach((p, idx) => {
    ctx.fillStyle = p.id === socket.id ? '#70e000' : '#e6edf3';
    ctx.font = 'bold 11px sans-serif';
    ctx.fillText(`${idx + 1}. ${p.nickname}`, lbX + 10, 49 + idx * 18);
    ctx.textAlign = 'right';
    ctx.fillText(`${p.score}점`, lbX + lbW - 10, 49 + idx * 18);
    ctx.textAlign = 'left';
  });

  // 아케이드 연속 타격 콤보 카운터
  if (myComboTimer > 0) {
    myComboTimer -= dtScale;
    if (myComboPop > 0) myComboPop = Math.max(0, myComboPop - dtScale);
    if (myComboCount >= 2) {
      ctx.save();
      const popScale = 1 + myComboPop * 0.06;
      ctx.translate(76, 134);
      ctx.scale(popScale, popScale);
      ctx.fillStyle = myComboCount >= 5 ? '#ffd166' : '#70e000';
      ctx.strokeStyle = '#0b0e14';
      ctx.lineWidth = 4;
      ctx.font = 'italic 900 26px sans-serif';
      ctx.textAlign = 'center';
      ctx.strokeText(`${myComboCount} HIT!`, 0, 0);
      ctx.fillText(`${myComboCount} HIT!`, 0, 0);
      ctx.font = 'bold 11px sans-serif';
      ctx.fillStyle = '#f8fafc';
      ctx.fillText('COMBO', 0, 16);
      ctx.restore();
    }
  }

  if (bannerTimer > 0) {
    bannerTimer -= dtScale;
    const bw = Math.min(500, canvas.width - 24);
    ctx.save();
    ctx.fillStyle = 'rgba(0, 0, 0, 0.75)';
    ctx.fillRect(canvas.width / 2 - bw / 2, 82, bw, 38);
    ctx.strokeStyle = '#70e000';
    ctx.strokeRect(canvas.width / 2 - bw / 2, 82, bw, 38);
    ctx.fillStyle = '#fff';
    ctx.font = compact ? 'bold 12.5px sans-serif' : 'bold 14.5px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(bannerText, canvas.width / 2, 106, bw - 16);
    ctx.restore();
  }
}

function render(nowMs = performance.now()) {
  requestAnimationFrame(render);
  if (!latestState) return;

  resizeCanvasToStage();

  const dtMs = lastFrameTime ? Math.min(50, Math.max(2, nowMs - lastFrameTime)) : 16.667;
  lastFrameTime = nowMs;
  const dtScale = dtMs / 16.667;

  // 히트스톱 (강타·처치 적중 순간 역경직 연출)
  if (hitStopFrames > 0) {
    hitStopFrames -= dtScale;
    return;
  }
  animFrame += dtScale;

  // 60/120Hz 주사율 독립 엔티티 속도 예측 + 지수 스무딩 보간
  const blend = 1 - Math.exp(-24 * (dtMs / 1000));
  const smoothPlayers = [];
  for (const rp of interpPlayers.values()) {
    const elapsedTicks = Math.min(1.25, Math.max(0, (nowMs - rp.packetTime) / 33.333));
    const predX = Math.max(35, Math.min(worldWidth - 35, rp.targetX + (rp.vx || 0) * elapsedTicks));
    const predZ = Math.max(zMin, Math.min(zMax, rp.targetZ + (rp.vz || 0) * elapsedTicks));
    const predAirY = Math.min(0, rp.targetAirY + (rp.vy || 0) * elapsedTicks);

    rp.renderX += (predX - rp.renderX) * blend;
    rp.renderZ += (predZ - rp.renderZ) * blend;
    rp.renderAirY += (predAirY - rp.renderAirY) * blend;
    rp.x = rp.renderX;
    rp.z = rp.renderZ;
    rp.airY = rp.renderAirY;
    smoothPlayers.push(rp);
  }

  const me = smoothPlayers.find((p) => p.id === socket.id) || smoothPlayers[0];
  if (me) {
    const targetCamX =
      canvas.width >= worldWidth
        ? (worldWidth - canvas.width) / 2
        : Math.max(0, Math.min(worldWidth - canvas.width, me.x - canvas.width * 0.48));
    const camBlend = 1 - Math.exp(-12 * (dtMs / 1000));
    cameraX += (targetCamX - cameraX) * camBlend;
  }

  ctx.save();
  if (screenShake > 0.3) {
    ctx.translate((Math.random() - 0.5) * screenShake, (Math.random() - 0.5) * screenShake);
    screenShake *= Math.pow(0.82, dtScale);
  } else {
    screenShake = 0;
  }

  if (window.DoomVoxel) {
    window.DoomVoxel.drawVoxelBackground(ctx, canvas, cameraX, zMin, animFrame);
  } else {
    drawBackground(cameraX);
  }

  const Voxel = window.DoomVoxel;

  for (let i = afterimages.length - 1; i >= 0; i--) {
    const ai = afterimages[i];
    ctx.save();
    ctx.globalAlpha = Math.max(0, (ai.life / 16) * 0.42);
    if (Voxel) {
      const f = ai.facing || 1;
      const ax = ai.x - cameraX;
      if (ai.isSlide) {
        // 저자세 지면 슬라이딩 실루엣 잔상 (낮게 젖힌 상체 + 앞으로 뻗은 다리)
        Voxel.drawCube(ctx, ax - f * 14 - 10, ai.y - 34, 20, 22, 4, ai.color || '#94a3b8', f);
        Voxel.drawCube(ctx, (f > 0 ? ax - 4 : ax - 28), ai.y - 11, 32, 9, 3, ai.color || '#94a3b8', f);
      } else {
        Voxel.drawCube(ctx, ax - 12, ai.y - 52, 24, 46, 5, ai.color || '#94a3b8', f);
      }
    }
    ctx.restore();
    ai.life -= dtScale;
    if (ai.life <= 0) afterimages.splice(i, 1);
  }

  // Y-Sorting (깊이 z 순서로 정렬해 앞쪽 캐릭터가 뒤쪽 캐릭터를 가리도록)
  smoothPlayers.sort((a, b) => a.z - b.z);
  for (const p of smoothPlayers) {
    if (Voxel) {
      Voxel.drawMicroVoxelHero(ctx, p, p.id === socket.id, cameraX, zMin, zMax, animFrame, prevPlayerPos);
    } else {
      drawArcadeHero(p, p.id === socket.id);
    }
  }

  // 마이크로 복셀 투사체 보간 렌더링
  for (const rpr of interpProjectiles.values()) {
    const elapsedTicks = Math.min(1.25, Math.max(0, (nowMs - rpr.packetTime) / 33.333));
    const predX = rpr.targetX + (rpr.vx || 0) * elapsedTicks;
    const predY = rpr.targetY + (rpr.vy || 0) * elapsedTicks;
    rpr.renderX += (predX - rpr.renderX) * blend;
    rpr.renderY += (predY - rpr.renderY) * blend;

    const sx = rpr.renderX - cameraX;
    const sy = rpr.renderY;
    ctx.save();
    if (Voxel) {
      if (rpr.kind === 'shield') {
        Voxel.drawCube(ctx, sx - 10, sy - 10, 20, 20, 4, '#dc2626', 1);
        Voxel.drawCube(ctx, sx - 6, sy - 6, 12, 12, 3, '#f8fafc', 1);
        Voxel.drawCube(ctx, sx - 3, sy - 3, 6, 6, 2, '#1d4ed8', 1);
      } else if (rpr.kind === 'hammer') {
        ctx.translate(sx, sy);
        ctx.rotate(animFrame * 0.48);
        Voxel.drawCube(ctx, -2, -14, 5, 28, 3, '#78350f', 1);
        Voxel.drawCube(ctx, -10, -14, 20, 11, 4, '#cbd5e1', 1);
        Voxel.drawCube(ctx, -4, -18, 8, 4, 2, '#90e0ef', 1);
      } else if (rpr.kind === 'magic_dagger') {
        Voxel.drawCube(ctx, sx - 8, sy - 3, 16, 6, 3, '#4ade80', 1);
        Voxel.drawCube(ctx, sx - 12, sy - 5, 4, 10, 2, '#eab308', 1);
      } else if (rpr.kind === 'force_bolt') {
        Voxel.drawCube(ctx, sx - 7, sy - 7, 14, 14, 4, '#7dd3fc', 1);
      } else if (rpr.kind === 'ten_ring') {
        // 회전하는 텐 링즈 비전 고리 투사체
        for (let a = 0; a < 6; a++) {
          const ang = (a / 6) * Math.PI * 2 + animFrame * 0.45;
          Voxel.drawCube(ctx, sx + Math.cos(ang) * 9 - 3, sy + Math.sin(ang) * 9 - 3, 6, 6, 2.5, rpr.color, 1);
        }
      } else if (rpr.kind === 'gamma_wave') {
        // 헐크 선더클랩 초승달형 감마 충격파
        const dir = (rpr.vx || 1) >= 0 ? 1 : -1;
        for (let s = -2; s <= 2; s++) {
          Voxel.drawCube(ctx, sx - Math.abs(s) * dir * 4 - 5, sy + s * 7 - 5, 10, 10, 3.5, s === 0 ? '#bbf7d0' : '#4ade80', dir);
        }
      } else {
        Voxel.drawCube(ctx, sx - 10, sy - 3, 20, 6, 3, rpr.color, 1);
      }
    }
    ctx.restore();
  }

  // 마이크로 복셀 스킬/폭발 이펙트
  for (let i = visualEffects.length - 1; i >= 0; i--) {
    const ef = visualEffects[i];
    const sx = Math.round(ef.x - cameraX);
    const alpha = ef.life / ef.maxLife;
    ctx.save();
    ctx.globalAlpha = alpha;
    if (Voxel && ef.type === 'unibeam') {
      const startX = ef.facing > 0 ? sx : sx - 520;
      for (let bx = 0; bx < 520; bx += 26) {
        Voxel.drawCube(ctx, startX + bx, ef.y - 12, 24, 24, 5, '#00f5d4', ef.facing);
      }
    } else if (Voxel && ef.type === 'tenrings_blast') {
      // 샹치 텐 링즈 용신 파동: 10개의 거대 황금·청룡 고리가 나선형으로 500px 전방 폭격
      for (let rIdx = 0; rIdx < 10; rIdx++) {
        const dist = 36 + rIdx * 48;
        const cx = sx + (ef.facing > 0 ? dist : -dist);
        const cy = ef.y + Math.sin(rIdx * 0.9 + animFrame * 0.35) * 10;
        const ringCol = rIdx % 2 === 0 ? '#f59e0b' : '#38bdf8';
        for (let a = 0; a < 6; a++) {
          const ang = (a / 6) * Math.PI * 2 + animFrame * 0.3 + rIdx;
          Voxel.drawCube(ctx, cx + Math.cos(ang) * 15 - 4, cy + Math.sin(ang) * 20 - 4, 8, 8, 3, ringCol, ef.facing);
        }
      }
    } else if (Voxel && ef.type === 'opticbeam') {
      const startX = ef.facing > 0 ? sx : sx - 600;
      for (let bx = 0; bx < 600; bx += 28) {
        Voxel.drawCube(ctx, startX + bx, ef.y - 16, 26, 32, 6, '#ff1e1e', ef.facing);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(startX + bx, ef.y - 5, 26, 10);
      }
    } else if (Voxel && ef.type === 'thunder') {
      // 계단식 복셀 천둥 벼락 기둥 + 복셀 충격파 링
      let curX = sx;
      for (let ty = 0; ty < ef.y; ty += 22) {
        curX = sx + Math.round(Math.sin(ty * 0.1 + animFrame) * 14);
        Voxel.drawCube(ctx, curX - 6, ty, 12, 22, 4, '#90e0ef', 1);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(curX - 2, ty, 5, 22);
      }
      const rad = (1 - alpha) * 65 + 16;
      for (let a = 0; a < 10; a++) {
        const ang = (a / 10) * Math.PI * 2;
        Voxel.drawCube(ctx, sx + Math.cos(ang) * rad - 4, ef.y + Math.sin(ang) * 18 - 4, 8, 8, 3, '#4cc9f0', 1);
      }
    } else if (Voxel && (ef.type === 'shockwave' || ef.type === 'webblast' || ef.type === 'explosion')) {
      const rad = (1 - alpha) * 135 + 20;
      for (let a = 0; a < 14; a++) {
        const ang = (a / 14) * Math.PI * 2;
        Voxel.drawCube(
          ctx,
          sx + Math.cos(ang) * rad - 5,
          ef.y + Math.sin(ang) * (rad * 0.65) - 5,
          9,
          9,
          3.5,
          ef.color || '#f8fafc',
          1
        );
      }
    } else if (Voxel && ef.type === 'heal_wave') {
      const rad = (1 - alpha) * 165 + 24;
      for (let a = 0; a < 16; a++) {
        const ang = (a / 16) * Math.PI * 2;
        Voxel.drawCube(
          ctx,
          sx + Math.cos(ang) * rad - 4.5,
          ef.y + Math.sin(ang) * (rad * 0.6) - 4.5,
          9,
          9,
          3.5,
          ef.color || '#4ade80',
          1
        );
      }
      ctx.fillStyle = '#86efac';
      ctx.font = 'bold 26px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('✚', sx, ef.y - 20 - (1 - alpha) * 24);
    } else if (Voxel && ef.type === 'skill_charge') {
      Voxel.drawSkillCharge(ctx, ef, cameraX, alpha);
    } else if (Voxel && ef.type === 'hero_spark') {
      Voxel.drawHeroHitSpark(ctx, ef, cameraX, alpha);
    } else if (Voxel && ef.type === 'melee_swing') {
      Voxel.drawMeleeSwing(ctx, ef, cameraX, alpha);
    } else if (Voxel && ef.type === 'slash') {
      for (let s = -3; s <= 3; s++) {
        Voxel.drawCube(ctx, sx + s * 6, ef.y + Math.abs(s) * 5 - 15, 8, 8, 3, ef.color || '#60a5fa', ef.facing || 1);
      }
    }
    ctx.restore();
    ef.life -= dtScale;
    if (ef.life <= 0) visualEffects.splice(i, 1);
  }

  // 튀어 오르는 3D 마이크로 복셀 큐브 파편 파티클
  for (let i = particles.length - 1; i >= 0; i--) {
    const pt = particles[i];
    pt.x += pt.vx * dtScale;
    pt.y += pt.vy * dtScale;
    pt.vy += 0.28 * dtScale;
    pt.life -= dtScale;
    ctx.save();
    ctx.globalAlpha = Math.max(0, pt.life / pt.maxLife);
    if (Voxel) {
      const sz = Math.max(4, Math.round(pt.size * 1.4));
      Voxel.drawCube(ctx, pt.x - cameraX - sz / 2, pt.y - sz / 2, sz, sz, 2.5, pt.color, 1);
    }
    ctx.restore();
    if (pt.life <= 0) particles.splice(i, 1);
  }

  for (let i = floatingTexts.length - 1; i >= 0; i--) {
    const ft = floatingTexts[i];
    ctx.fillStyle = ft.color;
    ctx.font = `bold ${ft.size || 15}px sans-serif`;
    ctx.strokeStyle = '#0b0e14';
    ctx.lineWidth = 3;
    ctx.textAlign = 'center';
    ctx.strokeText(ft.text, ft.x - cameraX, ft.y);
    ctx.fillText(ft.text, ft.x - cameraX, ft.y);
    ft.y -= 1.3 * dtScale;
    ft.life -= dtScale;
    if (ft.life <= 0) floatingTexts.splice(i, 1);
  }

  for (const em of ambientEmbers) {
    em.y += em.speedY * dtScale;
    em.x += em.speedX * dtScale;
    if (em.y < -10) em.y = canvas.height + 10;
    const ex = ((em.x - cameraX * 1.25) % canvas.width + canvas.width) % canvas.width;
    ctx.fillStyle = 'rgba(255, 160, 40, 0.45)';
    ctx.fillRect(ex, em.y, em.size, em.size);
  }

  ctx.restore();
  drawHUD(latestState, dtScale);
}

requestAnimationFrame(render);
