// audio.js — every sound is synthesized with WebAudio: no files, no network.
// A whistle, a boot on the ball, a save, and a crowd that roars when the net
// ripples. Silent until the first gesture, and silent again if audio fails.
export function createAudio() {
  let ctx = null;
  let crowdGain = null;
  let crowdNodes = null;

  function ensure() {
    if (ctx) return ctx;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
      // A low bed of crowd murmur that swells after a goal.
      const buffer = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1;
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.loop = true;
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 480;
      filter.Q.value = 0.6;
      crowdGain = ctx.createGain();
      crowdGain.gain.value = 0.0;
      source.connect(filter);
      filter.connect(crowdGain);
      crowdGain.connect(ctx.destination);
      source.start();
      crowdNodes = { filter };
    } catch {
      ctx = null;
    }
    return ctx;
  }

  function tone(freq, seconds, type, gainValue, when = 0) {
    const c = ensure();
    if (!c) return;
    try {
      const osc = c.createOscillator();
      const gain = c.createGain();
      osc.type = type;
      osc.frequency.value = freq;
      const t = c.currentTime + when;
      gain.gain.setValueAtTime(0, t);
      gain.gain.linearRampToValueAtTime(gainValue, t + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, t + seconds);
      osc.connect(gain);
      gain.connect(c.destination);
      osc.start(t);
      osc.stop(t + seconds + 0.05);
    } catch { /* sound is decoration, never a crash */ }
  }

  function noiseBurst(seconds, gainValue, freq) {
    const c = ensure();
    if (!c) return;
    try {
      const buffer = c.createBuffer(1, c.sampleRate * seconds, c.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < data.length; i += 1) {
        data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
      }
      const source = c.createBufferSource();
      source.buffer = buffer;
      const filter = c.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = freq;
      const gain = c.createGain();
      gain.gain.value = gainValue;
      source.connect(filter);
      filter.connect(gain);
      gain.connect(c.destination);
      source.start();
    } catch { /* sound is decoration, never a crash */ }
  }

  return {
    unlock() {
      const c = ensure();
      if (c && c.state === 'suspended') c.resume().catch(() => {});
    },
    click() {
      tone(660, 0.07, 'triangle', 0.12);
    },
    kick(power = 0.5) {
      noiseBurst(0.09, 0.25 + power * 0.3, 180);
      tone(120, 0.1, 'sine', 0.3);
    },
    bounce() {
      noiseBurst(0.05, 0.08, 320);
    },
    save() {
      noiseBurst(0.16, 0.2, 900);
      tone(300, 0.18, 'triangle', 0.12);
    },
    whistle(kind = 'start') {
      // Two blasts to start, three sharp ones for full time.
      const blasts = kind === 'fulltime' ? [0, 0.28, 0.56] : kind === 'goal' ? [0] : [0, 0.3];
      for (const at of blasts) {
        tone(2350, 0.22, 'square', 0.06, at);
        tone(2480, 0.22, 'square', 0.05, at);
      }
    },
    goalCheer() {
      noiseBurst(1.6, 0.5, 700);
      tone(523, 0.5, 'triangle', 0.1, 0.05);
      tone(659, 0.5, 'triangle', 0.1, 0.12);
      tone(784, 0.7, 'triangle', 0.12, 0.2);
      if (crowdGain && ctx) {
        crowdGain.gain.cancelScheduledValues(ctx.currentTime);
        crowdGain.gain.setValueAtTime(0.05, ctx.currentTime);
        crowdGain.gain.linearRampToValueAtTime(0.005, ctx.currentTime + 2.2);
      }
    },
  };
}
