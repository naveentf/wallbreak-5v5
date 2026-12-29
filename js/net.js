// Online rooms. The host's browser runs the match; friends connect straight to it with a short code.
// PeerJS only introduces the browsers to each other. BroadcastChannel ("?local") joins tabs of one browser, for testing.
const NET_PREFIX = 'wallbreak5v5-';
const Net = {
  mode: 'solo', conns: new Map(), me: 'host', on: null, seen: new Map(),
  // a quiet signal every two seconds, so a closed tab or dropped line is noticed quickly
  beat() { const now = performance.now(); if (this.mode === 'host') { for (const id of [...this.conns.keys()]) { if (now - (this.seen.get(id) || now) > 12000) { this.conns.get(id).close(); this.drop(id); } } this.all({ k: 1 }); } else if (this.mode === 'client' && this.up) { this.toHost({ k: 1 }); if (this.seen.has('host') && now - this.seen.get('host') > 12000) { this.seen.delete('host'); this.on.lost(); } } },
  heard(id) { this.seen.set(id, performance.now()); },
  code() { const s = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; let r = ''; const v = crypto.getRandomValues(new Uint32Array(5)); for (const x of v) r += s[x % s.length]; return r; },
  opts() { const q = new URLSearchParams(location.search).get('peer'); if (q && /^(localhost|127\.0\.0\.1):\d+$/.test(q)) { const [h, p] = q.split(':'); return { host: h, port: +p, path: '/', secure: false, config: { iceServers: [] } }; } return { debug: 0 }; },
  local() { return new URLSearchParams(location.search).has('local'); },
  host(cb) { // cb(err, code)
    this.close(); this.mode = 'host'; this.me = 'host'; let tries = 0; const go = () => {
      const code = this.code(); this.roomCode = code; if (this.local()) { const bc = this.bc = new BroadcastChannel(NET_PREFIX + code); bc.onmessage = e => { const m = e.data; if (m.to !== 'host') return; if (m.hi) { this.conns.set(m.from, { send: d => bc.postMessage({ to: m.from, d }), close() { } }); this.heard(m.from); this.on.join(m.from); return; } this.heard(m.from); if (m.bye) return this.drop(m.from); this.on.msg(m.from, m.d); }; cb(null, code); return; }
      if (!window.Peer) return cb('This page could not load online play.'); let done = false; const p = this.peer = new Peer(NET_PREFIX + code, this.opts()); const to = setTimeout(() => { if (!done) { done = true; p.destroy(); cb('The room service did not answer. Check your connection and try again.'); } }, 15000);
      p.on('open', () => { if (done) return; done = true; clearTimeout(to); cb(null, code); }); p.on('connection', c => { c.on('open', () => { this.conns.set(c.peer, { send: d => c.open && c.send(d), close: () => c.close(), c }); this.heard(c.peer); this.on.join(c.peer); }); c.on('data', d => { if (this.conns.has(c.peer)) { this.heard(c.peer); this.on.msg(c.peer, d); } }); c.on('close', () => this.drop(c.peer)); c.on('error', () => this.drop(c.peer)); this.watch(c, () => this.drop(c.peer)); });
      p.on('disconnected', () => { if (this.peer === p && !p.destroyed) setTimeout(() => { try { p.reconnect(); } catch { } }, 1500); }); p.on('error', e => { if (e.type === 'unavailable-id' && tries++ < 4) { clearTimeout(to); p.destroy(); go(); } else if (!done) { done = true; clearTimeout(to); cb('Could not open a room (' + e.type + ').'); } });
    }; go();
  },
  watch(c, lost) { setTimeout(() => { const pc = c.peerConnection; if (pc) pc.addEventListener('connectionstatechange', () => { if (/failed|closed/.test(pc.connectionState)) lost(); }); }, 0); },
  join(code, cb) {
    this.close(); this.mode = 'client'; code = code.trim().toUpperCase(); this.roomCode = code; let done = false; const fin = e => { if (!done) { done = true; clearTimeout(to); cb(e); } }; const to = setTimeout(() => { fin('No answer from that room. Check the code, or the network may be blocking direct connections.'); this.close(); }, 16000);
    if (this.local()) { this.me = 'c' + Math.random().toString(36).slice(2, 9); const bc = this.bc = new BroadcastChannel(NET_PREFIX + code); this.up = d => bc.postMessage({ to: 'host', from: this.me, d }); bc.onmessage = e => { if (e.data.to === this.me) { fin(null); this.heard('host'); this.on.msg('host', e.data.d); } }; bc.postMessage({ to: 'host', from: this.me, hi: 1 }); addEventListener('pagehide', () => bc.postMessage({ to: 'host', from: this.me, bye: 1 })); return; }
    if (!window.Peer) return fin('This page could not load online play.'); const p = this.peer = new Peer(this.opts()); p.on('open', id => { this.me = id; const c = p.connect(NET_PREFIX + code, { reliable: true }); this.up = d => c.open && c.send(d); const lost = () => { if (done) this.on.lost(); else fin('Could not connect to that room.'); }; c.on('open', () => fin(null)); c.on('data', d => { this.heard('host'); this.on.msg('host', d); }); c.on('close', lost); c.on('error', lost); this.watch(c, lost); }); p.on('error', e => fin(e.type === 'peer-unavailable' ? 'No room with that code. Ask your friend to check it.' : 'Could not connect (' + e.type + ').'));
  },
  drop(id) { if (this.conns.delete(id)) this.on.leave(id); },
  all(d) { for (const c of this.conns.values()) c.send(d); }, to(id, d) { const c = this.conns.get(id); if (c) c.send(d); }, toHost(d) { this.up && this.up(d); },
  close() { if (this.peer) { const p = this.peer; this.peer = null; p.destroy(); } if (this.bc) { if (this.mode === 'client') this.bc.postMessage({ to: 'host', from: this.me, bye: 1 }); this.bc.close(); this.bc = null; } this.conns.clear(); this.seen.clear(); this.up = null; this.mode = 'solo'; this.me = 'host'; }
};
setInterval(() => Net.beat(), 2000);
