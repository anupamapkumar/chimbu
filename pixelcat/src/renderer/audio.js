(function (g) {
  const PC = (g.PC = g.PC || {});
  const BASE = '../../assets/sounds/';
  const NAMES = ['meow1','meow2','meow3','purr','step','bell','munch','pop','chirp'];
  const A = (PC.audio = {
    ctx: null, buf: {}, enabled: true, volume: 0.6, purrNode: null, gain: null, last: {},
    async init() {
      const AC = g.AudioContext || g.webkitAudioContext; if (!AC) return;
      this.ctx = new AC(); this.gain = this.ctx.createGain(); this.gain.connect(this.ctx.destination);
      await Promise.all(NAMES.map(async (n) => {
        try { const r = await fetch(BASE + n + '.wav'); this.buf[n] = await this.ctx.decodeAudioData(await r.arrayBuffer()); } catch (_) {}
      }));
      this.setVolume(this.volume);
    },
    setVolume(v) { this.volume = v; if (this.gain) this.gain.gain.value = this.enabled ? v : 0; },
    setEnabled(e) { this.enabled = e; this.setVolume(this.volume); if (!e) this.stopPurr(); },
    resume() { if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume().catch(() => {}); },
    play(n, { rate = 1, vol = 1, minGap = 0.05 } = {}) {
      if (!this.ctx || !this.enabled || !this.buf[n]) return;
      const now = this.ctx.currentTime; if (now - (this.last[n] || -9) < minGap) return; this.last[n] = now;
      const s = this.ctx.createBufferSource(); s.buffer = this.buf[n]; s.playbackRate.value = rate;
      const gn = this.ctx.createGain(); gn.gain.value = vol; s.connect(gn); gn.connect(this.gain); s.start();
    },
    meow() { this.play(PC.pick(['meow1', 'meow2', 'meow3']), { rate: PC.rand(0.92, 1.1), minGap: 0.5 }); },
    startPurr() {
      if (!this.ctx || !this.enabled || !this.buf.purr || this.purrNode) return;
      const s = this.ctx.createBufferSource(); s.buffer = this.buf.purr; s.loop = true;
      const gn = this.ctx.createGain(); gn.gain.value = 0; gn.gain.linearRampToValueAtTime(0.9, this.ctx.currentTime + 0.3);
      s.connect(gn); gn.connect(this.gain); s.start(); this.purrNode = { s, gn };
    },
    stopPurr() {
      const p = this.purrNode; if (!p) return; this.purrNode = null;
      try { p.gn.gain.cancelScheduledValues(this.ctx.currentTime); p.gn.gain.setValueAtTime(p.gn.gain.value, this.ctx.currentTime); p.gn.gain.linearRampToValueAtTime(0, this.ctx.currentTime + 0.4); p.s.stop(this.ctx.currentTime + 0.45); } catch (_) {}
    },
  });
})(typeof window !== 'undefined' ? window : globalThis);
