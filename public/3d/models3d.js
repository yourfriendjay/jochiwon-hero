import * as THREE from '/vendor/three/three.module.js';

const HERO_STYLE = {
  ironman: { suit: '#dc2626', accent: '#fbbf24', skin: '#fbbf24', glow: '#00f5d4', helmet: true, cape: null, scale: 1.0 },
  mystique: { suit: '#2563eb', accent: '#f8fafc', skin: '#3b82f6', glow: '#60a5fa', hair: '#b91c1c', scale: 0.96 },
  shangchi: { suit: '#b91c1c', accent: '#f59e0b', skin: '#f1c29f', glow: '#f59e0b', hair: '#111827', tenRings: true, scale: 0.99 },
  captain: { suit: '#1d4ed8', accent: '#e63946', skin: '#8d5524', glow: '#60a5fa', wings: true, scale: 1.02 },
  thor: { suit: '#334155', accent: '#e2e8f0', skin: '#f1c29f', glow: '#90e0ef', cape: '#991b1b', scale: 1.06 },
  hulk: { suit: '#7e22ce', accent: '#4ade80', skin: '#22c55e', glow: '#4ade80', hair: '#111827', scale: 1.24, bulky: true },
  cyclops: { suit: '#1d4ed8', accent: '#facc15', skin: '#f1c29f', glow: '#ff1e1e', visor: '#ff1e1e', hair: '#78350f', scale: 1.0 },
  loki: { suit: '#15803d', accent: '#eab308', skin: '#f1c29f', glow: '#4ade80', cape: '#14532d', horns: true, scale: 1.0 },
  invisible: { suit: '#0284c7', accent: '#f8fafc', skin: '#f1c29f', glow: '#7dd3fc', hair: '#eab308', scale: 0.96 },
  spiderman: { suit: '#e11d48', accent: '#1d4ed8', skin: '#e11d48', glow: '#f8fafc', helmet: true, scale: 0.96 }
};

function makeWeaponMesh(heroKey, slot, glowHex) {
  const g = new THREE.Group();
  const metal = new THREE.MeshStandardMaterial({ color: '#cbd5e1', metalness: 0.72, roughness: 0.28 });
  const dark = new THREE.MeshStandardMaterial({ color: '#1e293b', metalness: 0.5, roughness: 0.45 });
  const accent = new THREE.MeshStandardMaterial({
    color: glowHex,
    emissive: glowHex,
    emissiveIntensity: 0.85,
    roughness: 0.25
  });

  if (slot === 0) {
    // 근접 무기 (영웅별 고유 실루엣)
    if (heroKey === 'thor') {
      const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.055, 1.35, 8), new THREE.MeshStandardMaterial({ color: '#78350f' }));
      handle.position.y = 0.42;
      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.34, 0.16), metal);
      blade.position.y = 1.02;
      const edge = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.38, 0.18), accent);
      edge.position.set(0.28, 1.02, 0);
      g.add(handle, blade, edge);
    } else if (heroKey === 'captain') {
      const shield = new THREE.Mesh(new THREE.CylinderGeometry(0.52, 0.52, 0.09, 20), new THREE.MeshStandardMaterial({ color: '#dc2626', metalness: 0.65, roughness: 0.25 }));
      shield.rotation.z = Math.PI / 2;
      shield.position.set(0.18, 0.12, -0.2);
      const mid = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, 0.11, 20), new THREE.MeshStandardMaterial({ color: '#f8fafc', metalness: 0.5, roughness: 0.3 }));
      mid.rotation.z = Math.PI / 2;
      mid.position.copy(shield.position);
      const star = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.13, 12), new THREE.MeshStandardMaterial({ color: '#1d4ed8', metalness: 0.6, roughness: 0.25 }));
      star.rotation.z = Math.PI / 2;
      star.position.copy(shield.position);
      g.add(shield, mid, star);
    } else if (heroKey === 'shangchi') {
      const staff = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.6, 8), new THREE.MeshStandardMaterial({ color: '#7f1d1d' }));
      staff.position.y = 0.5;
      const r1 = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.04, 8, 16), accent);
      r1.position.y = 0.9;
      const r2 = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.04, 8, 16), new THREE.MeshStandardMaterial({ color: '#38bdf8', emissive: '#38bdf8', emissiveIntensity: 0.7 }));
      r2.position.y = 0.2;
      g.add(staff, r1, r2);
    } else if (heroKey === 'hulk') {
      const fist = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.46, 0.5), accent);
      fist.position.set(0, -0.05, -0.15);
      g.add(fist);
    } else {
      // 에너지 블레이드 / 쌍단검 / 택티컬 바톤
      const hilt = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.32, 0.12), dark);
      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.05, 0.2), accent);
      blade.position.y = 0.66;
      g.add(hilt, blade);
    }
    g.rotation.x = -0.35;
  } else if (slot === 1) {
    // 보조 권총 / 속사기
    const grip = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.28, 0.14), dark);
    grip.position.set(0, -0.12, 0);
    const barrel = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.14, 0.48), metal);
    barrel.position.set(0, 0.04, -0.2);
    const tip = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 0.14), accent);
    tip.position.set(0, 0.04, -0.46);
    g.add(grip, barrel, tip);
  } else {
    // 메인 중화기 / 마법 스태프 / 캐논
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.24, 0.92), dark);
    body.position.set(0, 0.02, -0.28);
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 0.72, 10), metal);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.06, -0.82);
    const core = new THREE.Mesh(new THREE.BoxGeometry(0.21, 0.09, 0.5), accent);
    core.position.set(0, 0.14, -0.36);
    g.add(body, barrel, core);
  }
  return g;
}

export function createHeroRig(heroKey, team) {
  const st = HERO_STYLE[heroKey] || HERO_STYLE.ironman;
  const root = new THREE.Group();
  root.scale.setScalar(st.scale);

  const bodyPivot = new THREE.Group();
  root.add(bodyPivot);

  const suitMat = new THREE.MeshStandardMaterial({ color: st.suit, roughness: 0.48, metalness: 0.28 });
  const accentMat = new THREE.MeshStandardMaterial({ color: st.accent, roughness: 0.35, metalness: 0.45 });
  const skinMat = new THREE.MeshStandardMaterial({ color: st.skin, roughness: 0.55, metalness: 0.15 });
  const glowMat = new THREE.MeshStandardMaterial({
    color: st.glow,
    emissive: st.glow,
    emissiveIntensity: 1.35,
    roughness: 0.2
  });

  const mats = [suitMat, accentMat, skinMat];
  const origEmissive = mats.map((m) => m.emissive.getHex());

  // 발밑 팀 링
  const teamCol = team === 'blue' ? '#4cc9f0' : '#ff4d6d';
  const footRing = new THREE.Mesh(
    new THREE.RingGeometry(0.62, 0.8, 24),
    new THREE.MeshBasicMaterial({ color: teamCol, transparent: true, opacity: 0.72, side: THREE.DoubleSide })
  );
  footRing.rotation.x = -Math.PI / 2;
  footRing.position.y = 0.04;
  root.add(footRing);

  // 다리 관절 (좌/우)
  const legW = st.bulky ? 0.34 : 0.25;
  const legGeo = new THREE.BoxGeometry(legW, 0.88, legW * 1.1);
  const leftLegPivot = new THREE.Group();
  leftLegPivot.position.set(-0.2, 0.88, 0);
  const leftLeg = new THREE.Mesh(legGeo, suitMat);
  leftLeg.position.y = -0.44;
  leftLeg.castShadow = true;
  leftLegPivot.add(leftLeg);

  const rightLegPivot = new THREE.Group();
  rightLegPivot.position.set(0.2, 0.88, 0);
  const rightLeg = new THREE.Mesh(legGeo, suitMat);
  rightLeg.position.y = -0.44;
  rightLeg.castShadow = true;
  rightLegPivot.add(rightLeg);

  bodyPivot.add(leftLegPivot, rightLegPivot);

  // 상체 피벗 (피치/회피 기울임/베기 회전용)
  const upperPivot = new THREE.Group();
  upperPivot.position.set(0, 0.9, 0);
  bodyPivot.add(upperPivot);

  const torsoW = st.bulky ? 0.98 : 0.72;
  const torsoD = st.bulky ? 0.54 : 0.4;
  const torso = new THREE.Mesh(new THREE.BoxGeometry(torsoW, 0.82, torsoD), st.bulky ? skinMat : suitMat);
  torso.position.y = 0.42;
  torso.castShadow = true;
  torso.receiveShadow = true;
  upperPivot.add(torso);

  // 흉부 아머 플레이트 / 아크 리액터
  const chestPlate = new THREE.Mesh(new THREE.BoxGeometry(torsoW * 0.86, 0.42, torsoD + 0.06), accentMat);
  chestPlate.position.set(0, 0.54, -0.02);
  upperPivot.add(chestPlate);

  if (heroKey === 'ironman') {
    const arc = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.08, 16), glowMat);
    arc.rotation.x = Math.PI / 2;
    arc.position.set(0, 0.56, -torsoD / 2 - 0.05);
    upperPivot.add(arc);
  }

  // 어깨 패드
  const shGeo = new THREE.BoxGeometry(st.bulky ? 0.38 : 0.28, 0.24, st.bulky ? 0.4 : 0.3);
  const shL = new THREE.Mesh(shGeo, accentMat);
  shL.position.set(-torsoW / 2 - 0.1, 0.76, 0);
  const shR = new THREE.Mesh(shGeo, accentMat);
  shR.position.set(torsoW / 2 + 0.1, 0.76, 0);
  upperPivot.add(shL, shR);

  // 머리 & 투구/바이저/뿔
  const headPivot = new THREE.Group();
  headPivot.position.set(0, 0.86, 0);
  upperPivot.add(headPivot);

  const head = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.46, 0.46), skinMat);
  head.position.y = 0.24;
  head.castShadow = true;
  headPivot.add(head);

  if (st.hair) {
    const hair = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.2, 0.5), new THREE.MeshStandardMaterial({ color: st.hair }));
    hair.position.set(0, 0.42, 0.02);
    headPivot.add(hair);
  }
  if (st.visor) {
    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.14, 0.12), glowMat);
    visor.position.set(0, 0.26, -0.22);
    headPivot.add(visor);
  } else if (heroKey === 'ironman' || heroKey === 'spiderman') {
    const eyeL = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.07, 0.06), glowMat);
    eyeL.position.set(-0.11, 0.27, -0.23);
    const eyeR = eyeL.clone();
    eyeR.position.x = 0.11;
    headPivot.add(eyeL, eyeR);
  }
  if (st.horns) {
    const hornGeo = new THREE.ConeGeometry(0.06, 0.38, 6);
    const hL = new THREE.Mesh(hornGeo, accentMat);
    hL.position.set(-0.18, 0.58, -0.05);
    hL.rotation.z = 0.35;
    hL.rotation.x = -0.35;
    const hR = new THREE.Mesh(hornGeo, accentMat);
    hR.position.set(0.18, 0.58, -0.05);
    hR.rotation.z = -0.35;
    hR.rotation.x = -0.35;
    headPivot.add(hL, hR);
  }

  // 망토 / 날개 / 텐 링즈
  let capeMesh = null;
  if (st.cape) {
    capeMesh = new THREE.Mesh(
      new THREE.BoxGeometry(torsoW * 0.92, 1.35, 0.07),
      new THREE.MeshStandardMaterial({ color: st.cape, side: THREE.DoubleSide, roughness: 0.72 })
    );
    capeMesh.position.set(0, 0.12, torsoD / 2 + 0.08);
    capeMesh.rotation.x = 0.16;
    upperPivot.add(capeMesh);
  }
  if (st.wings) {
    const wMat = new THREE.MeshStandardMaterial({ color: '#64748b', metalness: 0.7, roughness: 0.3 });
    const wL = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.65, 0.08), wMat);
    wL.position.set(-0.85, 0.62, 0.28);
    wL.rotation.z = 0.32;
    const wR = wL.clone();
    wR.position.x = 0.85;
    wR.rotation.z = -0.32;
    upperPivot.add(wL, wR);
  }
  const ringOrbit = [];
  if (st.tenRings) {
    for (let i = 0; i < 5; i++) {
      const rm = new THREE.Mesh(
        new THREE.TorusGeometry(0.16, 0.04, 8, 16),
        i % 2 === 0 ? glowMat : new THREE.MeshBasicMaterial({ color: '#38bdf8' })
      );
      upperPivot.add(rm);
      ringOrbit.push(rm);
    }
  }

  // 팔 관절 (좌/우) + 오른손 3종 무기 마운트
  const armW = st.bulky ? 0.3 : 0.22;
  const armGeo = new THREE.BoxGeometry(armW, 0.72, armW);
  const leftArmPivot = new THREE.Group();
  leftArmPivot.position.set(-torsoW / 2 - armW * 0.55, 0.7, 0);
  const leftArm = new THREE.Mesh(armGeo, st.bulky ? skinMat : suitMat);
  leftArm.position.y = -0.28;
  leftArm.castShadow = true;
  leftArmPivot.add(leftArm);

  const rightArmPivot = new THREE.Group();
  rightArmPivot.position.set(torsoW / 2 + armW * 0.55, 0.7, 0);
  const rightArm = new THREE.Mesh(armGeo, st.bulky ? skinMat : suitMat);
  rightArm.position.y = -0.28;
  rightArm.castShadow = true;
  rightArmPivot.add(rightArm);

  const weaponMount = new THREE.Group();
  weaponMount.position.set(0, -0.58, -0.08);
  rightArmPivot.add(weaponMount);

  const weapons = [0, 1, 2].map((slot) => {
    const wm = makeWeaponMesh(heroKey, slot, st.glow);
    wm.visible = slot === 1;
    weaponMount.add(wm);
    return wm;
  });

  upperPivot.add(leftArmPivot, rightArmPivot);

  // 보호막 에너지 돔
  const shieldDome = new THREE.Mesh(
    new THREE.SphereGeometry(1.45, 20, 14),
    new THREE.MeshBasicMaterial({ color: '#4ea8de', transparent: true, opacity: 0.22, wireframe: true })
  );
  shieldDome.position.y = 1.2;
  shieldDome.visible = false;
  root.add(shieldDome);

  // 공격력 증폭 오라 링
  const buffRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.95, 0.08, 8, 24),
    new THREE.MeshBasicMaterial({ color: '#fbbf24', transparent: true, opacity: 0.75 })
  );
  buffRing.rotation.x = Math.PI / 2;
  buffRing.position.y = 0.9;
  buffRing.visible = false;
  root.add(buffRing);

  return {
    root,
    bodyPivot,
    upperPivot,
    headPivot,
    leftLegPivot,
    rightLegPivot,
    leftArmPivot,
    rightArmPivot,
    weaponMount,
    weapons,
    capeMesh,
    ringOrbit,
    shieldDome,
    buffRing,
    mats,
    origEmissive,
    footRing,
    lastSlot: 1
  };
}

export function updateHeroRigAnimation(rig, state, time) {
  rig.root.position.set(state.x, state.y, state.z);
  rig.root.rotation.y = state.yaw;
  rig.root.visible = state.respawnTimer <= 0;
  if (state.respawnTimer > 0) return;

  // 무기 슬롯 가시성 즉시 전환
  const slot = state.weaponSlot ?? 1;
  if (rig.lastSlot !== slot) {
    rig.lastSlot = slot;
    rig.weapons.forEach((w, i) => { w.visible = i === slot; });
  }

  // 기본 초기화
  rig.bodyPivot.position.set(0, 0, 0);
  rig.bodyPivot.rotation.set(0, 0, 0);
  rig.upperPivot.rotation.set(0, 0, 0);
  rig.headPivot.rotation.x = state.pitch * 0.45;
  rig.leftLegPivot.rotation.x = 0;
  rig.rightLegPivot.rotation.x = 0;
  rig.leftArmPivot.rotation.set(0, 0, 0);
  rig.rightArmPivot.rotation.set(0, 0, 0);

  const speed = Math.hypot(state.vx || 0, state.vz || 0);
  const moving = speed > 0.04;

  // 1) C키 방향성 3D 구르기 텀블링 애니메이션
  if (state.rollTimer > 0) {
    const progress = 1 - state.rollTimer / 15;
    rig.bodyPivot.position.y = 0.85 - Math.abs(progress - 0.5) * 0.6;
    rig.bodyPivot.rotation.x = -progress * Math.PI * 2;
    rig.leftLegPivot.rotation.x = -0.8;
    rig.rightLegPivot.rotation.x = -0.8;
    rig.leftArmPivot.rotation.x = -1.1;
    rig.rightArmPivot.rotation.x = -1.1;
  } else {
    // 2) 달리기 / 점프 보행 사이클
    if (!state.grounded) {
      rig.leftLegPivot.rotation.x = 0.45;
      rig.rightLegPivot.rotation.x = -0.4;
      rig.bodyPivot.position.y = 0.05;
    } else if (moving) {
      const phase = time * 13;
      const swing = Math.sin(phase) * 0.72;
      rig.leftLegPivot.rotation.x = swing;
      rig.rightLegPivot.rotation.x = -swing;
      rig.bodyPivot.position.y = Math.abs(Math.cos(phase)) * 0.09;
      rig.leftArmPivot.rotation.x = -swing * 0.5;
    }

    // 3) 무기별 대기 / ADS 조준 / 사격 / 근접 3연타 콤보 / R 리로드 모션
    if (state.reloadTimer > 0) {
      const rp = Math.sin((1 - state.reloadTimer / Math.max(1, state.reloadDuration)) * Math.PI * 2);
      rig.rightArmPivot.rotation.set(0.65, 0.3, -0.35 + rp * 0.25);
      rig.leftArmPivot.rotation.set(1.05 + rp * 0.35, -0.55, 0.2);
      rig.upperPivot.rotation.x = -0.14;
    } else if (slot === 0) {
      // 근접 무기: 몬스터 헌터식 묵직한 3연타 베기/스매시
      if (state.attackAnim > 0) {
        const p = 1 - state.attackAnim / (state.meleeStep === 3 ? 13 : 9);
        if (state.meleeStep === 1) {
          rig.upperPivot.rotation.y = 0.7 - p * 1.45;
          rig.rightArmPivot.rotation.set(1.4, -0.4 + p * 1.4, -0.5);
        } else if (state.meleeStep === 2) {
          rig.upperPivot.rotation.y = -0.75 + p * 1.5;
          rig.rightArmPivot.rotation.set(1.35, 0.6 - p * 1.5, 0.5);
        } else {
          // 3타 오버헤드 강타 스매시!
          rig.upperPivot.rotation.x = p < 0.4 ? 0.35 : -0.42;
          rig.rightArmPivot.rotation.set(p < 0.4 ? 2.85 : 0.45, 0, 0);
          rig.leftArmPivot.rotation.set(p < 0.4 ? 2.4 : 0.6, -0.3, 0);
        }
      } else {
        rig.rightArmPivot.rotation.set(0.55, -0.25, -0.2);
      }
    } else {
      // 권총/메인 무기: 어깨너머 조준(ADS) + 사격 반동
      const recoil = state.attackAnim > 0 ? Math.sin((state.attackAnim / 7) * Math.PI) * 0.32 : 0;
      rig.rightArmPivot.rotation.set(1.45 + state.pitch * 0.75 + recoil, state.ads ? -0.12 : -0.04, 0);
      if (slot === 2 || state.ads) {
        rig.leftArmPivot.rotation.set(1.38 + state.pitch * 0.6 + recoil * 0.5, -0.55, 0.12);
      }
    }
  }

  // 피격 경직 & 백색 플래시
  const flashing = state.hitFlashTimer > 0;
  rig.mats.forEach((m, idx) => {
    if (flashing) {
      m.emissive.setHex(0xffffff);
      m.emissiveIntensity = 1.6;
    } else {
      m.emissive.setHex(rig.origEmissive[idx]);
      m.emissiveIntensity = 0;
    }
  });
  if (flashing && state.rollTimer <= 0) {
    rig.upperPivot.rotation.x -= 0.24;
  }

  // 망토·텐 링즈 애니메이션
  if (rig.capeMesh) {
    rig.capeMesh.rotation.x = 0.18 + (moving ? 0.38 : 0) + Math.sin(time * 7) * 0.09;
  }
  if (rig.ringOrbit.length > 0) {
    rig.ringOrbit.forEach((rm, i) => {
      const a = time * 1.6 + (i / rig.ringOrbit.length) * Math.PI * 2;
      rm.position.set(Math.cos(a) * 0.95, 0.55 + Math.sin(time * 2.5 + i) * 0.2, 0.42 + Math.sin(a) * 0.35);
      rm.rotation.y = a;
    });
  }

  // 보호막 / 공증 오라
  rig.shieldDome.visible = state.shieldTimer > 0;
  if (rig.shieldDome.visible) rig.shieldDome.rotation.y = time * 1.4;
  rig.buffRing.visible = state.atkBuffTimer > 0;
  if (rig.buffRing.visible) {
    rig.buffRing.position.y = 0.4 + ((time * 1.6) % 1.6);
    rig.buffRing.rotation.z = time * 2;
  }
}
