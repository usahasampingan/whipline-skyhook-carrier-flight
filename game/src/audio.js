// audio.js — procedural WebAudio: engine hum, latch clunk, surge whoosh,
// checklist blip, stall buffet rattle. No audio files, starts on first key.
// step/check surface: createAudio(), setEngine(), playCue().
export const CUES = { latch: [180, 0.09, 'square'], release: [720, 0.22, 'sawtooth'],
  blip: [880, 0.07, 'sine'], warn: [440, 0.16, 'square'], trap: [120, 0.3, 'triangle'],
  drop: [520, 0.18, 'sine'], ring: [1180, 0.12, 'sine'] };

export function createAudio() {
  let ctx = null, engine = null, engineGain = null, muted = false;
  function ensure() {
    if (ctx) return true;
    try {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
      engine = ctx.createOscillator(); engine.type = 'sawtooth'; engine.frequency.value = 62;
      const filter = ctx.createBiquadFilter(); filter.type = 'lowpass'; filter.frequency.value = 420;
      engineGain = ctx.createGain(); engineGain.gain.value = 0;
      engine.connect(filter).connect(engineGain).connect(ctx.destination);
      engine.start();
    } catch { return false; }
    return true;
  }
  return {
    unlock() { if (ensure() && ctx.state === 'suspended') ctx.resume(); },
    toggleMute() { muted = !muted; if (engineGain) engineGain.gain.value = 0; return muted; },
    get muted() { return muted; },
    setEngine(throttle, speedKt, buffet) {
      if (!ctx || muted) return;
      engine.frequency.value = 48 + throttle * 74 + speedKt * 0.05 + buffet * Math.sin(performance.now() / 28) * 7;
      engineGain.gain.value = 0.016 + throttle * 0.03;
    },
    playCue(name) {
      if (!ensure() || muted || !CUES[name]) return;
      const [freq, dur, type] = CUES[name];
      const osc = ctx.createOscillator(), gain = ctx.createGain();
      osc.type = type; osc.frequency.setValueAtTime(freq, ctx.currentTime);
      if (name === 'release') osc.frequency.exponentialRampToValueAtTime(freq * 2.4, ctx.currentTime + dur);
      gain.gain.setValueAtTime(0.09, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + dur);
      osc.connect(gain).connect(ctx.destination); osc.start(); osc.stop(ctx.currentTime + dur);
    },
  };
}
