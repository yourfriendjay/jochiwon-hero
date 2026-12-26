// 어벤져스: 둠스데이 듀얼 사운드트랙 엔진
// 1) 홈 화면: 장엄하고 서늘한 '둠스데이 영화 OST' 스타일 (고딕 합창 + 다크 피아노 + 브라스 호른 + 홀 리버브)
// 2) 게임 중: 150 BPM 고속 비트의 역동적인 액션 배틀 BGM (드라이빙 베이스 + 펀치 드럼 + 일렉/브라스 리드)
(function () {
  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  let ctx = null;
  let masterGain = null;
  let bgmBus = null;
  let reverbBus = null;
  let sfxGain = null;
  let enabled = true;
  let bgmTimer = null;
  let currentTrack = null; // 'home' | 'battle' | null
  let step = 0;

  function ensureContext() {
    if (!ctx && AudioCtx) {
      ctx = new AudioCtx();
      masterGain = ctx.createGain();
      masterGain.gain.value = enabled ? 0.9 : 0;

      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -16;
      comp.knee.value = 18;
      comp.ratio.value = 6;
      comp.attack.value = 0.008;
      comp.release.value = 0.2;

      masterGain.connect(comp);
      comp.connect(ctx.destination);

      bgmBus = ctx.createGain();
      bgmBus.gain.value = 0.42;
      bgmBus.connect(masterGain);

      // 시네마틱 홀 리버브 네트워크
      reverbBus = ctx.createGain();
      reverbBus.gain.value = 0.36;
      const delayA = ctx.createDelay(1.0);
      delayA.delayTime.value = 0.24;
      const delayB = ctx.createDelay(1.0);
      delayB.delayTime.value = 0.38;
      const fbA = ctx.createGain();
      fbA.gain.value = 0.42;
      const fbB = ctx.createGain();
      fbB.gain.value = 0.36;
      const damp = ctx.createBiquadFilter();
      damp.type = 'lowpass';
      damp.frequency.value = 2100;

      reverbBus.connect(delayA);
      delayA.connect(damp);
      damp.connect(fbA);
      fbA.connect(delayB);
      delayB.connect(fbB);
      fbB.connect(delayA);

      delayA.connect(masterGain);
      delayB.connect(masterGain);

      sfxGain = ctx.createGain();
      sfxGain.gain.value = 0.58;
      sfxGain.connect(masterGain);
    }
    if (ctx && ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    return ctx;
  }

  function midiToFreq(midi) {
    return 440 * Math.pow(2, (midi - 69) / 12);
  }

  // 시네마틱 금관 호른/트롬본
  function playBrass(midi, duration, vol = 0.18, toRev = true) {
    const c = ensureContext();
    if (!c || !enabled || !midi) return;
    const now = c.currentTime;
    const freq = midiToFreq(midi);

    const filter = c.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(280, now);
    filter.frequency.exponentialRampToValueAtTime(1850, now + Math.min(0.14, duration * 0.35));
    filter.frequency.exponentialRampToValueAtTime(650, now + duration);
    filter.Q.value = 1.8;

    const g = c.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(vol, now + 0.045);
    g.gain.setValueAtTime(vol * 0.85, now + duration * 0.7);
    g.gain.exponentialRampToValueAtTime(0.001, now + duration + 0.08);

    [-8, 0, 8].forEach((detune) => {
      const osc = c.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, now);
      osc.detune.value = detune;
      osc.connect(filter);
      osc.start(now);
      osc.stop(now + duration + 0.1);
    });

    filter.connect(g);
    g.connect(bgmBus);
    if (toRev) g.connect(reverbBus);
  }

  // 고딕 성가대 & 다크 스트링 패드
  function playChoirChord(midis, duration, vol = 0.1) {
    const c = ensureContext();
    if (!c || !enabled) return;
    const now = c.currentTime;

    const formant = c.createBiquadFilter();
    formant.type = 'bandpass';
    formant.frequency.value = 840;
    formant.Q.value = 1.3;

    const warmLow = c.createBiquadFilter();
    warmLow.type = 'lowpass';
    warmLow.frequency.value = 1150;

    const g = c.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(vol, now + 0.45);
    g.gain.setValueAtTime(vol * 0.9, now + duration - 0.35);
    g.gain.exponentialRampToValueAtTime(0.001, now + duration + 0.2);

    midis.forEach((m) => {
      const f = midiToFreq(m);
      [-6, 6].forEach((det) => {
        const osc = c.createOscillator();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(f, now);
        osc.detune.value = det;
        osc.connect(formant);
        osc.connect(warmLow);
        osc.start(now);
        osc.stop(now + duration + 0.25);
      });
    });

    formant.connect(g);
    warmLow.connect(g);
    g.connect(bgmBus);
    g.connect(reverbBus);
  }

  // 서늘한 다크 피아노 / 벨
  function playDarkPiano(midi, duration, vol = 0.16) {
    const c = ensureContext();
    if (!c || !enabled || !midi) return;
    const now = c.currentTime;
    const freq = midiToFreq(midi);

    const osc1 = c.createOscillator();
    const osc2 = c.createOscillator();
    osc1.type = 'triangle';
    osc2.type = 'sine';
    osc1.frequency.setValueAtTime(freq, now);
    osc2.frequency.setValueAtTime(freq * 2, now);

    const g = c.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(vol, now + 0.01);
    g.gain.exponentialRampToValueAtTime(0.001, now + duration);

    osc1.connect(g);
    osc2.connect(g);
    g.connect(bgmBus);
    g.connect(reverbBus);
    osc1.start(now);
    osc2.start(now);
    osc1.stop(now + duration + 0.05);
    osc2.stop(now + duration + 0.05);
  }

  // 시네마틱 팀파니 / 붐
  function playTimpani(midi, vol = 0.4, isBigImpact = false) {
    const c = ensureContext();
    if (!c || !enabled) return;
    const now = c.currentTime;
    const baseFreq = midiToFreq(midi);

    const osc = c.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(baseFreq * 1.45, now);
    osc.frequency.exponentialRampToValueAtTime(baseFreq, now + 0.09);
    osc.frequency.exponentialRampToValueAtTime(Math.max(28, baseFreq * 0.72), now + (isBigImpact ? 0.75 : 0.35));

    const g = c.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(vol, now + 0.01);
    g.gain.exponentialRampToValueAtTime(0.001, now + (isBigImpact ? 0.78 : 0.38));

    osc.connect(g);
    g.connect(bgmBus);
    if (isBigImpact) g.connect(reverbBus);
    osc.start(now);
    osc.stop(now + (isBigImpact ? 0.82 : 0.4));

    if (isBigImpact) {
      playNoise(0.32, 900, bgmBus, 0.16, true);
    }
  }

  // 고속 액션 신스 베이스 & 일렉 리드
  function playBattleSynth(midi, duration, type, filterHz, vol = 0.2, toRev = false) {
    const c = ensureContext();
    if (!c || !enabled || !midi) return;
    const now = c.currentTime;
    const freq = midiToFreq(midi);

    const osc = c.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);

    const filter = c.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(filterHz, now);
    filter.frequency.exponentialRampToValueAtTime(Math.max(180, filterHz * 0.4), now + duration);

    const g = c.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(vol, now + 0.008);
    g.gain.exponentialRampToValueAtTime(0.001, now + duration);

    osc.connect(filter);
    filter.connect(g);
    g.connect(bgmBus);
    if (toRev) g.connect(reverbBus);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  // 펀치감 있는 배틀 킥 드럼
  function playPunchKick(vol = 0.52) {
    const c = ensureContext();
    if (!c || !enabled) return;
    const now = c.currentTime;
    const osc = c.createOscillator();
    const g = c.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(155, now);
    osc.frequency.exponentialRampToValueAtTime(38, now + 0.11);
    g.gain.setValueAtTime(vol, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
    osc.connect(g);
    g.connect(bgmBus);
    osc.start(now);
    osc.stop(now + 0.14);
  }

  function playNoise(duration, filterFreq, targetGain, vol = 0.25, toReverb = false) {
    const c = ensureContext();
    if (!c || !enabled) return;
    const bufferSize = Math.floor(c.sampleRate * duration);
    const buffer = c.createBuffer(1, bufferSize, c.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) data[i] = Math.random() * 2 - 1;

    const noise = c.createBufferSource();
    noise.buffer = buffer;
    const filter = c.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = filterFreq;

    const g = c.createGain();
    const now = c.currentTime;
    g.gain.setValueAtTime(vol, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + duration);

    noise.connect(filter);
    filter.connect(g);
    g.connect(targetGain);
    if (toReverb && reverbBus) g.connect(reverbBus);
    noise.start(now);
    noise.stop(now + duration + 0.02);
  }

  function playSimpleTone(freq, duration, type, targetGain, vol = 0.22, slideTo = null) {
    const c = ensureContext();
    if (!c || !enabled) return;
    const now = c.currentTime;
    const osc = c.createOscillator();
    const g = c.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), now + duration);
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(vol, now + 0.012);
    g.gain.exponentialRampToValueAtTime(0.001, now + duration);
    osc.connect(g);
    g.connect(targetGain);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  // =========================================================
  // 1) 홈 화면 전용: 영화 '어벤져스: 둠스데이' OST 스타일 (장엄·묵직·서늘한 시네마틱 스코어)
  //    느린 호흡 (step = 300ms), 피아노 서막 -> 고딕 합창 & 웅장한 다크 브라스 테마
  // =========================================================
  const HOME_CHORDS = [
    [50, 53, 57, 62], // Dm
    [46, 53, 57, 62], // Bbmaj7
    [43, 50, 55, 58], // Gm
    [45, 49, 55, 58], // A7b9 (닥터 둠 불협 긴장)
    [50, 57, 62, 65], // Dm
    [48, 53, 57, 60], // F/C
    [46, 53, 58, 62], // Bb
    [45, 52, 57, 61]  // A
  ];
  const HOME_ROOTS = [38, 34, 31, 33, 38, 36, 34, 33];
  const HOME_PIANO = [
    62, 0, 69, 65, 62, 0, 58, 57,
    62, 0, 70, 69, 65, 0, 62, 58,
    67, 0, 70, 67, 62, 0, 58, 55,
    64, 0, 69, 67, 61, 0, 58, 57
  ];
  const HOME_BRASS_THEME = [
    [16, 50, 1.1, 0.19], [20, 57, 0.55, 0.18], [22, 58, 0.55, 0.20],
    [24, 57, 1.5, 0.21], [30, 55, 0.55, 0.18],
    [32, 62, 1.15, 0.23], [36, 69, 0.55, 0.24], [38, 67, 0.55, 0.22],
    [40, 65, 1.35, 0.24], [46, 64, 0.55, 0.20],
    [48, 70, 1.1, 0.25], [52, 69, 0.55, 0.23], [54, 67, 0.55, 0.22],
    [56, 69, 1.6, 0.25], [62, 61, 0.55, 0.22]
  ];

  function tickHomeOst() {
    if (!enabled || !ctx || ctx.state !== 'running') return;
    const s = step % 64;
    const bar = Math.floor(s / 8);
    const beat = s % 8;

    if (beat === 0) {
      playChoirChord(HOME_CHORDS[bar], 2.35, s >= 16 ? 0.11 : 0.075);
      playTimpani(HOME_ROOTS[bar], s >= 16 ? 0.42 : 0.26, bar % 2 === 0);
    }
    if (beat === 4 && s >= 16) {
      playTimpani(HOME_ROOTS[bar], 0.25, false);
    }

    const pNote = HOME_PIANO[s % 32];
    if (pNote > 0) {
      playDarkPiano(pNote, 0.75, s < 16 ? 0.17 : 0.1);
    }

    for (const [trig, midi, dur, vol] of HOME_BRASS_THEME) {
      if (trig === s) {
        playBrass(midi, dur, vol, true);
        playBrass(midi - 12, dur, vol * 0.65, true);
      }
    }
    step++;
  }

  // =========================================================
  // 2) 인게임 전용: 150 BPM 고속 비트 역동적 액션 배틀 BGM (step = 100ms 16분음표 질주!)
  // =========================================================
  const BATTLE_BASS_BARS = [
    38, 38, 50, 38, 38, 50, 48, 45, // Dm 질주 옥타브 베이스
    34, 34, 46, 34, 34, 46, 45, 43, // Bb
    36, 36, 48, 36, 36, 48, 50, 48, // C
    33, 33, 45, 33, 37, 40, 45, 49  // A7 도미넌트 런
  ];

  // 역동적인 고속 액션 리드 멜로디 (64스텝 = 4마디 x 2패턴)
  const BATTLE_LEAD_A = [
    [0, 62, 0.26], [3, 65, 0.18], [6, 69, 0.26], [8, 67, 0.18], [10, 65, 0.18], [12, 64, 0.32],
    [16, 62, 0.26], [19, 65, 0.18], [22, 70, 0.28], [24, 69, 0.22], [28, 65, 0.32],
    [32, 67, 0.26], [35, 72, 0.2], [38, 70, 0.22], [40, 69, 0.2], [42, 67, 0.2], [44, 65, 0.3],
    [48, 69, 0.35], [52, 67, 0.18], [54, 65, 0.18], [56, 64, 0.35], [60, 61, 0.35]
  ];
  const BATTLE_LEAD_B = [
    [0, 74, 0.28], [4, 69, 0.18], [6, 72, 0.22], [8, 74, 0.28], [12, 77, 0.34],
    [16, 76, 0.24], [18, 74, 0.18], [20, 72, 0.24], [24, 70, 0.32], [28, 69, 0.3],
    [32, 72, 0.28], [36, 67, 0.18], [38, 70, 0.22], [40, 72, 0.28], [44, 76, 0.34],
    [48, 74, 0.42], [54, 73, 0.22], [56, 74, 0.35], [60, 69, 0.35]
  ];

  function tickBattleBgm() {
    if (!enabled || !ctx || ctx.state !== 'running') return;
    const s128 = step % 128;
    const s64 = step % 64;
    const bar = Math.floor(s64 / 16);
    const stepInBar = s64 % 16;

    // (a) 150 BPM 파워 드럼 비트 (킥 + 스네어 + 16비트 하이햇 질주)
    if (stepInBar === 0 || stepInBar === 6 || stepInBar === 8 || stepInBar === 14) {
      playPunchKick(stepInBar === 0 || stepInBar === 8 ? 0.52 : 0.38);
    }
    if (stepInBar === 4 || stepInBar === 12) {
      playNoise(0.11, 1950, bgmBus, 0.26, true); // 파워 스네어
    } else if (stepInBar % 2 === 1) {
      playNoise(0.035, 6200, bgmBus, 0.08, false); // 오픈 하이햇
    } else {
      playNoise(0.02, 8000, bgmBus, 0.04, false); // 클로즈드 하이햇
    }

    // (b) 16분음표 고속 드라이빙 베이스
    const bassIdx = bar * 8 + Math.floor(stepInBar / 2);
    const bassMidi = BATTLE_BASS_BARS[bassIdx];
    playBattleSynth(stepInBar % 2 === 0 ? bassMidi : bassMidi + 12, 0.095, 'sawtooth', 950, 0.19, false);

    // (c) 마디 첫 박 브라스 파워 스탭(Power Chord Stab)
    if (stepInBar === 0) {
      const stabRoots = [50, 46, 48, 45];
      playBrass(stabRoots[bar], 0.32, 0.15, true);
      playBrass(stabRoots[bar] + 7, 0.32, 0.13, true);
    }

    // (d) 역동적인 고속 액션 리드 (전반부 A -> 후반부 고음 클라이맥스 B)
    const leadTable = s128 < 64 ? BATTLE_LEAD_A : BATTLE_LEAD_B;
    for (const [trig, midi, dur] of leadTable) {
      if (trig === s64) {
        playBattleSynth(midi, dur, 'sawtooth', 2600, 0.17, true);
        playBattleSynth(midi - 12, dur, 'square', 1600, 0.1, false);
      }
    }

    step++;
  }

  function startHomeOst() {
    ensureContext();
    if (currentTrack === 'home' && bgmTimer) return;
    stopBgm();
    currentTrack = 'home';
    step = 0;
    tickHomeOst();
    bgmTimer = setInterval(tickHomeOst, 300);
  }

  function startBattleBgm() {
    ensureContext();
    if (currentTrack === 'battle' && bgmTimer) return;
    stopBgm();
    currentTrack = 'battle';
    step = 0;
    tickBattleBgm();
    bgmTimer = setInterval(tickBattleBgm, 105); // ~143-150 BPM 고속 16비트!
  }

  function stopBgm() {
    if (bgmTimer) {
      clearInterval(bgmTimer);
      bgmTimer = null;
    }
    currentTrack = null;
  }

  function setEnabled(val) {
    enabled = Boolean(val);
    if (masterGain && ctx) {
      masterGain.gain.setValueAtTime(enabled ? 0.9 : 0, ctx.currentTime);
    }
  }

  // 강타·필살기·처치 순간 BGM 볼륨을 살짝 눌러 타격감을 살리는 사이드체인 더킹
  function duckBgm(holdSec = 0.24) {
    if (!ctx || !bgmBus || !enabled) return;
    const now = ctx.currentTime;
    bgmBus.gain.cancelScheduledValues(now);
    bgmBus.gain.setValueAtTime(bgmBus.gain.value, now);
    bgmBus.gain.linearRampToValueAtTime(0.13, now + 0.02);
    bgmBus.gain.linearRampToValueAtTime(0.42, now + holdSec);
  }

  // 영웅 8종 고유 재질감 타격음 분리
  function playHeroHitSfx(heroKey, isHeavy = false) {
    const c = ensureContext();
    if (!c || !enabled) return;
    if (isHeavy) {
      duckBgm(0.22);
      playSimpleTone(115, 0.2, 'sine', sfxGain, 0.45, 34); // 묵직한 서브 바디 임팩트
    }
    switch (heroKey) {
      case 'thor':
        // 금속 둔기 강타음 + 전기 스파크 파열
        playSimpleTone(185, 0.16, 'triangle', sfxGain, 0.34, 65);
        playSimpleTone(420, 0.11, 'square', sfxGain, 0.18, 180);
        playNoise(0.15, 2600, sfxGain, 0.28, true);
        break;
      case 'captain':
        // 비브라늄 방패 금속 공명음 ('깡!')
        playSimpleTone(740, 0.22, 'sine', sfxGain, 0.28, 690);
        playSimpleTone(1110, 0.18, 'triangle', sfxGain, 0.2, 980);
        playSimpleTone(160, 0.12, 'sine', sfxGain, 0.3, 55);
        break;
      case 'ironman':
        // 플라즈마 열선 타격음
        playSimpleTone(560, 0.14, 'sawtooth', sfxGain, 0.24, 140);
        playNoise(0.1, 3200, sfxGain, 0.2, false);
        break;
      case 'cyclops':
        // 루비 레이저 관통 지짐음
        playSimpleTone(960, 0.15, 'sawtooth', sfxGain, 0.26, 190);
        playSimpleTone(480, 0.13, 'square', sfxGain, 0.18, 95);
        break;
      case 'spiderman':
        // 거미줄 착 감기는 소리 + 빠른 타격 펀치
        playNoise(0.09, 3800, sfxGain, 0.24, false);
        playSimpleTone(240, 0.11, 'triangle', sfxGain, 0.28, 75);
        break;
      case 'loki':
        // 예리한 마법 단검 베기음 ('서걱!')
        playNoise(0.11, 4600, sfxGain, 0.26, true);
        playSimpleTone(1350, 0.1, 'sawtooth', sfxGain, 0.18, 420);
        break;
      case 'mystique':
        // 날카로운 탄환 파열음 + 격투 타격
        playNoise(0.08, 2200, sfxGain, 0.32, false);
        playSimpleTone(310, 0.09, 'square', sfxGain, 0.22, 85);
        break;
      case 'invisible':
        // 크리스탈 포스필드 유리 공명 파열음
        playSimpleTone(1180, 0.18, 'sine', sfxGain, 0.24, 580);
        playSimpleTone(1760, 0.14, 'triangle', sfxGain, 0.16, 880);
        break;
      case 'shangchi':
        // 청아한 금속 텐 링즈 고리 공명음 + 묵직한 쿵푸 장풍 타격음
        playSimpleTone(1040, 0.16, 'triangle', sfxGain, 0.25, 1480);
        playSimpleTone(210, 0.12, 'sine', sfxGain, 0.34, 62);
        playNoise(0.09, 3100, sfxGain, 0.2, false);
        break;
      case 'hulk':
        // 대지를 뒤흔드는 초저음 감마 핵주먹 스매시 파열음
        playSimpleTone(95, 0.24, 'sine', sfxGain, 0.48, 28);
        playSimpleTone(145, 0.18, 'sawtooth', sfxGain, 0.3, 45);
        playNoise(0.18, 620, sfxGain, 0.36, true);
        break;
      default:
        playSimpleTone(230, 0.1, 'square', sfxGain, 0.2, 85);
        break;
    }
  }

  // 적 처치(Kill) 순간 오케스트라 브라스 스팅어 + 더킹
  function playKillStinger() {
    const c = ensureContext();
    if (!c || !enabled) return;
    duckBgm(0.36);
    playTimpani(38, 0.55, true);
    playBrass(62, 0.35, 0.26, true);
    playBrass(69, 0.35, 0.22, true);
  }

  function playSfx(kind) {
    const c = ensureContext();
    if (!c || !enabled) return;
    switch (kind) {
      case 'thunder':
        duckBgm(0.28);
        playNoise(0.48, 420, sfxGain, 0.52, true);
        playSimpleTone(160, 0.42, 'sawtooth', sfxGain, 0.36, 36);
        break;
      case 'beam':
        duckBgm(0.25);
        playSimpleTone(820, 0.32, 'sawtooth', sfxGain, 0.24, 240);
        playSimpleTone(410, 0.32, 'square', sfxGain, 0.18, 120);
        break;
      case 'explosion':
        playNoise(0.34, 320, sfxGain, 0.44, true);
        playSimpleTone(110, 0.28, 'sawtooth', sfxGain, 0.32, 32);
        break;
      case 'slide':
        playNoise(0.16, 1400, sfxGain, 0.22, false);
        playSimpleTone(260, 0.14, 'triangle', sfxGain, 0.12, 120);
        break;
      case 'hit':
        playSimpleTone(220, 0.09, 'square', sfxGain, 0.16, 90);
        break;
      case 'shockwave':
        duckBgm(0.24);
        playSimpleTone(320, 0.28, 'sine', sfxGain, 0.32, 70);
        playNoise(0.22, 900, sfxGain, 0.22, true);
        break;
      case 'heal':
        // 청량한 성역 치유 하프 아르페지오
        playDarkPiano(72, 0.35, 0.2);
        setTimeout(() => playDarkPiano(76, 0.35, 0.2), 65);
        setTimeout(() => playDarkPiano(79, 0.45, 0.22), 130);
        setTimeout(() => playDarkPiano(84, 0.55, 0.24), 195);
        break;
      case 'charge':
        // 원거리 필살기 발사 0.2초 전 고주파 경보 차징 사운드 (상대방이 듣고 L키로 회피 가능!)
        playSimpleTone(360, 0.22, 'sawtooth', sfxGain, 0.28, 1380);
        playSimpleTone(720, 0.22, 'triangle', sfxGain, 0.22, 1760);
        break;
      case 'dodge':
        // L키 슬라이딩 저스트 회피 성공 효과음
        playSimpleTone(660, 0.14, 'sine', sfxGain, 0.24, 1320);
        playNoise(0.11, 2000, sfxGain, 0.18, false);
        break;
      case 'punch':
        // 근접 펀치 스윙 시 경쾌한 주먹 바람 가르는 효과음
        playNoise(0.08, 1700, sfxGain, 0.2, false);
        playSimpleTone(195, 0.08, 'triangle', sfxGain, 0.16, 82);
        break;
      case 'swap':
        // Q/E 무기 교체 찰칵 금속 슬라이드 효과음
        playNoise(0.06, 3600, sfxGain, 0.18, true);
        playSimpleTone(420, 0.07, 'triangle', sfxGain, 0.16, 680);
        break;
      case 'reload':
        // R 리로드 탄창 탈착 -> 볼트 체결 2단 금속 클릭 효과음
        playNoise(0.07, 2800, sfxGain, 0.2, true);
        playSimpleTone(290, 0.08, 'square', sfxGain, 0.14, 190);
        setTimeout(() => {
          playNoise(0.06, 4200, sfxGain, 0.22, true);
          playSimpleTone(560, 0.08, 'triangle', sfxGain, 0.18, 780);
        }, 160);
        break;
      case 'roll':
        // C 구르기 바닥 마찰·바람 가르는 회피음
        playNoise(0.19, 1100, sfxGain, 0.24, false);
        playSimpleTone(220, 0.16, 'triangle', sfxGain, 0.14, 95);
        break;
      case 'shot':
        // 3D 원거리 사격 경쾌한 탄발음
        playNoise(0.06, 2600, sfxGain, 0.22, false);
        playSimpleTone(340, 0.07, 'sawtooth', sfxGain, 0.16, 110);
        break;
      case 'fanfare':
        playTimpani(38, 0.5, true);
        playBrass(50, 0.45, 0.22, true);
        setTimeout(() => playBrass(57, 0.45, 0.22, true), 100);
        setTimeout(() => playBrass(62, 0.7, 0.26, true), 200);
        break;
      case 'ui':
      default:
        playDarkPiano(69, 0.25, 0.16);
        break;
    }
  }

  window.DoomAudio = {
    startHomeOst,
    startBgm: startBattleBgm,
    startBattleBgm,
    stopBgm,
    setEnabled,
    playSfx,
    playHeroHitSfx,
    playKillStinger,
    getCurrentTrack: () => currentTrack,
    isEnabled: () => enabled
  };
})();
