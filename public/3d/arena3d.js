import * as THREE from '/vendor/three/three.module.js';

function createStoneTexture(baseHex, lineHex) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 256, 256);

  // 석재 블록 노이즈 패턴
  for (let i = 0; i < 650; i++) {
    const x = Math.random() * 256;
    const y = Math.random() * 256;
    const sz = 2 + Math.random() * 8;
    ctx.fillStyle = Math.random() > 0.5 ? 'rgba(255,255,255,0.035)' : 'rgba(0,0,0,0.08)';
    ctx.fillRect(x, y, sz, sz);
  }

  // 타일 줄눈 + 은은한 에메랄드 룬 라인
  ctx.strokeStyle = lineHex;
  ctx.lineWidth = 2;
  for (let p = 0; p <= 256; p += 64) {
    ctx.beginPath();
    ctx.moveTo(p, 0);
    ctx.lineTo(p, 256);
    ctx.moveTo(0, p);
    ctx.lineTo(256, p);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(9, 7);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function buildArena3D(scene, mapConfig) {
  const { halfW, halfD, pillars, platforms, ramps } = mapConfig;

  scene.background = new THREE.Color('#091310');
  scene.fog = new THREE.FogExp2('#0b1713', 0.0115);

  // 시네마틱 3점 조명 (둠스데이 다크 에메랄드 + 웜 림 라이트)
  const hemi = new THREE.HemisphereLight('#7de2a6', '#1b2029', 0.92);
  scene.add(hemi);

  const dirLight = new THREE.DirectionalLight('#e8fff3', 1.45);
  dirLight.position.set(22, 38, 20);
  dirLight.castShadow = true;
  dirLight.shadow.mapSize.set(2048, 2048);
  dirLight.shadow.camera.left = -45;
  dirLight.shadow.camera.right = 45;
  dirLight.shadow.camera.top = 38;
  dirLight.shadow.camera.bottom = -38;
  dirLight.shadow.camera.near = 5;
  dirLight.shadow.camera.far = 110;
  dirLight.shadow.bias = -0.0008;
  scene.add(dirLight);

  const rimLight = new THREE.DirectionalLight('#38bdf8', 0.55);
  rimLight.position.set(-28, 16, -24);
  scene.add(rimLight);

  // 1) 다층 성채 광장 바닥
  const floorTex = createStoneTexture('#1b2625', 'rgba(112, 224, 0, 0.16)');
  const floorMat = new THREE.MeshStandardMaterial({
    map: floorTex,
    roughness: 0.78,
    metalness: 0.14
  });
  const floor = new THREE.Mesh(new THREE.BoxGeometry(halfW * 2 + 2, 1, halfD * 2 + 2), floorMat);
  floor.position.set(0, -0.5, 0);
  floor.receiveShadow = true;
  scene.add(floor);

  // 중앙 격전지 발광 룬 원형
  const ringMat = new THREE.MeshBasicMaterial({
    color: '#70e000',
    transparent: true,
    opacity: 0.32,
    side: THREE.DoubleSide
  });
  const centerRing = new THREE.Mesh(new THREE.RingGeometry(5.8, 6.4, 48), ringMat);
  centerRing.rotation.x = -Math.PI / 2;
  centerRing.position.y = 0.04;
  scene.add(centerRing);

  const innerRing = new THREE.Mesh(
    new THREE.RingGeometry(2.4, 2.7, 36),
    new THREE.MeshBasicMaterial({ color: '#38bdf8', transparent: true, opacity: 0.28, side: THREE.DoubleSide })
  );
  innerRing.rotation.x = -Math.PI / 2;
  innerRing.position.y = 0.04;
  scene.add(innerRing);

  // 팀 진영 바닥 라인 (서쪽 블루 / 동쪽 레드)
  const blueZone = new THREE.Mesh(
    new THREE.PlaneGeometry(14, 24),
    new THREE.MeshBasicMaterial({ color: '#38bdf8', transparent: true, opacity: 0.08, side: THREE.DoubleSide })
  );
  blueZone.rotation.x = -Math.PI / 2;
  blueZone.position.set(-28, 0.03, 0);
  scene.add(blueZone);

  const redZone = new THREE.Mesh(
    new THREE.PlaneGeometry(14, 24),
    new THREE.MeshBasicMaterial({ color: '#ff4d6d', transparent: true, opacity: 0.08, side: THREE.DoubleSide })
  );
  redZone.rotation.x = -Math.PI / 2;
  redZone.position.set(28, 0.03, 0);
  scene.add(redZone);

  // 공용 석재 재질
  const wallTex = createStoneTexture('#202b32', 'rgba(148, 163, 184, 0.14)');
  wallTex.repeat.set(3, 2);
  const stoneMat = new THREE.MeshStandardMaterial({
    map: wallTex,
    roughness: 0.72,
    metalness: 0.22
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: '#2d4a3e',
    roughness: 0.52,
    metalness: 0.35
  });
  const glowMat = new THREE.MeshStandardMaterial({
    color: '#70e000',
    emissive: '#38b000',
    emissiveIntensity: 1.5,
    roughness: 0.2
  });

  // 2) 외곽 성벽 & 흉벽
  const wallH = 6.2;
  const wallT = 1.8;
  const wallSpecs = [
    { x: 0, z: -halfD - wallT / 2, w: halfW * 2 + wallT * 2, d: wallT },
    { x: 0, z: halfD + wallT / 2, w: halfW * 2 + wallT * 2, d: wallT },
    { x: -halfW - wallT / 2, z: 0, w: wallT, d: halfD * 2 },
    { x: halfW + wallT / 2, z: 0, w: wallT, d: halfD * 2 }
  ];
  for (const ws of wallSpecs) {
    const wMesh = new THREE.Mesh(new THREE.BoxGeometry(ws.w, wallH, ws.d), stoneMat);
    wMesh.position.set(ws.x, wallH / 2, ws.z);
    wMesh.receiveShadow = true;
    wMesh.castShadow = true;
    scene.add(wMesh);

    const cap = new THREE.Mesh(new THREE.BoxGeometry(ws.w + 0.3, 0.55, ws.d + 0.3), trimMat);
    cap.position.set(ws.x, wallH + 0.25, ws.z);
    scene.add(cap);
  }

  // 원경 라트베리아 성채 실루엣 타워들
  const towerMat = new THREE.MeshStandardMaterial({ color: '#101b1e', roughness: 0.85, metalness: 0.15 });
  const towerPositions = [
    [-46, -34, 24, 10], [-20, -40, 32, 12], [18, -39, 28, 11], [46, -32, 22, 9],
    [-48, 30, 20, 9], [48, 30, 22, 10], [0, -44, 40, 14]
  ];
  for (const [tx, tz, th, tw] of towerPositions) {
    const tMesh = new THREE.Mesh(new THREE.BoxGeometry(tw, th, tw), towerMat);
    tMesh.position.set(tx, th / 2, tz);
    scene.add(tMesh);

    const spire = new THREE.Mesh(new THREE.ConeGeometry(tw * 0.65, 9, 4), towerMat);
    spire.position.set(tx, th + 4.5, tz);
    spire.rotation.y = Math.PI / 4;
    scene.add(spire);

    const beacon = new THREE.Mesh(new THREE.BoxGeometry(1.6, 3.2, 1.6), glowMat);
    beacon.position.set(tx, th - 4, tz > 0 ? tz - tw / 2 : tz + tw / 2);
    scene.add(beacon);
  }

  // 3) 엄폐 석재 기둥 4개 (서버 충돌 반지름과 1:1 일치)
  for (const pil of pillars) {
    const col = new THREE.Mesh(
      new THREE.CylinderGeometry(pil.r * 0.96, pil.r, pil.h, 10),
      stoneMat
    );
    col.position.set(pil.x, pil.h / 2, pil.z);
    col.castShadow = true;
    col.receiveShadow = true;
    scene.add(col);

    const base = new THREE.Mesh(new THREE.CylinderGeometry(pil.r * 1.12, pil.r * 1.16, 0.7, 10), trimMat);
    base.position.set(pil.x, 0.35, pil.z);
    base.receiveShadow = true;
    scene.add(base);

    const crown = new THREE.Mesh(new THREE.CylinderGeometry(pil.r * 1.16, pil.r * 1.05, 0.8, 10), trimMat);
    crown.position.set(pil.x, pil.h + 0.4, pil.z);
    scene.add(crown);

    const runeRing = new THREE.Mesh(new THREE.TorusGeometry(pil.r * 1.01, 0.11, 8, 16), glowMat);
    runeRing.rotation.x = Math.PI / 2;
    runeRing.position.set(pil.x, pil.h * 0.56, pil.z);
    scene.add(runeRing);
  }

  // 4) 북/남 2층 고지대 플랫폼 2개
  for (const pl of platforms) {
    const w = pl.xMax - pl.xMin;
    const d = pl.zMax - pl.zMin;
    const cx = (pl.xMin + pl.xMax) / 2;
    const cz = (pl.zMin + pl.zMax) / 2;

    const deck = new THREE.Mesh(new THREE.BoxGeometry(w, pl.y, d), stoneMat);
    deck.position.set(cx, pl.y / 2, cz);
    deck.castShadow = true;
    deck.receiveShadow = true;
    scene.add(deck);

    const edge = new THREE.Mesh(new THREE.BoxGeometry(w + 0.2, 0.28, d + 0.2), trimMat);
    edge.position.set(cx, pl.y - 0.14, cz);
    scene.add(edge);

    // 고지대 전면 발광 라인
    const stripZ = cz < 0 ? pl.zMax + 0.05 : pl.zMin - 0.05;
    const strip = new THREE.Mesh(new THREE.BoxGeometry(w, 0.22, 0.14), glowMat);
    strip.position.set(cx, pl.y - 0.05, stripZ);
    scene.add(strip);
  }

  // 5) 4개 경사로 (y: 0 <-> 3.2 선형 상승, 서버 getFloorHeight와 1:1 일치)
  for (const r of ramps) {
    const w = r.xMax - r.xMin;
    const d = r.zMax - r.zMin;
    const dy = r.yEnd - r.yStart;
    const cx = (r.xMin + r.xMax) / 2;
    const cz = (r.zMin + r.zMax) / 2;
    const cy = (r.yStart + r.yEnd) / 2;
    const slopeLen = Math.hypot(w, dy);
    const angle = Math.atan2(dy, w);

    const rampMesh = new THREE.Mesh(new THREE.BoxGeometry(slopeLen, 0.48, d), trimMat);
    rampMesh.position.set(cx, cy - 0.24, cz);
    rampMesh.rotation.z = angle;
    rampMesh.receiveShadow = true;
    rampMesh.castShadow = true;
    scene.add(rampMesh);

    // 경사로 하부 지지 삼각 벽 대신 간단한 블록 보강
    const supportH = Math.max(0.2, cy);
    const sup = new THREE.Mesh(new THREE.BoxGeometry(w * 0.65, supportH, d - 0.2), stoneMat);
    sup.position.set(cx + (dy > 0 ? w * 0.18 : -w * 0.18), supportH / 2, cz);
    scene.add(sup);
  }

  // 6) 코너 화로 횃불 (실시간 깜빡이는 PointLight + 3D 불꽃)
  const torches = [];
  const torchCoords = [
    [-31, -21], [31, -21], [-31, 21], [31, 21], [0, -17], [0, 17]
  ];
  const flameMat = new THREE.MeshBasicMaterial({ color: '#ff9f1c' });
  const ironMat = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.4, metalness: 0.8 });
  for (const [tx, tz] of torchCoords) {
    const baseY = Math.abs(tx) < 5 ? 3.2 : 0;
    const stand = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.65, 2.2, 6), ironMat);
    stand.position.set(tx, baseY + 1.1, tz);
    scene.add(stand);

    const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 0.5, 0.55, 8), ironMat);
    bowl.position.set(tx, baseY + 2.35, tz);
    scene.add(bowl);

    const flame = new THREE.Mesh(new THREE.ConeGeometry(0.65, 1.8, 6), flameMat);
    flame.position.set(tx, baseY + 3.45, tz);
    scene.add(flame);

    const light = new THREE.PointLight('#ff9f1c', Math.abs(tx) < 5 ? 18 : 14, 24, 1.4);
    light.position.set(tx, baseY + 4.1, tz);
    scene.add(light);
    torches.push({ flame, light, baseY, phase: Math.random() * Math.PI * 2 });
  }

  // 7) 밤하늘 회전 멀티버스 균열 포털 (둠스데이 시그니처)
  const portalGroup = new THREE.Group();
  portalGroup.position.set(0, 29, -46);
  const outerTorus = new THREE.Mesh(
    new THREE.TorusGeometry(13.5, 0.65, 12, 48),
    new THREE.MeshBasicMaterial({ color: '#70e000' })
  );
  const innerTorus = new THREE.Mesh(
    new THREE.TorusGeometry(8.5, 0.45, 10, 36),
    new THREE.MeshBasicMaterial({ color: '#38bdf8' })
  );
  const portalCore = new THREE.Mesh(
    new THREE.CircleGeometry(8.2, 32),
    new THREE.MeshBasicMaterial({ color: '#103b25', transparent: true, opacity: 0.65, side: THREE.DoubleSide })
  );
  portalGroup.add(outerTorus, innerTorus, portalCore);

  const portalCubes = [];
  const cubeGeo = new THREE.BoxGeometry(1.1, 1.1, 1.1);
  for (let i = 0; i < 16; i++) {
    const cm = new THREE.Mesh(cubeGeo, new THREE.MeshBasicMaterial({ color: i % 2 === 0 ? '#70e000' : '#4cc9f0' }));
    const ang = (i / 16) * Math.PI * 2;
    cm.position.set(Math.cos(ang) * 14.5, Math.sin(ang) * 14.5, 0);
    portalGroup.add(cm);
    portalCubes.push({ mesh: cm, ang });
  }
  scene.add(portalGroup);

  // 밤하늘 별/에너지 파티클
  const starCount = 260;
  const starPos = new Float32Array(starCount * 3);
  for (let i = 0; i < starCount; i++) {
    starPos[i * 3] = (Math.random() - 0.5) * 140;
    starPos[i * 3 + 1] = 14 + Math.random() * 48;
    starPos[i * 3 + 2] = (Math.random() - 0.5) * 120;
  }
  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
  const stars = new THREE.Points(
    starGeo,
    new THREE.PointsMaterial({ color: '#a7f3d0', size: 0.45, transparent: true, opacity: 0.72 })
  );
  scene.add(stars);

  return {
    portalGroup,
    outerTorus,
    innerTorus,
    portalCubes,
    centerRing,
    innerRing,
    torches
  };
}

export function updateArena3D(env, time) {
  if (!env) return;
  env.outerTorus.rotation.z = time * 0.45;
  env.innerTorus.rotation.z = -time * 0.8;
  for (const c of env.portalCubes) {
    const a = c.ang + time * 0.35;
    c.mesh.position.set(Math.cos(a) * 14.8, Math.sin(a) * 14.8, Math.sin(time * 2 + a) * 1.4);
    c.mesh.rotation.x = time;
    c.mesh.rotation.y = time * 0.8;
  }
  env.centerRing.material.opacity = 0.24 + Math.sin(time * 2.2) * 0.08;
  env.innerRing.material.opacity = 0.22 + Math.cos(time * 2.8) * 0.08;
  for (const t of env.torches) {
    const fl = 0.88 + Math.sin(time * 9 + t.phase) * 0.14 + Math.sin(time * 17 + t.phase) * 0.06;
    t.flame.scale.set(fl, fl * 1.08, fl);
    t.light.intensity = (t.baseY > 0 ? 18 : 14) * fl;
  }
}
