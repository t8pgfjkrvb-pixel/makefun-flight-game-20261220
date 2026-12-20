// audioSynth: every sound is synthesized — a puttering prop engine whose pitch
// follows the throttle, wind rush that grows with airspeed, a stall horn, and
// small chimes for rings and mail. No audio files, nothing to download.

export function createAudio() {
  let ctx = null, engine = null, engineGain = null, windGain = null, muted = false;
  function ensure() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return true; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    ctx = new AC();
    engine = ctx.createOscillator(); engine.type = 'sawtooth'; engine.frequency.value = 62;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 420;
    engineGain = ctx.createGain(); engineGain.gain.value = 0;
    engine.connect(lp).connect(engineGain).connect(ctx.destination); engine.start();
    const buf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    const noise = ctx.createBufferSource(); noise.buffer = buf; noise.loop = true;
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 900;
    windGain = ctx.createGain(); windGain.gain.value = 0;
    noise.connect(bp).connect(windGain).connect(ctx.destination); noise.start();
    return true;
  }
  function blip(freq, dur = 0.16, type = 'sine', vol = 0.16, when = 0) {
    if (!ctx || muted) return;
    const t = ctx.currentTime + when;
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.value = freq;
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g).connect(ctx.destination); o.start(t); o.stop(t + dur + 0.02);
  }
  return {
    start: ensure,
    get muted() { return muted; },
    toggleMute() { muted = !muted; if (engineGain) engineGain.gain.value = 0; if (windGain) windGain.gain.value = 0; return muted; },
    update(throttle, speed, flying) {
      if (!ctx || muted) return;
      const t = ctx.currentTime;
      engine.frequency.setTargetAtTime(48 + throttle * 58, t, 0.08);
      engineGain.gain.setTargetAtTime(flying ? 0.028 + throttle * 0.035 : 0, t, 0.1);
      windGain.gain.setTargetAtTime(flying ? Math.min(0.05, speed * 0.0007) : 0, t, 0.15);
    },
    ring() { blip(880, 0.18); blip(1318, 0.24, 'sine', 0.14, 0.09); },
    drop() { blip(520, 0.3, 'triangle', 0.12); },
    thud() { blip(74, 0.32, 'sine', 0.3); },
    horn() { blip(392, 0.14, 'square', 0.05); },
    stamp() { blip(196, 0.1, 'square', 0.1); blip(784, 0.2, 'sine', 0.12, 0.07); },
  };
}
