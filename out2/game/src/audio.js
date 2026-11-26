// All sound is synthesised in code with Web Audio: no audio files, no network.
// The engine is a detuned sawtooth pair through a low-pass filter whose pitch
// and loudness follow throttle and speed; wind is filtered noise; rings, hits,
// touchdowns and warnings are short oscillator and noise gestures.

export function createAudio() {
  let context = null;
  let master = null;
  let engineOsc1 = null;
  let engineOsc2 = null;
  let engineFilter = null;
  let engineGain = null;
  let windSource = null;
  let windFilter = null;
  let windGain = null;
  let muted = false;

  function ensure() {
    if (context) return true;
    try {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (!AudioContext) return false;
      context = new AudioContext();
      master = context.createGain();
      master.gain.value = muted ? 0 : 0.5;
      master.connect(context.destination);
      // Engine: two detuned saws through a low-pass.
      engineOsc1 = context.createOscillator();
      engineOsc1.type = 'sawtooth';
      engineOsc1.frequency.value = 55;
      engineOsc2 = context.createOscillator();
      engineOsc2.type = 'sawtooth';
      engineOsc2.frequency.value = 55 * 1.007;
      engineFilter = context.createBiquadFilter();
      engineFilter.type = 'lowpass';
      engineFilter.frequency.value = 320;
      engineGain = context.createGain();
      engineGain.gain.value = 0;
      engineOsc1.connect(engineFilter);
      engineOsc2.connect(engineFilter);
      engineFilter.connect(engineGain);
      engineGain.connect(master);
      engineOsc1.start();
      engineOsc2.start();
      // Wind: a looping noise buffer through a band-pass.
      const length = context.sampleRate * 2;
      const buffer = context.createBuffer(1, length, context.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < length; i += 1) data[i] = Math.random() * 2 - 1;
      windSource = context.createBufferSource();
      windSource.buffer = buffer;
      windSource.loop = true;
      windFilter = context.createBiquadFilter();
      windFilter.type = 'bandpass';
      windFilter.frequency.value = 500;
      windFilter.Q.value = 0.6;
      windGain = context.createGain();
      windGain.gain.value = 0;
      windSource.connect(windFilter);
      windFilter.connect(windGain);
      windGain.connect(master);
      windSource.start();
      return true;
    } catch {
      return false;
    }
  }

  function tone(freq, at, dur, type, vol) {
    if (!context) return;
    const osc = context.createOscillator();
    osc.type = type;
    osc.frequency.value = freq;
    const gain = context.createGain();
    gain.gain.setValueAtTime(0, at);
    gain.gain.linearRampToValueAtTime(vol, at + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    osc.connect(gain);
    gain.connect(master);
    osc.start(at);
    osc.stop(at + dur + 0.05);
  }

  function noiseBurst(at, dur, vol, freq) {
    if (!context) return;
    const length = Math.floor(context.sampleRate * dur);
    const buffer = context.createBuffer(1, length, context.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / length);
    const source = context.createBufferSource();
    source.buffer = buffer;
    const filter = context.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = freq;
    const gain = context.createGain();
    gain.gain.value = vol;
    source.connect(filter);
    filter.connect(gain);
    gain.connect(master);
    source.start(at);
  }

  return {
    /** Call from a user gesture; resumes the context browsers suspend. */
    unlock() {
      if (ensure() && context.state === 'suspended') context.resume();
    },
    /** Continuous engine and wind, from throttle (0..1) and speed (knots). */
    setFlight(throttle, speed, flying) {
      if (!context) return;
      const t = context.currentTime;
      const base = 42 + throttle * 46 + speed * 0.12;
      engineOsc1.frequency.setTargetAtTime(base, t, 0.08);
      engineOsc2.frequency.setTargetAtTime(base * 1.007, t, 0.08);
      engineFilter.frequency.setTargetAtTime(240 + throttle * 900, t, 0.1);
      engineGain.gain.setTargetAtTime(flying ? 0.05 + throttle * 0.1 : 0.02, t, 0.1);
      windFilter.frequency.setTargetAtTime(300 + speed * 4, t, 0.1);
      windGain.gain.setTargetAtTime(flying ? Math.min(0.14, speed * 0.0006) : 0, t, 0.15);
    },
    ring() {
      if (!ensure()) return;
      const t = context.currentTime;
      tone(880, t, 0.18, 'sine', 0.22);
      tone(1318, t + 0.07, 0.25, 'sine', 0.2);
    },
    fuelRing() {
      if (!ensure()) return;
      const t = context.currentTime;
      tone(659, t, 0.15, 'sine', 0.2);
      tone(988, t + 0.06, 0.2, 'sine', 0.2);
      tone(1318, t + 0.12, 0.25, 'sine', 0.18);
    },
    crash() {
      if (!ensure()) return;
      const t = context.currentTime;
      noiseBurst(t, 0.5, 0.5, 500);
      tone(90, t, 0.5, 'sine', 0.4);
      tone(55, t + 0.1, 0.6, 'sine', 0.35);
    },
    touchdown() {
      if (!ensure()) return;
      const t = context.currentTime;
      [523, 659, 784, 1046].forEach((freq, i) => tone(freq, t + i * 0.09, 0.3, 'triangle', 0.2));
    },
    warning() {
      if (!ensure()) return;
      const t = context.currentTime;
      tone(440, t, 0.12, 'square', 0.1);
      tone(440, t + 0.18, 0.12, 'square', 0.1);
    },
    toggleMute() {
      muted = !muted;
      if (master) master.gain.value = muted ? 0 : 0.5;
      return muted;
    },
  };
}
