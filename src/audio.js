import { SOUND, STORAGE } from './config.js';

// Original synthesized effects. No audio files, music, or imported melodies.
export function createAudio() {
  let enabled = true;
  let suspended = false;
  let context = null;
  let master = null;
  let noiseBuffer = null;
  const voices = new Set();
  try { enabled = globalThis.localStorage.getItem(STORAGE.sound) !== 'off'; } catch {}

  function stopVoice(voice) {
    if (!voice) return;
    try { voice.source.stop(); } catch {}
    try { voice.source.disconnect(); voice.gain.disconnect(); } catch {}
    voices.delete(voice);
  }
  function silence() { for (const voice of [...voices]) stopVoice(voice); }
  function resumeContext() {
    if (context && context.state !== 'running' && context.state !== 'closed') {
      try { context.resume()?.catch(() => {}); } catch {}
    }
  }
  function unlock() {
    if (!enabled || suspended) return;
    try {
      const Audio = globalThis.AudioContext ?? globalThis.webkitAudioContext;
      if (!context && Audio) {
        context = new Audio();
        master = context.createGain();
        master.gain.value = SOUND.volume;
        master.connect(context.destination);
      }
      resumeContext();
    } catch { context = null; master = null; }
  }
  function voice(source, start, duration, volume) {
    while (voices.size >= SOUND.maxVoices) stopVoice(voices.values().next().value);
    const gain = context.createGain();
    gain.gain.setValueAtTime(0, start);
    gain.gain.linearRampToValueAtTime(volume, start + 0.008);
    gain.gain.linearRampToValueAtTime(volume * 0.6, start + duration * 0.55);
    gain.gain.linearRampToValueAtTime(0, start + duration);
    source.connect(gain); gain.connect(master);
    const entry = { source, gain };
    voices.add(entry);
    source.onended = () => {
      voices.delete(entry);
      try { source.disconnect(); gain.disconnect(); } catch {}
    };
    source.start(start); source.stop(start + duration);
  }
  function tone(frequency, endFrequency, delay, duration, volume = 0.12, type = 'square') {
    const start = context.currentTime + delay;
    const source = context.createOscillator();
    source.type = type;
    source.frequency.setValueAtTime(frequency, start);
    source.frequency.linearRampToValueAtTime(endFrequency, start + duration);
    voice(source, start, duration, volume);
  }
  function smash() {
    if (!noiseBuffer) {
      noiseBuffer = context.createBuffer(1, Math.ceil(context.sampleRate * 0.16), context.sampleRate);
      const samples = noiseBuffer.getChannelData(0);
      let bits = 0xace1;
      let value = 0;
      for (let i = 0; i < samples.length; i++) {
        if (i % 4 === 0) { bits = (bits >>> 1) ^ (-(bits & 1) & 0xb400); value = ((bits & 7) / 3.5 - 1); }
        samples[i] = value;
      }
    }
    const source = context.createBufferSource();
    source.buffer = noiseBuffer;
    voice(source, context.currentTime, 0.16, 0.2);
    tone(1500, 400, 0, 0.055, 0.035, 'triangle');
  }
  function notes(frequencies, spacing, duration, delay = 0, volume = 0.1) {
    frequencies.forEach((frequency, index) => tone(frequency, frequency, delay + index * spacing, duration, volume));
  }
  function play(type) {
    if (!enabled || suspended || !context || !master) return;
    try {
      if (type === 'windup') tone(260, 430, 0, 0.075, 0.07, 'triangle');
      else if (type === 'throw') tone(1100, 420, 0, 0.12, 0.065, 'triangle');
      else if (type === 'smash') smash();
      else if (type === 'hit') tone(185, 55, 0, 0.2, 0.18);
      else if (type === 'bonus') notes([659, 880, 1319], 0.07, 0.065);
      else if (type === 'goal') notes([523, 784, 1047, 784, 1047], 0.09, 0.08, 0, 0.11);
      else if (type === 'whistle') tone(1450, 1780, 0, 0.25, 0.14);
      else if (type === 'win') notes([523, 659, 784, 1047], 0.12, 0.14, 0.32, 0.12);
      else if (type === 'lose') notes([330, 262, 196, 98], 0.14, 0.16, 0.22, 0.12);
    } catch { /* Audio must never interrupt a match. */ }
  }
  return {
    get enabled() { return enabled; },
    unlock,
    play,
    whistle: () => play('whistle'),
    toggle() {
      enabled = !enabled;
      try { globalThis.localStorage.setItem(STORAGE.sound, enabled ? 'on' : 'off'); } catch {}
      if (enabled) unlock(); else silence();
      return enabled;
    },
    setSuspended(value) {
      suspended = Boolean(value);
      if (suspended) silence(); else if (enabled) resumeContext();
    },
  };
}
