// Sound, synthesized live with WebAudio: no audio files, no network, nothing to load.
// Every effect is a few oscillators or a burst of filtered noise, kept short and quiet.

export function createAudio() {
  let context = null;
  let muted = false;
  let lastThud = 0;
  let lastSnap = 0;

  function ensure() {
    if (context) return context;
    try {
      const AC = window.AudioContext ?? window.webkitAudioContext;
      if (!AC) return null;
      context = new AC();
    } catch {
      return null;
    }
    return context;
  }

  function noiseBuffer(ctx, seconds) {
    const buffer = ctx.createBuffer(1, Math.floor(ctx.sampleRate * seconds), ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1;
    return buffer;
  }

  function burst(filterFreq, duration, gainValue, type = 'lowpass') {
    if (muted) return;
    const ctx = ensure();
    if (!ctx) return;
    if (ctx.state === 'suspended') void ctx.resume();
    const source = ctx.createBufferSource();
    source.buffer = noiseBuffer(ctx, duration);
    const filter = ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = filterFreq;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(gainValue, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration);
    source.connect(filter).connect(gain).connect(ctx.destination);
    source.start();
    source.stop(ctx.currentTime + duration);
  }

  function tone(freq, duration, gainValue, type = 'sine', slideTo = null) {
    if (muted) return;
    const ctx = ensure();
    if (!ctx) return;
    if (ctx.state === 'suspended') void ctx.resume();
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, ctx.currentTime);
    if (slideTo !== null) osc.frequency.exponentialRampToValueAtTime(slideTo, ctx.currentTime + duration);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(gainValue, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration);
    osc.connect(gain).connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + duration);
  }

  return {
    get muted() { return muted; },
    toggleMute() { muted = !muted; return muted; },
    unlock() { ensure(); },
    click() { tone(660, 0.05, 0.08, 'square'); },
    thud() {
      const now = performance.now();
      if (now - lastThud < 90) return;
      lastThud = now;
      burst(220, 0.12, 0.22);
      tone(90, 0.12, 0.16, 'sine', 55);
    },
    snap() {
      const now = performance.now();
      if (now - lastSnap < 120) return;
      lastSnap = now;
      burst(1800, 0.09, 0.2, 'bandpass');
    },
    boom() {
      burst(140, 0.7, 0.5);
      tone(70, 0.6, 0.35, 'sine', 30);
    },
    ring() {
      tone(1245, 0.7, 0.16, 'sine');
      tone(1868, 0.5, 0.08, 'sine');
    },
    win() {
      tone(523, 0.16, 0.14, 'triangle');
      setTimeout(() => tone(659, 0.16, 0.14, 'triangle'), 140);
      setTimeout(() => tone(784, 0.3, 0.16, 'triangle'), 280);
    },
  };
}
