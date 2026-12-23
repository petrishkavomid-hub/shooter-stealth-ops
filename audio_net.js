export class SoundFX {
  constructor() { this.ctx = null; }
  init() { if (!this.ctx) this.ctx = new (window.AudioContext || window.webkitAudioContext)(); }
  tone(type, f1, f2, dur, vol = 0.3) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime, o = this.ctx.createOscillator(), g = this.ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(f1, t); o.frequency.exponentialRampToValueAtTime(f2, t + dur);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g); g.connect(this.ctx.destination); o.start(t); o.stop(t + dur + 0.02);
  }
  shot(k) { this.tone(k === 'dlq' ? 'sawtooth' : 'triangle', k === 'dlq' ? 180 : 280, 35, k === 'dlq' ? 0.28 : 0.12, 0.32); }
  hit(kill) { this.tone('sine', kill ? 900 : 1250, kill ? 400 : 800, 0.08, 0.25); }
  reload() { this.tone('square', 440, 660, 0.22, 0.12); }
  boom() { this.tone('sawtooth', 110, 18, 0.6, 0.5); }
}

export class NetManager {
  constructor(callbacks) {
    this.peer = null;
    this.conns = [];
    this.cb = callbacks;
  }
  init(host, tid = '') {
    this.peer = new Peer(host ? 'ops-' + Math.random().toString(36).substring(2, 7) : undefined);
    this.peer.on('open', id => {
      if (host) this.cb.onHostReady(id);
      else this.setupConn(this.peer.connect(tid.trim()));
    });
    this.peer.on('connection', c => this.setupConn(c));
  }
  setupConn(c) {
    c.on('open', () => {
      this.conns.push(c);
      this.cb.onConnected(this.conns.length + 1, c);
    });
    c.on('data', d => this.cb.onData(c.peer, d, c));
  }
  broadcast(payload) {
    this.conns.forEach(c => { if (c.open) c.send(payload); });
  }
}
