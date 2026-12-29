/**
 * sound.js — ambiente sintetizado (viento, aves y agua). Sin archivos de audio.
 * Arranca apagado: solo suena si el visitante lo pide (gesto de usuario).
 */
export function createSound() {
  let ctx = null;
  let waterGain = null;
  let timer = 0;

  function noise(seconds) {
    const buffer = ctx.createBuffer(1, ctx.sampleRate * seconds, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < data.length; i++) {
      last = (last + (Math.random() * 2 - 1) * 0.08) * 0.985;
      data[i] = last + (Math.random() * 2 - 1) * 0.12;
    }
    // El final se funde con el principio para que el bucle no haga "clic".
    const fade = Math.floor(ctx.sampleRate * 0.05);
    for (let i = 0; i < fade; i++) {
      const k = i / fade;
      data[data.length - fade + i] = data[data.length - fade + i] * (1 - k) + data[i] * k;
    }
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    source.loopStart = fade / ctx.sampleRate;
    source.loopEnd = buffer.duration;
    return source;
  }

  function layer(type, frequency, volume) {
    const source = noise(3);
    const filter = ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = frequency;
    const gain = ctx.createGain();
    gain.gain.value = volume;
    source.connect(filter).connect(gain).connect(ctx.destination);
    source.start();
    return gain;
  }

  function chirp() {
    const notes = 2 + Math.floor(Math.random() * 4);
    const pitch = 2200 + Math.random() * 1600;
    for (let i = 0; i < notes; i++) {
      const at = ctx.currentTime + i * 0.13;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.frequency.setValueAtTime(pitch, at);
      osc.frequency.exponentialRampToValueAtTime(pitch * 1.35, at + 0.07);
      gain.gain.setValueAtTime(0, at);
      gain.gain.linearRampToValueAtTime(0.035, at + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.11);
      osc.connect(gain).connect(ctx.destination);
      osc.start(at);
      osc.stop(at + 0.12);
    }
    timer = setTimeout(chirp, 900 + Math.random() * 3200);
  }

  return {
    start(withWater) {
      if (ctx) return;
      ctx = new (window.AudioContext || window.webkitAudioContext)();
      layer('lowpass', 380, 0.35);
      waterGain = layer('bandpass', 1500, 0);
      this.water(withWater);
      chirp();
    },
    water(on) {
      if (waterGain) waterGain.gain.setTargetAtTime(on ? 0.5 : 0, ctx.currentTime, 0.25);
    },
    stop() {
      clearTimeout(timer);
      if (ctx) ctx.close();
      ctx = waterGain = null;
    },
    get playing() { return Boolean(ctx); },
  };
}
