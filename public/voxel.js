// 어벤져스: 둠스데이 - 마이크로 복셀(Micro-Voxel) 2.5D 렌더링 엔진
(function () {
  const shadeCache = new Map();

  function shadeHex(hex, amt) {
    const key = `${hex}_${amt}`;
    if (shadeCache.has(key)) return shadeCache.get(key);
    let c = hex.replace('#', '');
    if (c.length === 3) {
      c = c[0] + c[0] + c[1] + c[1] + c[2] + c[2];
    }
    const num = parseInt(c, 16);
    let r = (num >> 16) + amt;
    let g = ((num >> 8) & 0x00ff) + amt;
    let b = (num & 0x0000ff) + amt;
    r = Math.max(0, Math.min(255, r));
    g = Math.max(0, Math.min(255, g));
    b = Math.max(0, Math.min(255, b));
    const out = `#${((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1)}`;
    shadeCache.set(key, out);
    return out;
  }

  // 단일 3D 마이크로 복셀 큐브 (전면 + 상단 하이라이트면 + 측면 음영면)
  function drawCube(ctx, x, y, w, h, depth, color, facing = 1) {
    const dx = -facing * depth;
    const dy = -depth * 0.75;

    // 상단면 (밝음)
    ctx.fillStyle = shadeHex(color, 38);
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + dx, y + dy);
    ctx.lineTo(x + w + dx, y + dy);
    ctx.lineTo(x + w, y);
    ctx.closePath();
    ctx.fill();

    // 측면 (어두운 입체 두께)
    ctx.fillStyle = shadeHex(color, -42);
    ctx.beginPath();
    if (facing > 0) {
      ctx.moveTo(x, y);
      ctx.lineTo(x + dx, y + dy);
      ctx.lineTo(x + dx, y + h + dy);
      ctx.lineTo(x, y + h);
    } else {
      ctx.moveTo(x + w, y);
      ctx.lineTo(x + w + dx, y + dy);
      ctx.lineTo(x + w + dx, y + h + dy);
      ctx.lineTo(x + w, y + h);
    }
    ctx.closePath();
    ctx.fill();

    // 전면 (원색 + 미세 픽셀 보더)
    ctx.fillStyle = color;
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = 'rgba(0,0,0,0.16)';
    ctx.fillRect(x, y + h - 0.8, w, 0.8);
  }

  // 문자 그리드를 오프스크린 마이크로 복셀 캔버스로 베이크 (고속 60fps용)
  function bakeGrid(rows, legend, cellSize, depth, facing) {
    const hCells = rows.length;
    const wCells = rows[0].length;
    const pad = 8;
    const off = document.createElement('canvas');
    off.width = Math.ceil(wCells * cellSize + pad * 2);
    off.height = Math.ceil(hCells * cellSize + pad * 2);
    const octx = off.getContext('2d');
    octx.imageSmoothingEnabled = false;

    // 뒤에서 앞으로, 아래에서 위로 그려서 3D 큐브 겹침이 자연스럽게 정렬되도록 함
    const xStart = facing > 0 ? 0 : wCells - 1;
    const xEnd = facing > 0 ? wCells : -1;
    const xStep = facing > 0 ? 1 : -1;

    for (let r = hCells - 1; r >= 0; r--) {
      const rowStr = rows[r];
      for (let c = xStart; c !== xEnd; c += xStep) {
        const srcCol = facing > 0 ? c : wCells - 1 - c;
        const ch = rowStr[srcCol];
        if (!ch || ch === '.') continue;
        const color = legend[ch];
        if (!color) continue;
        const px = pad + c * cellSize;
        const py = pad + r * cellSize;
        drawCube(octx, px, py, cellSize, cellSize, depth, color, facing);
      }
    }
    return off;
  }

  // ============================
  // 영웅 8종 정밀 마이크로 복셀 도트 설계 (오른쪽 facing=1 기준)
  // ============================
  const HERO_VOXEL_SPECS = {
    ironman: {
      palette: {
        R: '#dc2626', D: '#991b1b', G: '#fbbf24', Y: '#d97706', C: '#00f5d4', W: '#e0fbfc', K: '#1e293b'
      },
      head: [
        '....RRRRRR....',
        '...RRRRRRRR...',
        '..RRRGGGGGRR..',
        '..RRGGGGGGGR..',
        '..RRGGGGGGGR..',
        '..RRGGCCCCGR..',
        '..RRGGWWWWGR..',
        '..RRRGGGGGGR..',
        '..RRRRYYYYRR..',
        '...RRRGGGGGR..',
        '....RRRRRRR...'
      ],
      torso: [
        '.RRRGGGGGGGRRR.',
        'RRRRRGGGGGRRRRR',
        'RRRDDGGCCGDDDRR',
        'RRRDDGCCCGDDDRR',
        '.RRDDGGCCGDDDR.',
        '.RRRRGGGGGRRRR.',
        '..RRRRDDDDDRR..',
        '..GGGGRRRRGGGG.',
        '..DDDDGGGGDDDD.'
      ],
      limbMain: '#dc2626',
      limbSub: '#fbbf24',
      boot: '#b91c1c',
      glow: '#00f5d4'
    },
    captain: {
      palette: {
        B: '#1d4ed8', N: '#1e3a8a', W: '#f8fafc', R: '#ef4444', S: '#f3c6a5', K: '#0f172a', G: '#94a3b8'
      },
      head: [
        '....BBBBBB....',
        '...BBBBWBBB...',
        '..BBBBWWWBBB..',
        '..BBBBW.WBBB..',
        '..BBBBRRRRRB..',
        '..BBKKRRRRRB..',
        '..BBKSSSSSSB..',
        '...BKSSSSSS...',
        '...KKSSSSSK...',
        '....KSSSSK....',
        '.....KKKK.....'
      ],
      torso: [
        '.GGGBBBBBBBGGG.',
        'GGGBBBWWWBBBGGG',
        'BBBBBBWWWBBBBBB',
        'NNNNBBBBBBBNNNN',
        '.NNNWWWWWWWNNN.',
        '.NNNRWRWRWRNNN.',
        '..NNRWRWRWRNN..',
        '..KKKKKKKKKKKK.',
        '..NNNNBBBBNNNN.'
      ],
      limbMain: '#1d4ed8',
      limbSub: '#f8fafc',
      boot: '#b91c1c',
      glow: '#60a5fa'
    },
    thor: {
      palette: {
        S: '#cbd5e1', G: '#64748b', W: '#f8fafc', F: '#f3c6a5', H: '#d97706', B: '#92400e', C: '#90e0ef', A: '#1e293b', R: '#b91c1c'
      },
      head: [
        '.WW........WW.',
        'WWWS..SSSS..SW',
        '.WWSSSSSSSSSW.',
        '..SSSSSSSSSS..',
        '..GGGSSSSSSG..',
        '..HHFFCCCGSF..',
        '..HHFFFFFFSF..',
        '..HHHBBBBBBH..',
        '...HHBBBBBBH..',
        '....BBBBBBB...',
        '.....BBBBB....'
      ],
      torso: [
        '.SSSAAAAAAASSS.',
        'SSSAAAAAAAAASSS',
        'AAACCAAAACCAAAA',
        'AAACCAAAACCAAAA',
        '.AAAAAAAAAAAAA.',
        '.AAAGGAAAGGGAA.',
        '..AAAAAAAAAAA..',
        '..GGGGHHHHGGGG.',
        '..AAAAAAAAAAAA.'
      ],
      limbMain: '#334155',
      limbSub: '#94a3b8',
      boot: '#1e293b',
      glow: '#90e0ef'
    },
    spiderman: {
      palette: {
        R: '#e11d48', D: '#9f1239', B: '#1d4ed8', N: '#1e3a8a', W: '#ffffff', K: '#0f172a'
      },
      head: [
        '....RRRRRR....',
        '...RDRRRRDR...',
        '..RRDRRRRDRR..',
        '..RRRRKKKRRR..',
        '..RRRKKKKKWR..',
        '..RRRKKWWWWK..',
        '..RDRRKKKKKR..',
        '..RRDRRRRRDR..',
        '...RRRRRRRR...',
        '....RDRRDR....',
        '.....RRRR.....'
      ],
      torso: [
        '.RRRRRRRRRRRRR.',
        'RRRRRRKKRRRRRRR',
        'BBRRRKKKKRRRRBB',
        'BBBRRKKKKRRRBBB',
        '.BBBRRKKRRRRBB.',
        '.BBBBRRRRRRBBB.',
        '..BBBBRRRRBBBB.',
        '..RRRRRRRRRRRR.',
        '..BBBBNNNNBBBB.'
      ],
      limbMain: '#1d4ed8',
      limbSub: '#e11d48',
      boot: '#e11d48',
      glow: '#ffffff'
    },
    cyclops: {
      palette: {
        B: '#1d4ed8', N: '#1e3a8a', Y: '#facc15', R: '#ff1e1e', S: '#cbd5e1', F: '#f3c6a5', H: '#78350f'
      },
      head: [
        '...HHHHHHHH...',
        '..HHHHHHHHHH..',
        '..HHHBBBBBBH..',
        '..BBBBBBBBBB..',
        '..BBSSSSSSSSS.',
        '..BBSRRRRRRRS.',
        '..BBSSSSSSSSS.',
        '...BBFFFFFFF..',
        '...BBFFFFFFF..',
        '....BFFFFFB...',
        '.....FFFFF....'
      ],
      torso: [
        '.BBBYYBBBBYYBB.',
        'BBBBYYYBBYYYBBB',
        'BBBBBBYYYYBBBBB',
        'NNNNBBRRRRBBNNN',
        '.NNNBBYYYYBBNN.',
        '.NNBBYYBBYYBBN.',
        '..NBBYBBBBYBBN.',
        '..YYYYRRRRYYYY.',
        '..BBBBNNNNBBBB.'
      ],
      limbMain: '#1d4ed8',
      limbSub: '#facc15',
      boot: '#eab308',
      glow: '#ff2a2a'
    },
    loki: {
      palette: {
        G: '#15803d', D: '#14532d', Y: '#eab308', L: '#fde047', F: '#f3c6a5', K: '#111827', E: '#4ade80'
      },
      head: [
        '.LL........LL.',
        'YY..........YY',
        'YY..........YY',
        '.YY..YYYY..YY.',
        '..YYYYYYYYYY..',
        '..KKYYYYYYYY..',
        '..KKKFFEEEFF..',
        '..KKKFFFFFFF..',
        '..KKKKFFFFFF..',
        '...KKKFFFFF...',
        '....KKFFFF....'
      ],
      torso: [
        '.YYYGGGGGGGYYY.',
        'GGYYGGGGGGGYYGG',
        'GGGGYYGGGYYGGGG',
        'DDDDGYYYYYGDDDD',
        '.DDDGGYYYGGDDD.',
        '.DDDGGGGGGGDDD.',
        '..DDGGGGGGGDD..',
        '..YYYYGGGGYYYY.',
        '..DDDDGGGGDDDD.'
      ],
      limbMain: '#15803d',
      limbSub: '#eab308',
      boot: '#14532d',
      glow: '#4ade80'
    },
    mystique: {
      palette: {
        B: '#2563eb', D: '#1d4ed8', W: '#f8fafc', G: '#cbd5e1', R: '#b91c1c', Y: '#facc15', K: '#451a03'
      },
      head: [
        '...RRRRRRRR...',
        '..RRRRRRRRRR..',
        '..RRRRRRRRRR..',
        '..RRRRBBWWBR..',
        '..RRRBBBBBBB..',
        '..RRRBBYYYBB..',
        '..RRRBBBBBBB..',
        '...RRBBBBBBB..',
        '...RBBBBBBBB..',
        '....BBBBBBB...',
        '.....BBBBB....'
      ],
      torso: [
        '.DDDWWWWWWWDDD.',
        'DDDDWWWWWWWDDDD',
        'WWWWWWDDDWWWWWW',
        'WWWWWWDDDWWWWWW',
        '.GGWWWWWWWWWGG.',
        '.GGWWWWWWWWWGG.',
        '..GWWWWWWWWWG..',
        '..KKKKYYYYKKKK.',
        '..WWWWGGGGWWWW.'
      ],
      limbMain: '#2563eb',
      limbSub: '#f8fafc',
      boot: '#1e293b',
      glow: '#60a5fa'
    },
    invisible: {
      palette: {
        B: '#0284c7', D: '#0369a1', W: '#f8fafc', Y: '#fde047', H: '#eab308', F: '#f3c6a5', C: '#7dd3fc'
      },
      head: [
        '...YYYYYYYY...',
        '..YYYYYYYYYY..',
        '..YYYHHHHYYY..',
        '..YYYYFFFFFF..',
        '..YYYYFFCCFF..',
        '..HHHFFFFFFF..',
        '..YYYFFFFFFF..',
        '..YYYYFFFFFF..',
        '..YYYY.FFFF...',
        '..YYY.........',
        '..YY..........'
      ],
      torso: [
        '.WWWWWWWWWWWWW.',
        'WWWWWWWWWWWWWWW',
        'BBBBBBWWWBBBBBB',
        'BBBBBWWBWWBBBBB',
        '.BBBBWWBBBWWBB.',
        '.BBBBBWWWWWWBB.',
        '..BBBBBBBBBBB..',
        '..WWWWCCCCWWWW.',
        '..DDDDDDDDDDDD.'
      ],
      limbMain: '#0284c7',
      limbSub: '#f8fafc',
      boot: '#075985',
      glow: '#7dd3fc'
    },
    shangchi: {
      palette: {
        R: '#b91c1c', D: '#7f1d1d', K: '#111827', G: '#f59e0b', Y: '#fde047', F: '#f3c6a5', C: '#38bdf8'
      },
      head: [
        '...KKKKKKKK...',
        '..KKKKKKKKKK..',
        '..KKKKKKKKKKK.',
        '..KKKKFFFFFF..',
        '..KKKFFKFFKFF.',
        '..KKKFFFFFFFF.',
        '...KKFFFFFFFF.',
        '...KFFFFFFFF..',
        '....FFFFFFFF..',
        '.....FFFFFF...',
        '......FFFF....'
      ],
      torso: [
        '.KKKRRRRRRRKKK.',
        'KKRRRGGGGGRRRKK',
        'KRRRRRGYGRRRRRK',
        'KRRDDRRRRRDDRRK',
        '.KRRDRGGGGDRRK.',
        '.KKRRRRRRRRRKK.',
        '..KKRRRRRRRKK..',
        '..GGGGCCCGGGGG.',
        '..KKKKKKKKKKKK.'
      ],
      limbMain: '#1f2937',
      limbSub: '#f59e0b',
      boot: '#111827',
      glow: '#f59e0b'
    },
    hulk: {
      palette: {
        G: '#22c55e', L: '#4ade80', D: '#15803d', K: '#111827', P: '#7e22ce', V: '#581c87', W: '#f8fafc'
      },
      head: [
        '..KKKKKKKKKK..',
        '.KKKKKKKKKKKK.',
        '.KKKGGGGGGGGK.',
        '.KKKDDDDDDDDD.',
        '.KKGGGKWGGKWG.',
        '.KKGGGGGGGGGG.',
        '..GGGGGGGGGGG.',
        '..GGGKKKKKGGG.',
        '..GGGWWWWGGGG.',
        '...GGGGGGGGG..',
        '....GGGGGGG...'
      ],
      torso: [
        'LLGGGGGGGGGGGLL',
        'LGGGDDDDDDDGGGL',
        'GGGGGGDDDGGGGGG',
        'GGGGDDDDDDDGGGG',
        '.GGGDDGGGDDGGG.',
        '.GGGGDDDDDGGGG.',
        '..GGGGGGGGGGG..',
        '..PPPPPPPPPPPP.',
        '..VVVVPPPPVVVV.'
      ],
      limbMain: '#22c55e',
      limbSub: '#7e22ce',
      boot: '#16a34a',
      glow: '#4ade80'
    }
  };

  const modelCache = new Map();

  function getHeroModels(heroKey, facing) {
    const dir = facing >= 0 ? 1 : -1;
    const key = `${heroKey}_${dir}`;
    if (modelCache.has(key)) return modelCache.get(key);

    const spec = HERO_VOXEL_SPECS[heroKey] || HERO_VOXEL_SPECS.ironman;
    const whitePalette = {};
    for (const k of Object.keys(spec.palette)) {
      whitePalette[k] = '#ffffff';
    }
    const headCanvas = bakeGrid(spec.head, spec.palette, 2.5, 2.6, dir);
    const torsoCanvas = bakeGrid(spec.torso, spec.palette, 2.5, 2.8, dir);
    const headFlash = bakeGrid(spec.head, whitePalette, 2.5, 2.6, dir);
    const torsoFlash = bakeGrid(spec.torso, whitePalette, 2.5, 2.8, dir);
    const models = { headCanvas, torsoCanvas, headFlash, torsoFlash, spec };
    modelCache.set(key, models);
    return models;
  }

  // 다관절 팔·다리용 계단식 마이크로 복셀 블록 체인
  function drawVoxelLimb(ctx, x1, y1, x2, y2, cubeSize, color, facing) {
    const dist = Math.hypot(x2 - x1, y2 - y1);
    const steps = Math.max(2, Math.ceil(dist / (cubeSize * 0.72)));
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const cx = Math.round((x1 + (x2 - x1) * t) / 2) * 2;
      const cy = Math.round((y1 + (y2 - y1) * t) / 2) * 2;
      drawCube(ctx, cx - cubeSize / 2, cy - cubeSize / 2, cubeSize, cubeSize, 2.4, color, facing);
    }
  }

  // 마이크로 복셀 망토 / 비브라늄 날개
  function drawVoxelBackgear(ctx, hero, sx, sy, bob, f, animFrame, inAir, isMoving, walkPhase) {
    if (hero === 'thor' || hero === 'loki') {
      const capeColor = hero === 'thor' ? '#b91c1c' : '#166534';
      for (let i = 0; i < 7; i++) {
        const wave = Math.sin(animFrame * 0.22 + i * 0.5) * (i * 1.1);
        const cx = sx - f * (8 + i * 2.8 + wave * 0.4);
        const cy = sy - 50 - bob + i * 5.6;
        drawCube(ctx, cx - 4, cy, 8 + i * 0.8, 6, 2.5, capeColor, f);
      }
    } else if (hero === 'captain') {
      const lift = inAir ? -12 : isMoving ? Math.sin(walkPhase) * 3 : 0;
      for (let i = 0; i < 6; i++) {
        const wx = sx - f * (10 + i * 4.5);
        const wy = sy - 48 - bob - i * 2.5 + lift * (i * 0.2);
        drawCube(ctx, wx - 3, wy, 7, 10 - i, 2.2, i % 2 === 0 ? '#64748b' : '#cbd5e1', f);
      }
    } else if (hero === 'shangchi') {
      // 샹치 등 뒤로 부유하며 회전하는 황금/청룡 텐 링즈 5개 궤도 고리
      for (let i = 0; i < 5; i++) {
        const ang = (i / 5) * Math.PI * 1.35 - 2.3 + Math.sin(animFrame * 0.08 + i) * 0.16;
        const rx = sx - f * 4 + Math.cos(ang) * 28;
        const ry = sy - 46 - bob + Math.sin(ang) * 22;
        drawCube(ctx, rx - 3.5, ry - 3.5, 7, 7, 2.5, i % 2 === 0 ? '#f59e0b' : '#38bdf8', f);
      }
    }
  }

  // 마이크로 복셀 캐릭터 통합 렌더러
  function drawMicroVoxelHero(ctx, p, isMe, cameraX, zMin, zMax, animFrame, prevPlayerPos) {
    const sx = p.x - cameraX;
    const groundZ = p.z;
    const sy = p.z + p.airY;

    const prev = prevPlayerPos.get(p.id) ?? { x: p.x, z: p.z };
    const isMoving = p.moving !== undefined ? Boolean(p.moving) : Math.hypot(p.x - prev.x, p.z - prev.z) > 0.4;
    prevPlayerPos.set(p.id, { x: p.x, z: p.z });

    const inAir = p.airY < -2;
    const isSliding = p.slideTimer > 0;
    const slideDrop = isSliding ? 22 : 0;
    const walkPhase = animFrame * 0.36;
    const legStride = isMoving && !inAir && !isSliding ? Math.sin(walkPhase) * 11 : 0;
    const kneeLiftA = isMoving && !inAir && !isSliding ? Math.max(0, Math.cos(walkPhase)) * 6 : inAir && !isSliding ? 8 : 0;
    const kneeLiftB = isMoving && !inAir && !isSliding ? Math.max(0, -Math.cos(walkPhase)) * 6 : inAir && !isSliding ? 4 : 0;
    const bob = isSliding ? 0 : isMoving && !inAir ? Math.abs(Math.cos(walkPhase)) * 3.5 : Math.sin(animFrame * 0.1) * 1.5;
    const isAttacking = !isSliding && (p.attackAnim > 0 || p.skillAnim > 0);
    const isHitFlash = p.hitFlashTimer > 0;
    const f = p.facing >= 0 ? 1 : -1;

    ctx.save();
    ctx.imageSmoothingEnabled = false;

    if (p.invulnTimer > 0 && Math.floor(p.invulnTimer / 3) % 2 === 0) {
      ctx.globalAlpha = p.hero === 'invisible' && p.invulnTimer > 45 ? 0.28 : 0.58;
    }

    // 복셀 계단형 그림자 (슬라이딩 시 바닥에 길게 깔리는 저자세 그림자) + 팀 구분 복셀 링
    const shadowScale = Math.max(0.45, 1 + p.airY / 180);
    const sw = Math.round((isSliding ? 62 : 44) * shadowScale);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.5)';
    ctx.fillRect(sx - sw / 2, groundZ, sw, 8);
    ctx.fillRect(sx - sw * 0.35, groundZ - 3, sw * 0.7, 14);

    const teamCol = p.team === 'blue' ? '#4cc9f0' : '#ff4d6d';
    ctx.fillStyle = teamCol;
    ctx.fillRect(sx - sw / 2 - 3, groundZ + 2, 4, 4);
    ctx.fillRect(sx + sw / 2 - 1, groundZ + 2, 4, 4);
    ctx.fillRect(sx - 6, groundZ + 9, 12, 3);

    if (p.respawnTimer > 0) {
      ctx.fillStyle = 'rgba(255, 77, 109, 0.92)';
      ctx.font = 'bold 12px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(`부활 대기 ${Math.ceil(p.respawnTimer / 30)}초`, sx, groundZ - 24);
      ctx.restore();
      return;
    }

    const depthScale = 0.88 + ((groundZ - zMin) / Math.max(1, zMax - zMin)) * 0.22;
    const bulkX = p.hero === 'hulk' ? 1.15 : 1;
    const bulkY = p.hero === 'hulk' ? 1.09 : 1;
    ctx.save();
    ctx.translate(sx, sy);
    ctx.scale(depthScale * bulkX, depthScale * bulkY);
    ctx.translate(-sx, -sy);

    const { headCanvas, torsoCanvas, headFlash, torsoFlash, spec } = getHeroModels(p.hero, f);
    const activeHead = isHitFlash ? headFlash : headCanvas;
    const activeTorso = isHitFlash ? torsoFlash : torsoCanvas;
    const limbMainCol = isHitFlash ? '#ffffff' : spec.limbMain;
    const limbSubCol = isHitFlash ? '#ffffff' : spec.limbSub;
    const bootCol = isHitFlash ? '#ffffff' : spec.boot;

    if (isSliding) {
      // =========================================================
      // 순수 비공격 저자세 지면 슬라이딩(Low Ground Slide) 전용 복셀 포즈
      // =========================================================
      // 1) 지면 마찰 먼지 큐브 & 속도 잔상선
      for (let d = 0; d < 4; d++) {
        const dustLift = ((Math.floor(animFrame * 1.5) + d * 3) % 10);
        const dx = sx - f * (12 + d * 9);
        const dy = sy - 4 - dustLift * 0.8;
        drawCube(ctx, dx - 3, dy - 3, 6 - d * 0.8, 6 - d * 0.8, 2, d % 2 === 0 ? '#cbd5e1' : spec.glow, f);
      }
      ctx.fillStyle = 'rgba(226, 232, 240, 0.55)';
      ctx.fillRect(f > 0 ? sx - 38 : sx + 8, sy - 6, 30, 2.5);
      ctx.fillRect(f > 0 ? sx - 30 : sx + 4, sy - 14, 24, 2);

      // 2) 바닥 뒤로 접어 넣은 뒷다리 (Tucked Back Leg)
      const sHipBX = sx - f * 8;
      const sHipY = sy - 10;
      const sKneeBX = sx - f * 17;
      const sKneeBY = sy - 7;
      const sFootBX = sx - f * 25;
      const sFootBY = sy - 4;
      drawVoxelLimb(ctx, sHipBX, sHipY, sKneeBX, sKneeBY, 6.5, isHitFlash ? '#e2e8f0' : shadeHex(spec.limbMain, -28), f);
      drawVoxelLimb(ctx, sKneeBX, sKneeBY, sFootBX, sFootBY, 6.5, isHitFlash ? '#e2e8f0' : shadeHex(spec.boot, -20), f);

      // 3) 지면 앞으로 쭉 뻗어 미끄러지는 앞다리 (Extended Sliding Lead Leg)
      const sHipFX = sx - f * 2;
      const sKneeFX = sx + f * 15;
      const sKneeFY = sy - 7;
      const sFootFX = sx + f * 31;
      const sFootFY = sy - 4;
      drawVoxelLimb(ctx, sHipFX, sHipY, sKneeFX, sKneeFY, 7, limbMainCol, f);
      drawVoxelLimb(ctx, sKneeFX, sKneeFY, sFootFX, sFootFY, 7, bootCol, f);
      drawCube(ctx, sKneeFX - 3, sKneeFY - 3, 6, 6, 2.5, limbSubCol, f);
      // 위로 세워진 앞발 부츠 끝
      drawCube(ctx, sFootFX + f * 2 - 3.5, sFootFY - 6, 7, 8, 2.5, bootCol, f);

      // 4) 바닥 가까이 낮춰 뒤로 젖힌 상체·망토·머리·균형 잡는 양팔 (비공격 자세)
      ctx.save();
      const pivotX = sx - f * 7;
      const pivotY = sy - 12;
      ctx.translate(pivotX, pivotY);
      ctx.rotate(-f * 0.46);
      ctx.translate(-pivotX, -pivotY);

      drawVoxelBackgear(ctx, p.hero, sx - f * 5, sy + slideDrop, 0, f, animFrame, false, true, walkPhase);

      // 뒤쪽 바닥을 짚듯이 뻗은 뒷팔
      const sShBX = sx - f * 12;
      const sShBY = sy - 48 + slideDrop;
      drawVoxelLimb(ctx, sShBX, sShBY, sShBX - f * 13, sShBY + 15, 5.5, isHitFlash ? '#e2e8f0' : shadeHex(spec.limbMain, -25), f);

      // 낮아진 상체 & 머리
      ctx.drawImage(activeTorso, sx - f * 4 - activeTorso.width / 2, sy - 56 + slideDrop);
      ctx.drawImage(activeHead, sx - f * 2 - activeHead.width / 2, sy - 83 + slideDrop);

      // 몸통 옆으로 바짝 당겨 방어·균형을 잡는 앞팔 (공격 무기 휘두르지 않음)
      const sShFX = sx + f * 4;
      const sShFY = sy - 46 + slideDrop;
      const sElbFX = sShFX - f * 3;
      const sElbFY = sShFY + 10;
      const sHandFX = sElbFX + f * 8;
      const sHandFY = sElbFY + 3;
      drawVoxelLimb(ctx, sShFX, sShFY, sElbFX, sElbFY, 6.5, limbMainCol, f);
      drawVoxelLimb(ctx, sElbFX, sElbFY, sHandFX, sHandFY, 6, limbSubCol, f);
      if (p.hero === 'captain') {
        // 캡틴은 슬라이딩 중 방패를 몸 옆에 밀착해 자세를 낮춤
        drawCube(ctx, sHandFX - 7, sHandFY - 7, 14, 15, 3, '#dc2626', f);
        drawCube(ctx, sHandFX - 4, sHandFY - 4, 8, 9, 2, '#1d4ed8', f);
      }
      ctx.restore();
    } else {
      if (isHitFlash) {
        // 모바일 GPU 드랍을 유발하는 ctx.filter 대신 고속 오프스크린 화이트 실루엣 + 경직 모션 사용
        ctx.save();
        ctx.translate(sx, sy - 20);
        ctx.rotate(-f * 0.24);
        ctx.translate(-sx, -(sy - 20));
      }

      // 1) 아이언맨 복셀 제트 추진 불꽃
      if (p.hero === 'ironman' && (inAir || isMoving)) {
        const jetY = sy + (Math.floor(animFrame) % 2) * 3;
        drawCube(ctx, sx - 6, jetY - 2, 5, 6, 2, '#00f5d4', f);
        drawCube(ctx, sx - 4, jetY + 4, 4, 5, 2, '#fbbf24', f);
      }

      // 2) 망토 / 날개 복셀
      drawVoxelBackgear(ctx, p.hero, sx, sy, bob, f, animFrame, inAir, isMoving, walkPhase);

      // 3) 뒷다리 & 뒷팔 복셀 체인
      const hipX = sx - f * 3;
      const hipY = sy - 26 - bob;
      const kneeBX = hipX - legStride * 0.5 + f * 3;
      const kneeBY = sy - 13 - kneeLiftB;
      const footBX = hipX - legStride;
      const footBY = sy - 4 - kneeLiftB * 0.5;
      drawVoxelLimb(ctx, hipX, hipY, kneeBX, kneeBY, 6.5, isHitFlash ? '#e2e8f0' : shadeHex(spec.limbMain, -28), f);
      drawVoxelLimb(ctx, kneeBX, kneeBY, footBX, footBY, 6.5, isHitFlash ? '#e2e8f0' : shadeHex(spec.boot, -20), f);

      const shBackX = sx - f * 9;
      const shBackY = sy - 48 - bob;
      const handBackX = shBackX - f * (isAttacking ? 12 : 6) + legStride * 0.4;
      const handBackY = shBackY + 14;
      drawVoxelLimb(ctx, shBackX, shBackY, handBackX, handBackY, 5.5, isHitFlash ? '#e2e8f0' : shadeHex(spec.limbMain, -25), f);

      // 4) 앞다리 복셀 체인 + 무릎 복셀 패드
      const hipFrontX = sx + f * 4;
      const kneeFX = hipFrontX + legStride * 0.55 + f * 4;
      const kneeFY = sy - 13 - kneeLiftA;
      const footFX = hipFrontX + legStride;
      const footFY = sy - 4 - kneeLiftA * 0.5;
      drawVoxelLimb(ctx, hipFrontX, hipY, kneeFX, kneeFY, 7, limbMainCol, f);
      drawVoxelLimb(ctx, kneeFX, kneeFY, footFX, footFY, 7, bootCol, f);
      drawCube(ctx, kneeFX - 3, kneeFY - 3, 6, 6, 2.5, limbSubCol, f);

      // 5) 베이크된 정밀 마이크로 복셀 상체 아머
      ctx.drawImage(
        activeTorso,
        sx - activeTorso.width / 2,
        sy - 56 - bob
      );

      // 필살기 오라 (복셀 큐브 링)
      if (p.skillAnim > 0) {
        for (let a = 0; a < 8; a++) {
          const ang = (a / 8) * Math.PI * 2 + animFrame * 0.2;
          const rx = sx + Math.cos(ang) * 34;
          const ry = sy - 40 - bob + Math.sin(ang) * 20;
          drawCube(ctx, rx - 3, ry - 3, 5, 5, 2, spec.glow, f);
        }
      }

      // 6) 베이크된 정밀 마이크로 복셀 머리 · 투구
      ctx.drawImage(
        activeHead,
        sx + f * 1 - activeHead.width / 2,
        sy - 84 - bob
      );

      // 7) 앞팔 복셀 체인 + 근접 3타 어퍼컷 모션 + 복셀 무기
      const isUppercut = isAttacking && p.meleeStep === 3;
      const shFrontX = sx + f * 10;
      const shFrontY = sy - 48 - bob;
      const elbowFX = shFrontX + f * (isUppercut ? 8 : isAttacking ? 12 : 4);
      const elbowFY = shFrontY + (isUppercut ? -12 : isAttacking ? -2 : 9);
      const handFX = elbowFX + f * (isUppercut ? 6 : isAttacking ? 18 : 4) - legStride * 0.35;
      const handFY = elbowFY + (isUppercut ? -18 : isAttacking ? -3 : 7);

      drawVoxelLimb(ctx, shFrontX, shFrontY, elbowFX, elbowFY, 6.5, limbMainCol, f);
      drawVoxelLimb(ctx, elbowFX, elbowFY, handFX, handFY, 6, limbSubCol, f);

      if (p.hero === 'thor') {
        // 복셀 스톰브레이커
        drawVoxelLimb(ctx, handFX, handFY + 2, handFX + f * 8, handFY - 18, 4, '#78350f', f);
        drawCube(ctx, handFX + f * 8 - 7, handFY - 25, 14, 9, 3, '#cbd5e1', f);
        if (animFrame % 8 < 4) {
          drawCube(ctx, handFX + f * 8 - 2, handFY - 30, 4, 4, 2, '#90e0ef', f);
        }
      } else if (p.hero === 'captain') {
        // 복셀 비브라늄 방패
        drawCube(ctx, handFX + f * 2 - 8, handFY - 9, 16, 18, 3, '#dc2626', f);
        drawCube(ctx, handFX + f * 3 - 5, handFY - 6, 10, 12, 2, '#f8fafc', f);
        drawCube(ctx, handFX + f * 4 - 3, handFY - 3, 6, 6, 2, '#1d4ed8', f);
      } else if (p.hero === 'loki') {
        drawCube(ctx, handFX + f * 4 - 3, handFY - 3, 6, 6, 2, '#4ade80', f);
      } else if (p.hero === 'shangchi') {
        // 전완부에 감긴 황금/청색 텐 링즈 팔찌
        drawCube(ctx, elbowFX - 3, elbowFY - 3, 6, 6, 2.2, '#38bdf8', f);
        drawCube(ctx, handFX + f * 3 - 4, handFY - 4, 8, 8, 2.5, '#f59e0b', f);
      } else if (p.hero === 'hulk') {
        // 헐크의 거대한 감마 핵주먹
        drawCube(ctx, handFX + f * 3 - 6, handFY - 6, 12, 12, 4, isHitFlash ? '#ffffff' : '#16a34a', f);
      } else if (isAttacking) {
        drawCube(ctx, handFX + f * 6 - 4, handFY - 4, 8, 8, 2.5, spec.glow, f);
      }

      if (isHitFlash) {
        ctx.restore();
      }
    }

    // 쉴드 복셀 배리어 코너 큐브
    if (p.shieldTimer > 0) {
      for (let a = 0; a < 10; a++) {
        const ang = (a / 10) * Math.PI * 2 + animFrame * 0.1;
        const bx = sx + Math.cos(ang) * 34;
        const by = sy - 42 + slideDrop * 0.6 - bob + Math.sin(ang) * 34;
        drawCube(ctx, bx - 2.5, by - 2.5, 5, 5, 2, '#4ea8de', f);
      }
    }

    // 공격력 증폭(공격대/지원 버프) 타오르는 복셀 오라
    if (p.atkBuffTimer > 0) {
      for (let a = 0; a < 5; a++) {
        const lift = ((animFrame * 2 + a * 14) % 44);
        const ax = sx + Math.sin(animFrame * 0.18 + a * 1.4) * 18;
        const ay = sy - 12 - lift;
        drawCube(ctx, ax - 2.5, ay - 2.5, 5, 5, 2, a % 2 === 0 ? '#ef4444' : '#fbbf24', f);
      }
    }

    ctx.restore(); // depthScale 복구

    // 닉네임 & 복셀 스타일 체력바 (슬라이딩 시 낮아진 자세에 맞춰 자연스럽게 하강)
    ctx.fillStyle = isMe ? '#ffd166' : teamCol;
    ctx.font = 'bold 12px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(p.nickname, sx, sy - 96 + slideDrop - bob);

    ctx.fillStyle = '#0f172a';
    ctx.fillRect(sx - 22, sy - 90 + slideDrop - bob, 44, 6);
    const hpBlocks = Math.ceil((Math.max(0, p.hp) / p.maxHp) * 8);
    for (let b = 0; b < hpBlocks; b++) {
      ctx.fillStyle = b < 2 && hpBlocks <= 2 ? '#fbbf24' : teamCol;
      ctx.fillRect(sx - 21 + b * 5.3, sy - 89 + slideDrop - bob, 4.3, 4);
    }

    ctx.restore();
  }

  // ============================
  // 마이크로 복셀 2.5D 시네마틱 배경 (모바일 60/120fps 고속 오프스크린 타일 캐싱)
  // ============================
  let bgCache = null;
  let cachedFloorGrad = null;
  let cachedFloorKey = '';

  function ensureBgTiles(zMin) {
    if (bgCache && bgCache.zMin === zMin) return bgCache;

    // 1) 원경 빌딩 3채 주기 타일 (3 * 190 = 570px)
    const farPeriod = 570;
    const farCanvas = document.createElement('canvas');
    farCanvas.width = farPeriod + 24;
    farCanvas.height = zMin + 10;
    const fctx = farCanvas.getContext('2d');
    for (let i = 0; i < 3; i++) {
      const bx = 16 + i * 190;
      const bh = 84 + ((i * 52) % 108);
      drawCube(fctx, bx, zMin - bh, 96, bh, 14, '#131d21', 1);
      if (i === 0) {
        drawCube(fctx, bx + 18, zMin - bh - 18, 60, 18, 10, '#182628', 1);
        drawCube(fctx, bx + 32, zMin - bh - 34, 32, 16, 8, '#1e3030', 1);
        drawCube(fctx, bx + 42, zMin - bh - 48, 12, 14, 6, '#38b000', 1);
      }
      fctx.fillStyle = 'rgba(112, 224, 0, 0.35)';
      for (let wy = zMin - bh + 16; wy < zMin - 20; wy += 22) {
        fctx.fillRect(bx + 18, wy, 8, 10);
        fctx.fillRect(bx + 44, wy, 8, 10);
        fctx.fillRect(bx + 70, wy, 8, 10);
      }
    }

    // 2) 중경 성벽 기둥 2개 주기 타일 (2 * 260 = 520px)
    const midPeriod = 520;
    const midCanvas = document.createElement('canvas');
    midCanvas.width = midPeriod + 24;
    midCanvas.height = 140;
    const mctx = midCanvas.getContext('2d');
    for (let i = 0; i < 2; i++) {
      const px = 16 + i * 260;
      drawCube(mctx, px, 28, 44, 108, 10, '#1c262e', 1);
      drawCube(mctx, px - 4, 20, 52, 10, 10, '#273540', 1);
      mctx.fillStyle = 'rgba(112, 224, 0, 0.25)';
      mctx.fillRect(px + 12, 46, 20, 42);
    }

    // 3) 상단 연석 8개 주기 타일 (8 * 48 = 384px)
    const curbPeriod = 384;
    const curbCanvas = document.createElement('canvas');
    curbCanvas.width = curbPeriod + 12;
    curbCanvas.height = 24;
    const cctx = curbCanvas.getContext('2d');
    for (let cx = 8; cx < curbPeriod + 8; cx += 48) {
      drawCube(cctx, cx, 8, 46, 10, 5, '#2d4a3e', 1);
    }

    bgCache = { zMin, farCanvas, farPeriod, midCanvas, midPeriod, curbCanvas, curbPeriod };
    return bgCache;
  }

  function drawVoxelBackground(ctx, canvas, camX, zMin, animFrame) {
    const tiles = ensureBgTiles(zMin);
    const lightningFlash = Math.floor(animFrame) % 230 < 4 ? 0.16 : 0;

    // 계단식 밴딩 하늘
    const skyBands = ['#060f0a', '#0b1b13', '#12281c', '#1a222b', '#221b29', '#291d24'];
    const bandH = Math.ceil(zMin / skyBands.length);
    for (let idx = 0; idx < skyBands.length; idx++) {
      ctx.fillStyle = skyBands[idx];
      ctx.fillRect(0, idx * bandH, canvas.width, bandH + 1);
    }

    if (lightningFlash > 0) {
      ctx.fillStyle = `rgba(112, 224, 0, ${lightningFlash})`;
      ctx.fillRect(0, 0, canvas.width, zMin);
    }

    // 멀티버스 복셀 포털 (회전하는 3D 큐브 링)
    const portalX = canvas.width * 0.68 - camX * 0.08;
    const portalY = 92;
    for (let i = 0; i < 14; i++) {
      const ang = (i / 14) * Math.PI * 2 + animFrame * 0.03;
      const rx = portalX + Math.cos(ang) * 84;
      const ry = portalY + Math.sin(ang) * 30;
      drawCube(ctx, rx - 4, ry - 4, 8, 8, 3, i % 2 === 0 ? '#70e000' : '#38b000', 1);
    }
    for (let i = 0; i < 8; i++) {
      const ang = -(i / 8) * Math.PI * 2 - animFrame * 0.05;
      const rx = portalX + Math.cos(ang) * 46;
      const ry = portalY + Math.sin(ang) * 17;
      drawCube(ctx, rx - 3, ry - 3, 6, 6, 2.5, '#4cc9f0', 1);
    }

    // 1) 캐싱된 원경 빌딩 고속 블리팅
    const farOffset = ((camX * 0.18) % tiles.farPeriod + tiles.farPeriod) % tiles.farPeriod;
    for (let x = -farOffset - 16; x < canvas.width + 24; x += tiles.farPeriod) {
      ctx.drawImage(tiles.farCanvas, x, 0);
    }

    // 2) 캐싱된 중경 성벽 기둥 고속 블리팅 + 횃불 애니메이션
    const midOffset = ((camX * 0.48) % tiles.midPeriod + tiles.midPeriod) % tiles.midPeriod;
    for (let x = -midOffset - 16; x < canvas.width + 24; x += tiles.midPeriod) {
      ctx.drawImage(tiles.midCanvas, x, zMin - 136);
      const fx = x + 16 + 390;
      if (fx > -30 && fx < canvas.width + 30) {
        const lift = (animFrame + 7) % 18;
        drawCube(ctx, fx - 10, zMin - 14, 20, 14, 5, '#dc2626', 1);
        drawCube(ctx, fx - 6, zMin - 24 - lift * 0.5, 12, 10, 4, '#f59e0b', 1);
        drawCube(ctx, fx - 3, zMin - 34 - lift, 6, 6, 3, '#fde047', 1);
      }
    }

    // 3) 벨트스크롤 마이크로 복셀 석재 타일 바닥 (세로 화면 확장 영역까지 자연스럽게 렌더링)
    const floorKey = `${zMin}_${canvas.height}`;
    if (cachedFloorKey !== floorKey) {
      cachedFloorKey = floorKey;
      cachedFloorGrad = ctx.createLinearGradient(0, zMin, 0, canvas.height);
      cachedFloorGrad.addColorStop(0, '#1f2d2a');
      cachedFloorGrad.addColorStop(0.6, '#141d24');
      cachedFloorGrad.addColorStop(1, '#080c12');
    }
    ctx.fillStyle = cachedFloorGrad;
    ctx.fillRect(0, zMin, canvas.width, canvas.height - zMin);

    // 4) 캐싱된 상단 연석 고속 블리팅
    const curbOffset = ((camX % tiles.curbPeriod) + tiles.curbPeriod) % tiles.curbPeriod;
    for (let x = -curbOffset - 8; x < canvas.width + 24; x += tiles.curbPeriod) {
      ctx.drawImage(tiles.curbCanvas, x, zMin - 12);
    }

    // 5) 단일 패스(Single-Path) 복셀 타일 그리드로 드로우 콜 최소화
    ctx.strokeStyle = 'rgba(112, 224, 0, 0.13)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    const gridOffset = ((camX % 80) + 80) % 80;
    const cols = Math.ceil(canvas.width / 80) + 3;
    for (let i = -1; i < cols; i++) {
      const lx = i * 80 - gridOffset;
      ctx.moveTo(lx, zMin + 6);
      ctx.lineTo(lx - (canvas.height - zMin) * 0.18, canvas.height);
    }
    for (let y = zMin + 42; y < canvas.height; y += 46) {
      ctx.moveTo(0, y);
      ctx.lineTo(canvas.width, y);
    }
    ctx.stroke();

    // 세로 화면 등에서 전투 하단 경계(zMax=575) 아래 여유 공간이 있을 때 은은한 경기장 하단 경계선 표시
    if (canvas.height > 610) {
      ctx.fillStyle = 'rgba(7, 10, 16, 0.45)';
      ctx.fillRect(0, 588, canvas.width, canvas.height - 588);
      ctx.strokeStyle = 'rgba(112, 224, 0, 0.25)';
      ctx.beginPath();
      ctx.moveTo(0, 588);
      ctx.lineTo(canvas.width, 588);
      ctx.stroke();
    }
  }

  // 영웅별 고유 타격 스파크 & 근접 3연타 스윙 연출
  function drawHeroHitSpark(ctx, ef, cameraX, alpha) {
    const sx = Math.round(ef.x - cameraX);
    const sy = Math.round(ef.y);
    const scale = ef.heavy ? 1.45 : 1.0;
    const r = (1 - alpha) * 34 * scale + 8;

    ctx.save();
    ctx.globalAlpha = Math.min(1, alpha * 1.3);

    if (ef.hero === 'thor') {
      // 청백색 번개 갈래 스파크
      ctx.strokeStyle = '#90e0ef';
      ctx.lineWidth = 3;
      for (let i = 0; i < 6; i++) {
        const ang = (i / 6) * Math.PI * 2 + alpha * 2;
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.lineTo(sx + Math.cos(ang) * r * 0.6, sy + Math.sin(ang) * r * 0.6 - 5);
        ctx.lineTo(sx + Math.cos(ang) * r * 1.25, sy + Math.sin(ang) * r * 1.25);
        ctx.stroke();
      }
      drawCube(ctx, sx - 5, sy - 5, 10, 10, 3, '#ffffff', 1);
    } else if (ef.hero === 'captain') {
      // 비브라늄 성조기 별 + 복셀 충격 링
      const cols = ['#1d4ed8', '#f8fafc', '#ef4444'];
      for (let i = 0; i < 9; i++) {
        const ang = (i / 9) * Math.PI * 2;
        drawCube(ctx, sx + Math.cos(ang) * r - 3, sy + Math.sin(ang) * r - 3, 6, 6, 2.5, cols[i % 3], 1);
      }
      ctx.fillStyle = '#ffffff';
      ctx.font = `bold ${Math.round(20 * scale)}px sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillText('★', sx, sy + 7);
    } else if (ef.hero === 'cyclops') {
      // 강렬한 루비 십자(+) 광선 폭발
      const len = r * 1.35;
      ctx.fillStyle = '#ff1e1e';
      ctx.fillRect(sx - len, sy - 4, len * 2, 8);
      ctx.fillRect(sx - 4, sy - len, 8, len * 2);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(sx - len * 0.7, sy - 2, len * 1.4, 4);
      ctx.fillRect(sx - 2, sy - len * 0.7, 4, len * 1.4);
    } else if (ef.hero === 'loki') {
      // 에메랄드 X자 쌍단검 베기 궤적
      ctx.strokeStyle = '#4ade80';
      ctx.lineWidth = 4;
      const d = r * 1.1;
      ctx.beginPath();
      ctx.moveTo(sx - d, sy - d);
      ctx.lineTo(sx + d, sy + d);
      ctx.moveTo(sx + d, sy - d);
      ctx.lineTo(sx - d, sy + d);
      ctx.stroke();
    } else if (ef.hero === 'spiderman') {
      // 흰색 방사형 거미줄 임팩트
      ctx.strokeStyle = '#f8fafc';
      ctx.lineWidth = 2;
      for (let i = 0; i < 8; i++) {
        const ang = (i / 8) * Math.PI * 2;
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.lineTo(sx + Math.cos(ang) * r, sy + Math.sin(ang) * r);
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.arc(sx, sy, r * 0.65, 0, Math.PI * 2);
      ctx.stroke();
    } else if (ef.hero === 'shangchi') {
      // 황금 & 청룡 텐 링즈 이중 회전 파동 링
      for (let i = 0; i < 10; i++) {
        const ang = (i / 10) * Math.PI * 2 + alpha * 2.5;
        drawCube(ctx, sx + Math.cos(ang) * r - 3.5, sy + Math.sin(ang) * r - 3.5, 7, 7, 2.5, i % 2 === 0 ? '#f59e0b' : '#38bdf8', 1);
      }
      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(sx, sy, r * 0.6, 0, Math.PI * 2);
      ctx.stroke();
    } else if (ef.hero === 'hulk') {
      // 감마 대지 분쇄 암석·에너지 파편 폭발
      for (let i = 0; i < 8; i++) {
        const ang = (i / 8) * Math.PI * 2;
        drawCube(ctx, sx + Math.cos(ang) * (r * 1.15) - 5, sy + Math.sin(ang) * (r * 1.15) - 5, 10, 10, 3.5, i % 2 === 0 ? '#4ade80' : '#16a34a', 1);
      }
      drawCube(ctx, sx - 7, sy - 7, 14, 14, 4, '#bbf7d0', 1);
    } else if (ef.hero === 'invisible') {
      // 하늘색 크리스탈 다이아몬드 포스 파열
      ctx.strokeStyle = '#7dd3fc';
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.moveTo(sx, sy - r);
      ctx.lineTo(sx + r, sy);
      ctx.lineTo(sx, sy + r);
      ctx.lineTo(sx - r, sy);
      ctx.closePath();
      ctx.stroke();
    } else {
      // 아이언맨 플라즈마 / 미스틱 골드 크리티컬 코어
      const col = ef.hero === 'ironman' ? '#00f5d4' : '#fbbf24';
      for (let i = 0; i < 8; i++) {
        const ang = (i / 8) * Math.PI * 2 + alpha;
        drawCube(ctx, sx + Math.cos(ang) * r - 3.5, sy + Math.sin(ang) * r - 3.5, 7, 7, 3, col, 1);
      }
      drawCube(ctx, sx - 5, sy - 5, 10, 10, 3, '#ffffff', 1);
    }
    ctx.restore();
  }

  function drawMeleeSwing(ctx, ef, cameraX, alpha) {
    const sx = Math.round(ef.x - cameraX);
    const sy = Math.round(ef.y);
    const spec = HERO_VOXEL_SPECS[ef.hero] || HERO_VOXEL_SPECS.ironman;
    const f = ef.facing || 1;
    const count = ef.step === 3 ? 7 : 5;
    const radius = ef.step === 3 ? 34 : ef.step === 2 ? 26 : 20;

    ctx.save();
    ctx.globalAlpha = alpha;
    for (let i = 0; i < count; i++) {
      const t = i / (count - 1) - 0.5;
      const ang = ef.step === 3 ? -t * 2.1 - 0.6 : t * 1.7;
      const bx = sx + f * Math.cos(ang) * radius - 4;
      const by = sy + Math.sin(ang) * radius - 4;
      drawCube(ctx, bx, by, ef.step === 3 ? 9 : 7, ef.step === 3 ? 9 : 7, 3, ef.step === 3 ? '#ffd166' : spec.glow, f);
    }
    ctx.restore();
  }

  function drawSkillCharge(ctx, ef, cameraX, alpha) {
    const sx = Math.round(ef.x - cameraX);
    const sy = Math.round(ef.y);
    const f = ef.facing >= 0 ? 1 : -1;
    const colMap = {
      cyclops: '#ff2a2a',
      ironman: '#00f5d4',
      loki: '#4ade80',
      thor: '#90e0ef',
      mystique: '#fbbf24',
      shangchi: '#f59e0b',
      hulk: '#4ade80'
    };
    const col = colMap[ef.hero] || '#ff2a2a';
    const progress = 1 - alpha; // 0 -> 1 수축 차징

    ctx.save();
    // 1) 시전자 주변으로 수축하며 빛나는 고밀도 차징 링 & 십자 섬광
    const ringR = Math.max(10, 44 * alpha);
    for (let i = 0; i < 8; i++) {
      const ang = (i / 8) * Math.PI * 2 + progress * 2.2;
      drawCube(
        ctx,
        sx + f * 14 + Math.cos(ang) * ringR - 4,
        sy + Math.sin(ang) * ringR - 4,
        8,
        8,
        3,
        i % 2 === 0 ? '#ffffff' : col,
        f
      );
    }
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(sx + f * 14 - 22, sy - 3, 44, 6);
    ctx.fillRect(sx + f * 14 - 3, sy - 22, 6, 44);

    // 2) 원거리 직선/돌진 필살기 조준 경고 궤적 (상대방이 눈치채고 L키로 회피할 수 있도록 표시)
    if (ef.hero === 'cyclops' || ef.hero === 'ironman' || ef.hero === 'mystique' || ef.hero === 'shangchi') {
      const range = ef.hero === 'cyclops' ? 680 : ef.hero === 'ironman' ? 560 : ef.hero === 'shangchi' ? 500 : 285;
      const startX = f > 0 ? sx + 16 : sx - 16 - range;
      ctx.fillStyle =
        ef.hero === 'cyclops'
          ? 'rgba(255, 42, 42, 0.28)'
          : ef.hero === 'ironman'
            ? 'rgba(0, 245, 212, 0.25)'
            : 'rgba(245, 158, 11, 0.26)';
      ctx.fillRect(startX, sy - 14, range, 28);

      ctx.strokeStyle = col;
      ctx.lineWidth = 2.5;
      ctx.setLineDash([12, 8]);
      ctx.beginPath();
      ctx.moveTo(sx + f * 16, sy);
      ctx.lineTo(sx + f * (16 + range), sy);
      ctx.stroke();
      ctx.setLineDash([]);

      for (let d = 60; d <= range; d += 90) {
        drawCube(ctx, sx + f * d - 4, sy - 4, 8, 8, 2.5, col, f);
      }
    } else {
      // 토르(225px) · 로키(전방 145px 투사 250px) · 헐크(전방 105px 도약 스매시 245px) 바닥 위험 반경 표시
      const warnRad = ef.hero === 'loki' ? 250 : ef.hero === 'hulk' ? 245 : 225;
      const centerX = ef.hero === 'loki' ? sx + f * 145 : ef.hero === 'hulk' ? sx + f * 105 : sx;
      ctx.strokeStyle = col;
      ctx.lineWidth = 2.5;
      ctx.setLineDash([10, 8]);
      ctx.beginPath();
      ctx.ellipse(centerX, sy + 32, warnRad, warnRad * 0.42, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // 3) 머리 위 강렬한 '! 필살기 (L회피)' 경고 마커
    ctx.fillStyle = '#fde047';
    ctx.strokeStyle = '#090d16';
    ctx.lineWidth = 3.5;
    ctx.font = 'bold 16px sans-serif';
    ctx.textAlign = 'center';
    const warnLabel = '⚠️ 필살기!';
    ctx.strokeText(warnLabel, sx, sy - 34);
    ctx.fillText(warnLabel, sx, sy - 34);
    ctx.restore();
  }

  window.DoomVoxel = {
    drawCube,
    drawMicroVoxelHero,
    drawVoxelBackground,
    drawHeroHitSpark,
    drawMeleeSwing,
    drawSkillCharge,
    shadeHex
  };
})();
