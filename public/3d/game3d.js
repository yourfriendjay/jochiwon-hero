import * as THREE from '/vendor/three/three.module.js';
import { buildArena3D, updateArena3D } from '/3d/arena3d.js';
import { createHeroRig, updateHeroRigAnimation } from '/3d/models3d.js';

const socket = io('/3d');

// DOM
const overlayAuth = document.getElementById('overlay-auth');
const overlaySelect = document.getElementById('overlay-select');
const hud3d = document.getElementById('hud-3d');
const glCanvas = document.getElementById('gl-canvas');
const hudCanvas = document.getElementById('hud-canvas');
const hctx = hudCanvas.getContext('2d');

const inputUser = document.getElementById('input-userid-3d');
const inputRoom = document.getElementById('input-room-3d');
const btnEnter = document.getElementById('btn-enter-3d');
const btnFriendToggle = document.getElementById('btn-friend-toggle-3d');
const friendRoomBox = document.getElementById('friend-room-box-3d');
const btnRoomEnter = document.getElementById('btn-room-enter-3d');
const authError = document.getElementById('auth-error-3d');

const heroGrid = document.getElementById('hero-grid-3d');
const btnDeploy = document.getElementById('btn-deploy-3d');
const btnInviteSel = document.getElementById('btn-invite-sel-3d');
const btnInvite = document.getElementById('btn-invite-3d');
const btnMuteHome = document.getElementById('btn-mute-home-3d');
const btnMute = document.getElementById('btn-mute-3d');
const btnExit = document.getElementById('btn-exit-3d');

const exitModal = document.getElementById('exit-modal-3d');
const btnExitCancel = document.getElementById('btn-exit-cancel-3d');
const btnExitConfirm = document.getElementById('btn-exit-confirm-3d');
const resultModal = document.getElementById('result-modal-3d');
const resultDesc = document.getElementById('result-desc-3d');
const resultScores = document.getElementById('result-scores-3d');
const btnRestart = document.getElementById('btn-restart-3d');
const btnHome = document.getElementById('btn-home-3d');
const toastEl = document.getElementById('toast-3d');

// HUD DOM
const hudCount = document.getElementById('hud-count');
const hudBlue = document.getElementById('hud-blue');
const hudRed = document.getElementById('hud-red');
const hudTimer = document.getElementById('hud-timer');
const hudLbRows = document.getElementById('hud-lb-rows');
const hudBanner = document.getElementById('hud-banner');
const hudCombo = document.getElementById('hud-combo');
const hudComboNum = document.getElementById('hud-combo-num');
const crosshair = document.getElementById('crosshair');
const hitmarker = document.getElementById('hitmarker');
const reloadRingWrap = document.getElementById('reload-ring-wrap');
const reloadBarFill = document.getElementById('reload-bar-fill');
const lockHint = document.getElementById('lock-hint');
const hudMeLabel = document.getElementById('hud-me-label');
const hudHpFill = document.getElementById('hud-hp-fill');
const hudHpText = document.getElementById('hud-hp-text');
const chipRoll = document.getElementById('chip-roll');
const chipUlt = document.getElementById('chip-ult');
const hudWeaponCur = document.getElementById('hud-weapon-cur');
const hudAmmoBig = document.getElementById('hud-ammo-big');

// State
let mapConfig = null;
let heroesList = [];
let heroMap = new Map();
let selectedHero = 'ironman';
let myRoomCode = '';
let myId = null;
let inBattle = false;
let soundEnabled = true;

let latestState = null;
const interpPlayers = new Map();
const interpProjectiles = new Map();
const heroRigs = new Map();
const projMeshes = new Map();
const activeFx = [];
const floatingTexts = [];
const particles = [];

let yaw = -Math.PI / 2;
let pitch = 0.08;
let screenShake = 0;
let hitStopMs = 0;
let hitmarkerTimer = 0;
let bannerTimer = 0;
let comboTimer = 0;
let comboCount = 0;

const input = {
  w: false, a: false, s: false, d: false,
  jump: false, fire: false, ads: false,
  roll: false, reload: false, ult: false,
  yaw, pitch
};

// Three.js Init
const renderer = new THREE.WebGLRenderer({ canvas: glCanvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.1;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(65, window.innerWidth / window.innerHeight, 0.15, 220);
let arenaEnv = null;

function handleResize() {
  const w = window.innerWidth;
  const h = window.innerHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  hudCanvas.width = w;
  hudCanvas.height = h;
}
window.addEventListener('resize', handleResize);
handleResize();

function showToast(msg) {
  toastEl.textContent = msg;
  toastEl.classList.remove('hidden');
  clearTimeout(showToast._t);
  showToast._t = setTimeout(() => toastEl.classList.add('hidden'), 2400);
}

function playSfx(kind) {
  if (window.DoomAudio) window.DoomAudio.playSfx(kind);
}

function toggleSound() {
  soundEnabled = !soundEnabled;
  if (window.DoomAudio) window.DoomAudio.setEnabled(soundEnabled);
  const txt = soundEnabled ? '🔊 소리 켜짐' : '🔇 소리 꺼짐';
  if (btnMute) btnMute.textContent = txt;
  if (btnMuteHome) btnMuteHome.textContent = soundEnabled ? '🔊 배경음악 켜짐' : '🔇 배경음악 꺼짐';
}
btnMute.addEventListener('click', toggleSound);
btnMuteHome.addEventListener('click', toggleSound);

function unlockHomeOst() {
  if (!inBattle && window.DoomAudio && window.DoomAudio.getCurrentTrack() !== 'home') {
    window.DoomAudio.startHomeOst();
  }
}
window.addEventListener('pointerdown', unlockHomeOst, { passive: true });

function copyInvite() {
  const url = `${window.location.origin}/3d?room=${myRoomCode}`;
  const text = `[어벤져스: 둠스데이 3D 액션] 같이 붙자!\n접속 링크: ${url}\n방번호(4자리): ${myRoomCode}`;
  navigator.clipboard.writeText(text).then(
    () => showToast(`초대 문구 복사 완료! (방번호: ${myRoomCode})`),
    () => prompt('아래 문구를 복사해 친구에게 보내세요:', text)
  );
}
btnInviteSel.addEventListener('click', copyInvite);
btnInvite.addEventListener('click', copyInvite);

function buildHeroCards() {
  heroGrid.innerHTML = '';
  heroesList.forEach((h) => {
    const card = document.createElement('div');
    card.className = `hero-card-3d${h.key === selectedHero ? ' selected' : ''}`;
    card.dataset.hero = h.key;
    card.innerHTML = `
      <div class="hero-title">${h.icon} ${h.name} <span class="role-tag ${h.role}">${h.roleName}</span></div>
      <div class="hero-weapons-mini">
        <span class="w-pill">1. ${h.weapons[0].name}</span>
        <span class="w-pill">2. ${h.weapons[1].name}</span>
        <span class="w-pill">3. ${h.weapons[2].name}</span>
      </div>
      <div class="ult-mini">HP ${h.maxHp} · <strong>F</strong> ${h.ultName} — ${h.ultDesc}</div>
    `;
    card.addEventListener('click', () => {
      document.querySelectorAll('.hero-card-3d').forEach((c) => c.classList.remove('selected'));
      card.classList.add('selected');
      selectedHero = h.key;
      playSfx('ui');
    });
    heroGrid.appendChild(card);
  });
}

function initMapIfNeeded(cfgMap) {
  if (arenaEnv || !cfgMap) return;
  mapConfig = cfgMap;
  arenaEnv = buildArena3D(scene, mapConfig);
}

socket.on('init_config_3d', ({ map, heroes }) => {
  initMapIfNeeded(map);
  heroesList = heroes || [];
  heroMap = new Map(heroesList.map((h) => [h.key, h]));
  buildHeroCards();
});

// URL ?room=1234 자동 입력
const params = new URLSearchParams(window.location.search);
if (params.get('room')) {
  inputRoom.value = params.get('room').replace(/\D/g, '').slice(0, 4);
  friendRoomBox.classList.remove('hidden');
  btnFriendToggle.classList.add('active');
}
inputRoom.addEventListener('input', () => {
  inputRoom.value = inputRoom.value.replace(/\D/g, '').slice(0, 4);
});
btnFriendToggle.addEventListener('click', () => {
  const hidden = friendRoomBox.classList.contains('hidden');
  friendRoomBox.classList.toggle('hidden', !hidden);
  btnFriendToggle.classList.toggle('active', hidden);
  if (hidden) setTimeout(() => inputRoom.focus(), 30);
});

function enterBrawl(requireRoomCode) {
  const userId = inputUser.value.trim();
  const roomCode = !friendRoomBox.classList.contains('hidden') ? inputRoom.value.trim() : '';
  authError.textContent = '';
  socket.emit('enter_brawl_3d', { userId, roomCode, requireRoomCode }, (res) => {
    if (!res || !res.ok) {
      authError.textContent = res?.error || '입장에 실패했습니다.';
      return;
    }
    myRoomCode = res.roomCode;
    initMapIfNeeded(res.map);
    if (res.heroes) {
      heroesList = res.heroes;
      heroMap = new Map(heroesList.map((h) => [h.key, h]));
      buildHeroCards();
    }
    overlayAuth.classList.remove('active');
    overlaySelect.classList.add('active');
    playSfx('ui');
    if (window.DoomAudio) window.DoomAudio.startHomeOst();
  });
}

btnEnter.addEventListener('click', () => enterBrawl(false));
btnRoomEnter.addEventListener('click', () => enterBrawl(true));
inputUser.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') enterBrawl(false);
});
inputRoom.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') enterBrawl(true);
});

function requestPointerLockSafe() {
  try {
    if (glCanvas.requestPointerLock) glCanvas.requestPointerLock();
  } catch (_) {}
}

btnDeploy.addEventListener('click', () => {
  socket.emit('join_battle_3d', selectedHero, (res) => {
    if (!res || !res.ok) return;
    myId = res.myId;
    inBattle = true;
    yaw = res.team === 'blue' ? -Math.PI / 2 : Math.PI / 2;
    pitch = 0.06;
    overlaySelect.classList.remove('active');
    resultModal.classList.add('hidden');
    hud3d.classList.remove('hidden');
    playSfx('fanfare');
    if (window.DoomAudio) window.DoomAudio.startBgm();
    requestPointerLockSafe();
  });
});

function clearBattleEntities() {
  for (const rig of heroRigs.values()) scene.remove(rig.root);
  heroRigs.clear();
  for (const m of projMeshes.values()) scene.remove(m);
  projMeshes.clear();
  for (const fx of activeFx) scene.remove(fx.obj);
  activeFx.length = 0;
  for (const pt of particles) scene.remove(pt.mesh);
  particles.length = 0;
  interpPlayers.clear();
  interpProjectiles.clear();
  floatingTexts.length = 0;
}

function exitToHome() {
  inBattle = false;
  if (document.pointerLockElement) document.exitPointerLock();
  clearBattleEntities();
  latestState = null;
  hud3d.classList.add('hidden');
  exitModal.classList.add('hidden');
  resultModal.classList.add('hidden');
  overlayAuth.classList.add('active');
  socket.emit('leave_brawl_3d');
  if (window.DoomAudio) window.DoomAudio.startHomeOst();
}

btnExit.addEventListener('click', () => {
  if (document.pointerLockElement) document.exitPointerLock();
  exitModal.classList.remove('hidden');
});
btnExitCancel.addEventListener('click', () => {
  exitModal.classList.add('hidden');
  requestPointerLockSafe();
});
btnExitConfirm.addEventListener('click', exitToHome);
btnHome.addEventListener('click', exitToHome);
btnRestart.addEventListener('click', () => socket.emit('restart_brawl_3d'));

socket.on('brawl_restarted_3d', () => {
  resultModal.classList.add('hidden');
  playSfx('fanfare');
  if (window.DoomAudio) window.DoomAudio.startBgm();
  requestPointerLockSafe();
});

// 입력 전송 (주기적 + 변화 즉시)
let lastInputSend = 0;
function emitInput(force = false) {
  if (!inBattle) return;
  const now = performance.now();
  if (!force && now - lastInputSend < 28) return;
  lastInputSend = now;
  input.yaw = yaw;
  input.pitch = pitch;
  socket.emit('input_3d', input);
}

// 키보드 조작 (WASD / Q·E 무기교체 / R 리로드 / C 구르기 / F 필살기 / Space 점프)
window.addEventListener('keydown', (e) => {
  if (!inBattle) return;
  if (e.code === 'Escape') {
    if (!document.pointerLockElement) {
      exitModal.classList.toggle('hidden');
    }
    return;
  }
  if (!exitModal.classList.contains('hidden')) return;

  switch (e.code) {
    case 'KeyW': input.w = true; break;
    case 'KeyS': input.s = true; break;
    case 'KeyA': input.a = true; break;
    case 'KeyD': input.d = true; break;
    case 'Space': e.preventDefault(); input.jump = true; break;
    case 'KeyC': input.roll = true; break;
    case 'KeyR': input.reload = true; break;
    case 'KeyF': input.ult = true; break;
    case 'KeyQ': socket.emit('swap_weapon_3d', { delta: -1 }); return;
    case 'KeyE': socket.emit('swap_weapon_3d', { delta: 1 }); return;
    case 'Digit1': socket.emit('swap_weapon_3d', { slot: 0 }); return;
    case 'Digit2': socket.emit('swap_weapon_3d', { slot: 1 }); return;
    case 'Digit3': socket.emit('swap_weapon_3d', { slot: 2 }); return;
    default: return;
  }
  emitInput(true);
});

window.addEventListener('keyup', (e) => {
  switch (e.code) {
    case 'KeyW': input.w = false; break;
    case 'KeyS': input.s = false; break;
    case 'KeyA': input.a = false; break;
    case 'KeyD': input.d = false; break;
    case 'Space': input.jump = false; break;
    case 'KeyC': input.roll = false; break;
    case 'KeyR': input.reload = false; break;
    case 'KeyF': input.ult = false; break;
    default: return;
  }
  emitInput(true);
});

// 마우스 회전 (Pointer Lock + 미고정 상태에서도 우클릭/드래그 회전 지원)
let dragLooking = false;
let lastMouseX = 0;
let lastMouseY = 0;

lockHint.addEventListener('click', requestPointerLockSafe);
glCanvas.addEventListener('mousedown', (e) => {
  if (!inBattle || !exitModal.classList.contains('hidden')) return;
  if (e.button === 0) {
    if (!document.pointerLockElement) requestPointerLockSafe();
    input.fire = true;
    emitInput(true);
  } else if (e.button === 2) {
    input.ads = true;
    dragLooking = true;
    lastMouseX = e.clientX;
    lastMouseY = e.clientY;
    emitInput(true);
  }
});
window.addEventListener('mouseup', (e) => {
  if (e.button === 0 && input.fire) { input.fire = false; emitInput(true); }
  if (e.button === 2) { input.ads = false; dragLooking = false; emitInput(true); }
});
window.addEventListener('contextmenu', (e) => { if (inBattle) e.preventDefault(); });

window.addEventListener('mousemove', (e) => {
  if (!inBattle) return;
  const sens = input.ads ? 0.0017 : 0.0028;
  if (document.pointerLockElement === glCanvas) {
    yaw -= e.movementX * sens;
    pitch = Math.max(-0.65, Math.min(0.72, pitch - e.movementY * sens));
    emitInput(false);
  } else if (dragLooking) {
    yaw -= (e.clientX - lastMouseX) * sens * 1.4;
    pitch = Math.max(-0.65, Math.min(0.72, pitch - (e.clientY - lastMouseY) * sens * 1.4));
    lastMouseX = e.clientX;
    lastMouseY = e.clientY;
    emitInput(false);
  }
});

window.addEventListener('wheel', (e) => {
  if (!inBattle) return;
  socket.emit('swap_weapon_3d', { delta: e.deltaY > 0 ? 1 : -1 });
}, { passive: true });

document.addEventListener('pointerlockchange', () => {
  lockHint.classList.toggle('hidden', document.pointerLockElement === glCanvas || !inBattle);
});

// 모바일 터치 컨트롤 (조이스틱 + 카메라 드래그 + 버튼)
const joyZone = document.getElementById('joy-zone-3d');
const joyKnob = document.getElementById('joy-knob-3d');
if (joyZone && joyKnob) {
  let jId = null;
  const apply = (cx, cy) => {
    const r = joyZone.getBoundingClientRect();
    let dx = cx - (r.left + r.width / 2);
    let dy = cy - (r.top + r.height / 2);
    const maxR = r.width * 0.34;
    const dist = Math.hypot(dx, dy);
    if (dist > maxR) { dx = (dx / dist) * maxR; dy = (dy / dist) * maxR; }
    joyKnob.style.transform = `translate3d(${dx}px, ${dy}px, 0)`;
    input.a = dist > 12 && dx < -10;
    input.d = dist > 12 && dx > 10;
    input.w = dist > 12 && dy < -10;
    input.s = dist > 12 && dy > 10;
    emitInput(true);
  };
  const end = (e) => {
    if (e.pointerId !== jId) return;
    jId = null;
    joyKnob.style.transform = 'translate3d(0,0,0)';
    input.w = input.a = input.s = input.d = false;
    emitInput(true);
  };
  joyZone.addEventListener('pointerdown', (e) => { jId = e.pointerId; joyZone.setPointerCapture(e.pointerId); apply(e.clientX, e.clientY); });
  joyZone.addEventListener('pointermove', (e) => { if (e.pointerId === jId) apply(e.clientX, e.clientY); });
  joyZone.addEventListener('pointerup', end);
  joyZone.addEventListener('pointercancel', end);
}

const lookPad = document.getElementById('look-pad-3d');
if (lookPad) {
  let lId = null; let lx = 0; let ly = 0;
  lookPad.addEventListener('pointerdown', (e) => { lId = e.pointerId; lx = e.clientX; ly = e.clientY; lookPad.setPointerCapture(e.pointerId); });
  lookPad.addEventListener('pointermove', (e) => {
    if (e.pointerId !== lId) return;
    yaw -= (e.clientX - lx) * 0.0055;
    pitch = Math.max(-0.65, Math.min(0.72, pitch - (e.clientY - ly) * 0.0045));
    lx = e.clientX; ly = e.clientY;
    emitInput(false);
  });
  const endL = (e) => { if (e.pointerId === lId) lId = null; };
  lookPad.addEventListener('pointerup', endL);
  lookPad.addEventListener('pointercancel', endL);
}

function bindHoldBtn(id, key) {
  const el = document.getElementById(id);
  if (!el) return;
  el.addEventListener('pointerdown', (e) => { e.preventDefault(); input[key] = true; emitInput(true); });
  const off = (e) => { e.preventDefault(); input[key] = false; emitInput(true); };
  el.addEventListener('pointerup', off);
  el.addEventListener('pointercancel', off);
}
bindHoldBtn('m-fire', 'fire');
bindHoldBtn('m-jump', 'jump');
bindHoldBtn('m-roll', 'roll');
bindHoldBtn('m-reload', 'reload');
bindHoldBtn('m-ult', 'ult');
document.getElementById('m-swap')?.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  socket.emit('swap_weapon_3d', { delta: 1 });
});

// 3D 파티클/이펙트 헬퍼
const ptGeo = new THREE.BoxGeometry(0.28, 0.28, 0.28);
const ptMatCache = new Map();
function getPtMat(color) {
  if (!ptMatCache.has(color)) ptMatCache.set(color, new THREE.MeshBasicMaterial({ color }));
  return ptMatCache.get(color);
}
function spawnBurst(x, y, z, color, count = 12, speed = 0.25) {
  const mat = getPtMat(color);
  for (let i = 0; i < count; i++) {
    const mesh = new THREE.Mesh(ptGeo, mat);
    mesh.position.set(x, y, z);
    scene.add(mesh);
    particles.push({
      mesh,
      vx: (Math.random() - 0.5) * speed * 2,
      vy: 0.08 + Math.random() * speed * 1.4,
      vz: (Math.random() - 0.5) * speed * 2,
      life: 0.55 + Math.random() * 0.25,
      maxLife: 0.8
    });
  }
}

function spawnSlashArc(x, y, z, yawAng, step, color) {
  const arc = new THREE.Mesh(
    new THREE.TorusGeometry(2.1, step === 3 ? 0.24 : 0.14, 8, 20, Math.PI * 0.9),
    new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.9, side: THREE.DoubleSide })
  );
  arc.position.set(x, y, z);
  arc.rotation.order = 'YXZ';
  arc.rotation.y = yawAng - Math.PI / 2;
  arc.rotation.x = step === 3 ? 0.35 : Math.PI / 2 + (step === 1 ? -0.35 : 0.35);
  scene.add(arc);
  activeFx.push({ obj: arc, life: 0.22, maxLife: 0.22, kind: 'slash' });
}

const upAxis = new THREE.Vector3(0, 1, 0);
function spawnUltBeam(x, y, z, yawAng, len, color) {
  const beam = new THREE.Mesh(
    new THREE.CylinderGeometry(0.65, 0.95, len, 12),
    new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.88 })
  );
  const fx = -Math.sin(yawAng);
  const fz = -Math.cos(yawAng);
  beam.position.set(x + fx * (len / 2), y, z + fz * (len / 2));
  beam.quaternion.setFromUnitVectors(upAxis, new THREE.Vector3(fx, 0, fz).normalize());
  scene.add(beam);
  activeFx.push({ obj: beam, life: 0.38, maxLife: 0.38, kind: 'beam' });
}

function spawnRingWave(x, y, z, radius, color) {
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(0.6, 1.15, 36),
    new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.85, side: THREE.DoubleSide })
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.set(x, y, z);
  scene.add(ring);
  activeFx.push({ obj: ring, life: 0.45, maxLife: 0.45, kind: 'wave', maxScale: radius });
}

function spawnChargeTelegraph(ef) {
  const isBeam = ['cyclops', 'ironman', 'shangchi', 'mystique'].includes(ef.hero);
  if (isBeam) {
    const len = ef.hero === 'cyclops' ? 30 : ef.hero === 'ironman' ? 24 : ef.hero === 'shangchi' ? 20 : 12;
    const lane = new THREE.Mesh(
      new THREE.PlaneGeometry(2.6, len),
      new THREE.MeshBasicMaterial({ color: ef.color || '#ff2a2a', transparent: true, opacity: 0.42, side: THREE.DoubleSide })
    );
    const fx = -Math.sin(ef.yaw);
    const fz = -Math.cos(ef.yaw);
    lane.rotation.order = 'YXZ';
    lane.rotation.y = ef.yaw;
    lane.rotation.x = -Math.PI / 2;
    lane.position.set(ef.x + fx * (len / 2), Math.max(0.18, ef.y - 1.3), ef.z + fz * (len / 2));
    scene.add(lane);
    activeFx.push({ obj: lane, life: 0.3, maxLife: 0.3, kind: 'telegraph' });
  } else {
    const rad = ef.hero === 'hulk' ? 11.5 : 11;
    const cx = ef.hero === 'loki' ? ef.x - Math.sin(ef.yaw) * 8 : ef.x;
    const cz = ef.hero === 'loki' ? ef.z - Math.cos(ef.yaw) * 8 : ef.z;
    const circ = new THREE.Mesh(
      new THREE.RingGeometry(rad - 0.8, rad, 40),
      new THREE.MeshBasicMaterial({ color: ef.color || '#fde047', transparent: true, opacity: 0.72, side: THREE.DoubleSide })
    );
    circ.rotation.x = -Math.PI / 2;
    circ.position.set(cx, 0.16, cz);
    scene.add(circ);
    activeFx.push({ obj: circ, life: 0.3, maxLife: 0.3, kind: 'telegraph' });
  }
}

// 서버 상태 수신 및 보간
socket.on('brawl_state_3d', (state) => {
  latestState = state;
  const now = performance.now();

  const seenP = new Set();
  for (const sp of state.players) {
    seenP.add(sp.id);
    const ex = interpPlayers.get(sp.id);
    if (!ex || Math.hypot(sp.x - ex.rx, sp.z - ex.rz) > 8) {
      interpPlayers.set(sp.id, { ...sp, rx: sp.x, ry: sp.y, rz: sp.z, tx: sp.x, ty: sp.y, tz: sp.z, pTime: now });
    } else {
      const rx = ex.rx; const ry = ex.ry; const rz = ex.rz;
      Object.assign(ex, sp);
      ex.rx = rx; ex.ry = ry; ex.rz = rz;
      ex.tx = sp.x; ex.ty = sp.y; ex.tz = sp.z; ex.pTime = now;
    }
    if (!heroRigs.has(sp.id)) {
      const rig = createHeroRig(sp.hero, sp.team);
      scene.add(rig.root);
      heroRigs.set(sp.id, rig);
    }
  }
  for (const [id, rig] of heroRigs.entries()) {
    if (!seenP.has(id)) {
      scene.remove(rig.root);
      heroRigs.delete(id);
      interpPlayers.delete(id);
    }
  }

  const seenPr = new Set();
  for (const pr of state.projectiles) {
    seenPr.add(pr.id);
    const ex = interpProjectiles.get(pr.id);
    if (!ex) {
      interpProjectiles.set(pr.id, { ...pr, rx: pr.x, ry: pr.y, rz: pr.z, pTime: now });
      const geo = pr.kind.includes('captain')
        ? new THREE.CylinderGeometry(0.55, 0.55, 0.14, 16)
        : pr.kind.includes('thor')
          ? new THREE.BoxGeometry(0.85, 0.45, 0.45)
          : new THREE.SphereGeometry(pr.kind.includes('main') ? 0.36 : 0.22, 10, 8);
      const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: pr.color || '#00f5d4' }));
      mesh.position.set(pr.x, pr.y, pr.z);
      scene.add(mesh);
      projMeshes.set(pr.id, mesh);
    } else {
      Object.assign(ex, pr);
      ex.pTime = now;
    }
  }
  for (const [id, m] of projMeshes.entries()) {
    if (!seenPr.has(id)) {
      scene.remove(m);
      projMeshes.delete(id);
      interpProjectiles.delete(id);
    }
  }

  // 이펙트 처리
  for (const ef of state.effects) {
    if (ef.type === 'banner') {
      hudBanner.textContent = ef.text;
      hudBanner.classList.remove('hidden');
      bannerTimer = 3.2;
      playSfx('ui');
    } else if (ef.type === 'muzzle') {
      if (ef.playerId === myId) playSfx('shot');
      spawnBurst(ef.x, ef.y, ef.z, ef.color || '#ffd166', 4, 0.16);
    } else if (ef.type === 'weapon_swap' && ef.playerId === myId) {
      playSfx('swap');
    } else if (ef.type === 'reload_start' && ef.playerId === myId) {
      playSfx('reload');
    } else if (ef.type === 'roll') {
      if (ef.playerId === myId) playSfx('roll');
      spawnBurst(ef.x, ef.y, ef.z, ef.color || '#cbd5e1', 7, 0.14);
    } else if (ef.type === 'melee_swing') {
      if (ef.playerId === myId) playSfx('punch');
      spawnSlashArc(ef.x, ef.y, ef.z, ef.yaw, ef.step, ef.color || '#ffd166');
    } else if (ef.type === 'hit_impact') {
      floatingTexts.push({
        x: ef.x, y: ef.y, z: ef.z,
        text: ef.heavy ? `-${ef.value}!` : `-${ef.value}`,
        color: ef.heavy ? '#ffd166' : '#ff4d6d',
        size: ef.heavy ? 22 : 16,
        life: 0.9
      });
      spawnBurst(ef.x, ef.y, ef.z, ef.heavy ? '#ffd166' : '#ff4d6d', ef.heavy ? 14 : 7, ef.heavy ? 0.34 : 0.2);
      if (window.DoomAudio) window.DoomAudio.playHeroHitSfx(ef.hero, ef.heavy);
      if (ef.killed && window.DoomAudio) window.DoomAudio.playKillStinger();
      if (ef.attackerId === myId) {
        hitmarkerTimer = 0.2;
        comboCount = ef.combo || comboCount + 1;
        comboTimer = 2.6;
        screenShake = Math.max(screenShake, ef.heavy ? 0.38 : 0.12);
        if (ef.heavy) hitStopMs = ef.killed ? 70 : 45;
      }
    } else if (ef.type === 'heal_impact') {
      floatingTexts.push({ x: ef.x, y: ef.y, z: ef.z, text: `+${ef.value} HP`, color: '#4ade80', size: 18, life: 1.0 });
      spawnBurst(ef.x, ef.y, ef.z, '#4ade80', 8, 0.16);
    } else if (ef.type === 'heal_wave') {
      playSfx('heal');
      spawnRingWave(ef.x, ef.y, ef.z, ef.radius || 12, ef.color || '#4ade80');
    } else if (ef.type === 'dodge') {
      playSfx('dodge');
      floatingTexts.push({ x: ef.x, y: ef.y, z: ef.z, text: '⚡ 저스트 회피!', color: '#38bdf8', size: 20, life: 1.0 });
      spawnBurst(ef.x, ef.y, ef.z, '#38bdf8', 10, 0.22);
    } else if (ef.type === 'skill_charge') {
      playSfx('charge');
      spawnChargeTelegraph(ef);
    } else if (ef.type === 'ult_beam') {
      playSfx('beam');
      screenShake = Math.max(screenShake, 0.45);
      spawnUltBeam(ef.x, ef.y, ef.z, ef.yaw, ef.length || 24, ef.color || '#00f5d4');
    } else if (ef.type === 'ult_aoe') {
      playSfx('shockwave');
      screenShake = Math.max(screenShake, 0.45);
      spawnRingWave(ef.x, ef.y, ef.z, ef.radius || 11, ef.color || '#4ade80');
      spawnBurst(ef.x, ef.y + 0.8, ef.z, ef.color || '#4ade80', 18, 0.35);
    } else if (ef.type === 'ult_dash') {
      playSfx('slide');
      spawnBurst(ef.x2, ef.y, ef.z2, '#fbbf24', 14, 0.3);
    } else if (ef.type === 'explosion') {
      playSfx('explosion');
      screenShake = Math.max(screenShake, 0.36);
      spawnBurst(ef.x, ef.y, ef.z, ef.color || '#ff9f1c', 20, 0.4);
    }
  }

  updateHudDOM(state);
});

function updateHudDOM(state) {
  hudCount.textContent = state.participantCount;
  hudBlue.textContent = state.blueKills;
  hudRed.textContent = state.redKills;
  hudTimer.textContent = `${String(Math.floor(state.timeLeft / 60)).padStart(2, '0')}:${String(state.timeLeft % 60).padStart(2, '0')}`;

  const top3 = [...state.players].sort((a, b) => b.score - a.score).slice(0, 3);
  hudLbRows.innerHTML = top3.map((p, i) => `
    <div class="mini-lb-row ${p.id === myId ? 'me' : ''}">
      <span>${i + 1}. ${p.nickname}</span>
      <span>${p.score}점</span>
    </div>
  `).join('');

  const me = state.players.find((p) => p.id === myId);
  if (!me) return;
  const hCfg = heroMap.get(me.hero);
  if (hCfg) {
    hudMeLabel.textContent = `[${me.team === 'blue' ? '블루' : '레드'} · ${hCfg.roleName}] ${me.nickname} · ${hCfg.name}`;
    for (let s = 0; s < 3; s++) {
      document.getElementById(`w-slot-${s}`).classList.toggle('active', me.weaponSlot === s);
      document.getElementById(`w-name-${s}`).textContent = hCfg.weapons[s].name;
      if (s > 0) {
        document.getElementById(`w-ammo-${s}`).textContent = `${me.ammo[s]}/${me.maxAmmo[s]}`;
      }
    }
    const cw = hCfg.weapons[me.weaponSlot];
    hudWeaponCur.textContent = cw.name;
    hudAmmoBig.textContent = me.weaponSlot === 0 ? '∞ 근접' : `${me.ammo[me.weaponSlot]} / ${me.maxAmmo[me.weaponSlot]}`;
  }

  const hpPct = Math.max(0, Math.min(100, (me.hp / me.maxHp) * 100));
  hudHpFill.style.width = `${hpPct}%`;
  hudHpText.textContent = `${me.hp} / ${me.maxHp}`;

  chipRoll.classList.toggle('ready', me.rollCd <= 0);
  chipRoll.innerHTML = me.rollCd <= 0 ? '<strong>C</strong> 구르기 준비' : `<strong>C</strong> ${(me.rollCd / 30).toFixed(1)}초`;
  chipUlt.classList.toggle('ready', me.ultCd <= 0);
  chipUlt.innerHTML = me.ultCd <= 0 ? '<strong>F</strong> 필살기 준비!' : `<strong>F</strong> ${Math.ceil(me.ultCd / 30)}초`;

  crosshair.classList.toggle('ads', me.ads);
  if (me.reloadTimer > 0 && me.reloadDuration > 0) {
    reloadRingWrap.classList.remove('hidden');
    reloadBarFill.style.width = `${(1 - me.reloadTimer / me.reloadDuration) * 100}%`;
  } else {
    reloadRingWrap.classList.add('hidden');
  }
}

socket.on('brawl_over_3d', ({ leaderboard, reason, winnerTeam, blueKills, redKills }) => {
  if (document.pointerLockElement) document.exitPointerLock();
  resultModal.classList.remove('hidden');
  const winTxt = winnerTeam === 'blue' ? '🔵 블루팀 승리!' : winnerTeam === 'red' ? '🔴 레드팀 승리!' : '🤝 무승부!';
  resultDesc.textContent = `${winTxt} · ${reason} (블루 ${blueKills} : ${redKills} 레드)`;
  resultScores.innerHTML = leaderboard.map((e, i) => `
    <div class="lb-row ${i === 0 ? 'top-rank' : ''}">
      <span>${i + 1}위 <strong style="color:${e.team === 'blue' ? '#4cc9f0' : '#ff4d6d'}">[${e.team === 'blue' ? '블루' : '레드'}]</strong> ${e.nickname}</span>
      <span>${heroMap.get(e.hero)?.name || e.hero}</span>
      <span>${e.kills} / ${e.deaths}</span>
      <span>${e.score}점</span>
    </div>
  `).join('');
});

// 2D 투영 오버레이 (닉네임·체력바·데미지/힐/회피 플로팅 텍스트)
const tmpVec = new THREE.Vector3();
function renderOverlay2D(dt) {
  hctx.clearRect(0, 0, hudCanvas.width, hudCanvas.height);
  if (!inBattle) return;

  for (const p of interpPlayers.values()) {
    if (p.id === myId || p.respawnTimer > 0) continue;
    tmpVec.set(p.rx, p.ry + 2.8, p.rz);
    tmpVec.project(camera);
    if (tmpVec.z > 1) continue;
    const sx = (tmpVec.x * 0.5 + 0.5) * hudCanvas.width;
    const sy = (-tmpVec.y * 0.5 + 0.5) * hudCanvas.height;
    const teamCol = p.team === 'blue' ? '#4cc9f0' : '#ff4d6d';

    hctx.fillStyle = teamCol;
    hctx.font = 'bold 12px sans-serif';
    hctx.textAlign = 'center';
    hctx.strokeStyle = '#090d14';
    hctx.lineWidth = 3;
    hctx.strokeText(p.nickname, sx, sy - 8);
    hctx.fillText(p.nickname, sx, sy - 8);

    hctx.fillStyle = '#0f172a';
    hctx.fillRect(sx - 24, sy - 4, 48, 6);
    hctx.fillStyle = teamCol;
    hctx.fillRect(sx - 23, sy - 3, Math.max(0, (46 * p.hp) / p.maxHp), 4);
  }

  for (let i = floatingTexts.length - 1; i >= 0; i--) {
    const ft = floatingTexts[i];
    ft.life -= dt;
    ft.y += dt * 1.4;
    tmpVec.set(ft.x, ft.y, ft.z);
    tmpVec.project(camera);
    if (tmpVec.z <= 1) {
      const sx = (tmpVec.x * 0.5 + 0.5) * hudCanvas.width;
      const sy = (-tmpVec.y * 0.5 + 0.5) * hudCanvas.height;
      hctx.globalAlpha = Math.max(0, Math.min(1, ft.life));
      hctx.font = `900 ${ft.size}px sans-serif`;
      hctx.textAlign = 'center';
      hctx.strokeStyle = '#090d14';
      hctx.lineWidth = 4;
      hctx.strokeText(ft.text, sx, sy);
      hctx.fillStyle = ft.color;
      hctx.fillText(ft.text, sx, sy);
      hctx.globalAlpha = 1;
    }
    if (ft.life <= 0) floatingTexts.splice(i, 1);
  }
}

// 메인 렌더 루프 (60/120Hz 보간 + TPS 카메라)
let prevNow = performance.now();
function animate(now) {
  requestAnimationFrame(animate);
  const dtMs = Math.min(50, Math.max(1, now - prevNow));
  prevNow = now;
  const dt = dtMs / 1000;
  const time = now / 1000;

  if (arenaEnv) updateArena3D(arenaEnv, time);

  if (hitStopMs > 0) {
    hitStopMs -= dtMs;
    renderer.render(scene, camera);
    return;
  }

  if (bannerTimer > 0) {
    bannerTimer -= dt;
    if (bannerTimer <= 0) hudBanner.classList.add('hidden');
  }
  if (hitmarkerTimer > 0) {
    hitmarkerTimer -= dt;
    hitmarker.classList.toggle('hidden', hitmarkerTimer <= 0);
  }
  if (comboTimer > 0) {
    comboTimer -= dt;
    hudCombo.classList.toggle('hidden', comboCount < 2 || comboTimer <= 0);
    hudComboNum.textContent = `${comboCount} HIT!`;
  } else {
    comboCount = 0;
    hudCombo.classList.add('hidden');
  }

  // 플레이어 보간 & 관절 애니메이션
  const blend = 1 - Math.exp(-22 * dt);
  for (const p of interpPlayers.values()) {
    const et = Math.min(1.2, (now - p.pTime) / 33.333);
    p.rx += (p.tx + (p.vx || 0) * et - p.rx) * blend;
    p.ry += (p.ty + (p.vy || 0) * et - p.ry) * blend;
    p.rz += (p.tz + (p.vz || 0) * et - p.rz) * blend;
    if (p.id === myId) {
      p.yaw = yaw;
      p.pitch = pitch;
    }
    const rig = heroRigs.get(p.id);
    if (rig) updateHeroRigAnimation(rig, { ...p, x: p.rx, y: p.ry, z: p.rz }, time);
  }

  // 투사체 보간
  for (const [id, pr] of interpProjectiles.entries()) {
    const et = Math.min(1.2, (now - pr.pTime) / 33.333);
    pr.rx += (pr.x + (pr.vx || 0) * et - pr.rx) * blend;
    pr.ry += (pr.y + (pr.vy || 0) * et - pr.ry) * blend;
    pr.rz += (pr.z + (pr.vz || 0) * et - pr.rz) * blend;
    const m = projMeshes.get(id);
    if (m) {
      m.position.set(pr.rx, pr.ry, pr.rz);
      m.rotation.y += dt * 14;
    }
  }

  // 3D VFX 업데이트
  for (let i = activeFx.length - 1; i >= 0; i--) {
    const fx = activeFx[i];
    fx.life -= dt;
    const ratio = Math.max(0, fx.life / fx.maxLife);
    fx.obj.material.opacity = ratio * 0.88;
    if (fx.kind === 'wave') {
      const s = 1 + (1 - ratio) * (fx.maxScale || 10);
      fx.obj.scale.set(s, s, 1);
    }
    if (fx.life <= 0) {
      scene.remove(fx.obj);
      activeFx.splice(i, 1);
    }
  }

  // 3D 파티클 업데이트
  for (let i = particles.length - 1; i >= 0; i--) {
    const pt = particles[i];
    pt.life -= dt;
    pt.mesh.position.x += pt.vx;
    pt.mesh.position.y += pt.vy;
    pt.mesh.position.z += pt.vz;
    pt.vy -= 0.018;
    pt.mesh.scale.setScalar(Math.max(0.05, pt.life / pt.maxLife));
    if (pt.life <= 0) {
      scene.remove(pt.mesh);
      particles.splice(i, 1);
    }
  }

  // 카메라 업데이트 (홈/선택 화면 = 시네마틱 궤도, 인게임 = 어깨너머 TPS / ADS 줌)
  const me = interpPlayers.get(myId);
  if (inBattle && me) {
    const targetFov = input.ads ? 44 : 65;
    camera.fov += (targetFov - camera.fov) * (1 - Math.exp(-14 * dt));
    camera.updateProjectionMatrix();

    const dist = input.ads ? 3.4 : 6.8;
    const rightOff = input.ads ? 1.05 : 1.35;
    const heightOff = input.ads ? 2.25 : 2.65;

    const fwdX = -Math.sin(yaw) * Math.cos(pitch);
    const fwdY = Math.sin(pitch);
    const fwdZ = -Math.cos(yaw) * Math.cos(pitch);
    const rightX = Math.cos(yaw);
    const rightZ = -Math.sin(yaw);

    let camX = me.rx - fwdX * dist + rightX * rightOff;
    let camY = me.ry + heightOff - fwdY * dist * 0.65;
    let camZ = me.rz - fwdZ * dist + rightZ * rightOff;

    if (mapConfig) {
      camX = Math.max(-mapConfig.halfW + 0.8, Math.min(mapConfig.halfW - 0.8, camX));
      camZ = Math.max(-mapConfig.halfD + 0.8, Math.min(mapConfig.halfD - 0.8, camZ));
    }
    camY = Math.max(1.15, camY);

    if (screenShake > 0.01) {
      camX += (Math.random() - 0.5) * screenShake;
      camY += (Math.random() - 0.5) * screenShake;
      screenShake *= Math.pow(0.08, dt);
    } else {
      screenShake = 0;
    }

    camera.position.set(camX, camY, camZ);
    camera.lookAt(
      me.rx + fwdX * 16 + rightX * rightOff * 0.35,
      me.ry + 1.65 + fwdY * 16,
      me.rz + fwdZ * 16 + rightZ * rightOff * 0.35
    );
  } else {
    // 홈·영웅 선택 화면: 멀티버스 성채 광장을 선회하는 시네마틱 카메라
    const ang = time * 0.16;
    camera.position.set(Math.sin(ang) * 28, 12 + Math.sin(time * 0.3) * 1.5, Math.cos(ang) * 26);
    camera.lookAt(0, 3.5, -4);
  }

  renderer.render(scene, camera);
  renderOverlay2D(dt);
}
requestAnimationFrame(animate);
