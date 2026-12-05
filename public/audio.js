// 어벤져스: 둠스데이 Web Audio API 시네마틱 BGM & SFX 엔진
(function () {
  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  let ctx = null;
  let masterGain = null;
  let bgmGain = null;
  let sfxGain = null;
  let enabled = true;
  let bgmInterval = null;
  let step = 0;

  function ensureContext() {
    if (!ctx && AudioCtx) {
      ctx = new AudioCtx();
      masterGain = ctx.createGain();
      masterGain.gain.value = enabled ? 0.85 : 0;
      masterGain.connect(ctx.destination);

      bgmGain = ctx.createGain();
      bgmGain.gain.value = 0.22;
      bgmGain.connect(masterGain);

      sfxGain = ctx.createGain();
      sfxGain.gain.value = 0.55;
      sfxGain.connect(masterGain);
    }
    if (ctx && ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    return ctx;
  }

  function playNote(freq, duration, type, targetGain, vol = 0.25, slideTo = null) {
    const c = ensureContext();
    if (!c || !enabled) return;
    const now = c.currentTime;
    const osc = c.createOscillator();
    const g = c.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (slideTo) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), now + duration);
    }
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(vol, now + 0.015);
    g.gain.exponentialRampToValueAtTime(0.001, now + duration);

    osc.connect(g);
    g.connect(targetGain);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  function playNoise(duration, filterFreq, targetGain, vol = 0.25) {
    const c = ensureContext();
    if (!c || !enabled) return;
    const bufferSize = Math.floor(c.sampleRate * duration);
    const buffer = c.createBuffer(1, bufferSize, c.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = Math.random() * 2 - 1;
    }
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
    noise.start(now);
    noise.stop(now + duration + 0.02);
  }

  // 다크 히어로 오케스트라 신스 BGM (D 단조 132 BPM, 16스텝 패턴)
  const BASS_LINE = [73.42, 73.42, 87.31, 73.42, 65.41, 65.41, 82.41, 65.41, 58.27, 58.27, 73.42, 58.27, 55.0, 65.41, 73.42, 82.41];
  const LEAD_LINE = [293.66, 0, 349.23, 329.63, 293.66, 0, 261.63, 293.66, 440.0, 0, 392.0, 349.23, 329.63, 0, 293.66, 0];

  function startBgm() {
    ensureContext();
    if (bgmInterval) return;
    step = 0;
    bgmInterval = setInterval(() => {
      if (!enabled || !ctx || ctx.state !== 'running') return;
      const idx = step % 16;
      // 묵직한 신스 베이스
      playNote(BASS_LINE[idx], 0.19, 'sawtooth', bgmGain, 0.24);
      // 킥 드럼 (4박자)
      if (idx % 4 === 0) {
        playNote(120, 0.14, 'sine', bgmGain, 0.45, 38);
      }
      // 스네어 / 하이햇
      if (idx % 4 === 2) {
        playNoise(0.09, 1800, bgmGain, 0.18);
      } else if (idx % 2 === 1) {
        playNoise(0.04, 5200, bgmGain, 0.06);
      }
      // 영웅적 브라스 리드 (2마디째부터)
      if (step >= 16 && LEAD_LINE[idx] > 0) {
        playNote(LEAD_LINE[idx], 0.24, 'triangle', bgmGain, 0.2);
      }
      step++;
    }, 225);
  }

  function stopBgm() {
    if (bgmInterval) {
      clearInterval(bgmInterval);
      bgmInterval = null;
    }
  }

  function setEnabled(val) {
    enabled = Boolean(val);
    if (masterGain && ctx) {
      masterGain.gain.setValueAtTime(enabled ? 0.85 : 0, ctx.currentTime);
    }
  }

  function playSfx(kind) {
    const c = ensureContext();
    if (!c || !enabled) return;
    switch (kind) {
      case 'thunder':
        playNoise(0.45, 420, sfxGain, 0.5);
        playNote(150, 0.38, 'sawtooth', sfxGain, 0.35, 38);
        break;
      case 'beam':
        playNote(820, 0.32, 'sawtooth', sfxGain, 0.24, 240);
        playNote(410, 0.32, 'square', sfxGain, 0.18, 120);
        break;
      case 'explosion':
        playNoise(0.32, 320, sfxGain, 0.42);
        playNote(110, 0.26, 'sawtooth', sfxGain, 0.3, 32);
        break;
      case 'slide':
        playNoise(0.16, 1400, sfxGain, 0.22);
        playNote(260, 0.14, 'triangle', sfxGain, 0.12, 120);
        break;
      case 'hit':
        playNote(220, 0.09, 'square', sfxGain, 0.16, 90);
        break;
      case 'shockwave':
        playNote(320, 0.28, 'sine', sfxGain, 0.32, 70);
        playNoise(0.22, 900, sfxGain, 0.22);
        break;
      case 'fanfare':
        playNote(523.25, 0.16, 'triangle', sfxGain, 0.28);
        setTimeout(() => playNote(659.25, 0.16, 'triangle', sfxGain, 0.28), 110);
        setTimeout(() => playNote(783.99, 0.35, 'triangle', sfxGain, 0.32), 220);
        break;
      case 'ui':
      default:
        playNote(540, 0.12, 'triangle', sfxGain, 0.18, 680);
        break;
    }
  }

  window.DoomAudio = {
    startBgm,
    stopBgm,
    setEnabled,
    playSfx,
    isEnabled: () => enabled
  };
})();
