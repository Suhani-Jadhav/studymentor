/* js/utils.js */

// --- UTILITY DOM HELPERS ---
export function $(selector) {
  return document.querySelector(selector);
}

export function $all(selector) {
  return document.querySelectorAll(selector);
}

export function formatTimeDigits(seconds) {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
}

export function formatDate(timestampOrDate) {
  const date = new Date(timestampOrDate);
  return date.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric'
  });
}

export function generateUUID() {
  return 'uuid-' + Math.random().toString(36).substr(2, 9) + '-' + Date.now().toString(36);
}

// --- NOTIFICATION MANAGER ---
export const notifications = {
  async requestPermission() {
    if (!('Notification' in window)) return 'unsupported';
    if (Notification.permission === 'granted') return 'granted';
    try {
      const permission = await Notification.requestPermission();
      return permission;
    } catch (e) {
      return Notification.permission;
    }
  },

  getPermissionStatus() {
    if (!('Notification' in window)) return 'unsupported';
    return Notification.permission;
  },

  send(title, body) {
    if (!('Notification' in window)) return;
    if (Notification.permission === 'granted') {
      try {
        new Notification(title, {
          body: body,
          icon: 'data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="%238a4bf3" width="64" height="64"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>'
        });
      } catch (e) {
        console.error('Failed to display browser notification', e);
      }
    }
  }
};

// --- WEB AUDIO API SYNTHESIZER ---
class SoundManager {
  constructor() {
    this.ctx = null;
    this.ambientSource = null;
    this.ambientGain = null;
    this.activeAmbient = 'none';
    this.ambientVolume = 0.5;
  }

  init() {
    if (!this.ctx) {
      this.ctx = new (window.AudioContext || window.webkitAudioContext)();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume();
    }
  }

  // Generate White Noise Buffer
  createNoiseBuffer() {
    this.init();
    const bufferSize = 2 * this.ctx.sampleRate;
    const noiseBuffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const output = noiseBuffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      output[i] = Math.random() * 2 - 1;
    }
    return noiseBuffer;
  }

  playAmbient(type, volume) {
    this.init();
    this.stopAmbient();
    this.activeAmbient = type;
    this.ambientVolume = volume;

    if (type === 'none') return;

    this.ambientGain = this.ctx.createGain();
    this.ambientGain.gain.setValueAtTime(volume, this.ctx.currentTime);
    this.ambientGain.connect(this.ctx.destination);

    if (type === 'white') {
      const source = this.ctx.createBufferSource();
      source.buffer = this.createNoiseBuffer();
      source.loop = true;

      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(1000, this.ctx.currentTime);

      source.connect(filter);
      filter.connect(this.ambientGain);
      source.start();
      this.ambientSource = source;
    }
    else if (type === 'rain') {
      const source = this.ctx.createBufferSource();
      source.buffer = this.createNoiseBuffer();
      source.loop = true;

      const bandpass = this.ctx.createBiquadFilter();
      bandpass.type = 'bandpass';
      bandpass.frequency.setValueAtTime(800, this.ctx.currentTime);
      bandpass.Q.setValueAtTime(1, this.ctx.currentTime);

      // Add a lowpass for base rumble
      const lowpass = this.ctx.createBiquadFilter();
      lowpass.type = 'lowpass';
      lowpass.frequency.setValueAtTime(300, this.ctx.currentTime);

      // Low frequency modulator to simulate rain intensity wind changes
      const osc = this.ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(0.2, this.ctx.currentTime); // 0.2Hz
      const oscGain = this.ctx.createGain();
      oscGain.gain.setValueAtTime(0.15, this.ctx.currentTime);

      osc.connect(oscGain);
      oscGain.connect(this.ambientGain.gain);
      osc.start();

      source.connect(bandpass);
      bandpass.connect(this.ambientGain);

      // Secondary low rumble
      const source2 = this.ctx.createBufferSource();
      source2.buffer = source.buffer;
      source2.loop = true;
      source2.connect(lowpass);
      lowpass.connect(this.ambientGain);

      source.start();
      source2.start();

      this.ambientSource = {
        stop: () => {
          source.stop();
          source2.stop();
          osc.stop();
        }
      };
    }
    else if (type === 'waves') {
      const source = this.ctx.createBufferSource();
      source.buffer = this.createNoiseBuffer();
      source.loop = true;

      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(350, this.ctx.currentTime);

      // Modulate waves amplitude (LFO)
      const lfo = this.ctx.createOscillator();
      lfo.type = 'sine';
      lfo.frequency.setValueAtTime(0.1, this.ctx.currentTime); // 10s wave cycles

      const lfoGain = this.ctx.createGain();
      lfoGain.gain.setValueAtTime(0.4, this.ctx.currentTime);

      const filterMod = this.ctx.createGain();
      filterMod.gain.setValueAtTime(200, this.ctx.currentTime);

      lfo.connect(lfoGain);
      lfo.connect(filterMod);
      filterMod.connect(filter.frequency); // Sweep filter frequency

      const customGain = this.ctx.createGain();
      customGain.gain.setValueAtTime(0.2, this.ctx.currentTime);
      lfoGain.connect(customGain.gain);

      source.connect(filter);
      filter.connect(customGain);
      customGain.connect(this.ambientGain);

      source.start();
      lfo.start();

      this.ambientSource = {
        stop: () => {
          source.stop();
          lfo.stop();
        }
      };
    }
    else if (type === 'lofi') {
      // Create a synthesized warm synth pad + vinyl crackle
      const notes = [130.81, 164.81, 196.00, 246.94]; // C3, E3, G3, B3 chord
      const oscillators = [];

      notes.forEach((freq, i) => {
        const osc = this.ctx.createOscillator();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, this.ctx.currentTime);

        // Subtle detune LFO for lofi chorus effect
        const vibrato = this.ctx.createOscillator();
        vibrato.frequency.setValueAtTime(4 + Math.random(), this.ctx.currentTime);
        const vibGain = this.ctx.createGain();
        vibGain.gain.setValueAtTime(1.5, this.ctx.currentTime);

        vibrato.connect(vibGain);
        vibGain.connect(osc.frequency);

        const filter = this.ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(400, this.ctx.currentTime);

        osc.connect(filter);
        filter.connect(this.ambientGain);

        osc.start();
        vibrato.start();

        oscillators.push(osc);
        oscillators.push(vibrato);
      });

      // Vinyl crackle (thin bandpassed impulses)
      const crackleSource = this.ctx.createBufferSource();
      const crackleBuffer = this.ctx.createBuffer(1, this.ctx.sampleRate * 2, this.ctx.sampleRate);
      const data = crackleBuffer.getChannelData(0);
      for (let i = 0; i < data.length; i++) {
        data[i] = Math.random() < 0.00015 ? (Math.random() * 2 - 1) : 0;
      }
      crackleSource.buffer = crackleBuffer;
      crackleSource.loop = true;

      const crackleFilter = this.ctx.createBiquadFilter();
      crackleFilter.type = 'highpass';
      crackleFilter.frequency.setValueAtTime(2000, this.ctx.currentTime);

      const crackleGain = this.ctx.createGain();
      crackleGain.gain.setValueAtTime(0.08, this.ctx.currentTime);

      crackleSource.connect(crackleFilter);
      crackleFilter.connect(crackleGain);
      crackleGain.connect(this.ambientGain);

      crackleSource.start();

      this.ambientSource = {
        stop: () => {
          oscillators.forEach(osc => osc.stop());
          crackleSource.stop();
        }
      };
    }
  }

  stopAmbient() {
    if (this.ambientSource) {
      try {
        this.ambientSource.stop();
      } catch (e) {}
      this.ambientSource = null;
    }
    this.activeAmbient = 'none';
  }

  setAmbientVolume(volume) {
    this.ambientVolume = volume;
    if (this.ambientGain) {
      this.ambientGain.gain.setValueAtTime(volume, this.ctx.currentTime);
    }
  }

  // Trigger synthesized audio alarm alerts
  playAlarm(type, volume = 0.8) {
    this.init();
    const now = this.ctx.currentTime;
    const alarmGain = this.ctx.createGain();
    alarmGain.gain.setValueAtTime(volume, now);
    alarmGain.connect(this.ctx.destination);

    if (type === 'chime') {
      // Gentle chime arpeggio: C5 - E5 - G5 - C6
      const freqs = [523.25, 659.25, 783.99, 1046.50];
      freqs.forEach((freq, idx) => {
        const osc = this.ctx.createOscillator();
        const gainNode = this.ctx.createGain();
        
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now + idx * 0.12);
        
        gainNode.gain.setValueAtTime(0, now);
        gainNode.gain.linearRampToValueAtTime(0.3, now + idx * 0.12 + 0.02);
        gainNode.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.12 + 1.2);
        
        osc.connect(gainNode);
        gainNode.connect(alarmGain);
        
        osc.start(now + idx * 0.12);
        osc.stop(now + idx * 0.12 + 1.3);
      });
    } 
    else if (type === 'alarm') {
      // High frequency digital beeps
      const osc = this.ctx.createOscillator();
      const gainNode = this.ctx.createGain();
      
      osc.type = 'square';
      osc.frequency.setValueAtTime(880, now);
      
      // Repeated beep beeps
      gainNode.gain.setValueAtTime(0, now);
      for (let i = 0; i < 4; i++) {
        const t = now + i * 0.4;
        gainNode.gain.setValueAtTime(0.3, t);
        gainNode.gain.setValueAtTime(0, t + 0.18);
      }
      
      osc.connect(gainNode);
      gainNode.connect(alarmGain);
      
      osc.start(now);
      osc.stop(now + 1.8);
    } 
    else if (type === 'bell') {
      // Deep resonant bell sound with harmonics
      const osc = this.ctx.createOscillator();
      const osc2 = this.ctx.createOscillator(); // 1st overtone
      const osc3 = this.ctx.createOscillator(); // 2nd overtone
      const gainNode = this.ctx.createGain();
      
      osc.type = 'sine';
      osc.frequency.setValueAtTime(220, now); // A3
      
      osc2.type = 'sine';
      osc2.frequency.setValueAtTime(440 * 1.02, now); // detuned octave
      
      osc3.type = 'sine';
      osc3.frequency.setValueAtTime(659.25 * 0.99, now); // detuned fifth
      
      gainNode.gain.setValueAtTime(0.4, now);
      gainNode.gain.exponentialRampToValueAtTime(0.0001, now + 3.0);
      
      osc.connect(gainNode);
      osc2.connect(gainNode);
      osc3.connect(gainNode);
      gainNode.connect(alarmGain);
      
      osc.start(now);
      osc2.start(now);
      osc3.start(now);
      
      osc.stop(now + 3.1);
      osc2.stop(now + 3.1);
      osc3.stop(now + 3.1);
    }
  }
}

export const sounds = new SoundManager();
