export class BmtMatchmaker {
  constructor(state, env) {
    this.state = state;
    this.queue = [];
    this.rooms = new Map();
    this.matches = new Map();
  }

  safeSend(ws, obj) {
    try { ws.send(JSON.stringify(obj)); } catch (_) {}
  }

  cleanupSocket(ws) {
    this.queue = this.queue.filter(item => item.ws !== ws);
    for (const [code, room] of this.rooms.entries()) {
      if (room.p1 && room.p1.ws === ws) this.rooms.delete(code);
    }
    const match = this.matches.get(ws);
    if (match) {
      this.matches.delete(ws);
      if (match.peer) {
        this.matches.delete(match.peer);
        this.safeSend(match.peer, { type: 'opponent_left' });
      }
    }
  }

  pairPlayers(p1, p2, targetPoints, roomId) {
    this.matches.set(p1.ws, { peer: p2.ws, roomId, side: 1 });
    this.matches.set(p2.ws, { peer: p1.ws, roomId, side: 2 });
    const pts = targetPoints || 11;
    this.safeSend(p1.ws, { type: 'matched', side: 1, roomId, opponent: p2.name, targetPoints: pts });
    this.safeSend(p2.ws, { type: 'matched', side: 2, roomId, opponent: p1.name, targetPoints: pts });
  }

  async fetch(request) {
    const url = new URL(request.url);
    const cors = {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type'
    };

    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });

    if (url.pathname === '/stats') {
      return new Response(JSON.stringify({
        ok: true,
        waiting: this.queue.length,
        activeMatches: Math.floor(this.matches.size / 2),
        openRooms: this.rooms.size
      }), { headers: { ...cors, 'Content-Type': 'application/json' } });
    }

    if (request.headers.get('Upgrade') !== 'websocket') {
      return new Response(JSON.stringify({ service: 'wusper-bmt-pvp', status: 'online' }), {
        headers: { ...cors, 'Content-Type': 'application/json' }
      });
    }

    const pair = new WebSocketPair();
    const [client, server] = Object.values(pair);
    server.accept();

    const mode = url.searchParams.get('mode') || 'quick';
    const rawCode = (url.searchParams.get('code') || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
    const name = (url.searchParams.get('name') || 'PLAYER').slice(0, 14);
    const targetPoints = parseInt(url.searchParams.get('points') || '11', 10) === 21 ? 21 : 11;
    const playerObj = { ws: server, name, targetPoints };

    if (mode === 'room' && rawCode) {
      const existing = this.rooms.get(rawCode);
      if (existing && existing.p1 && existing.p1.ws !== server) {
        this.rooms.delete(rawCode);
        this.pairPlayers(existing.p1, playerObj, existing.targetPoints, rawCode);
      } else {
        this.rooms.set(rawCode, { p1: playerObj, targetPoints });
        this.safeSend(server, { type: 'waiting', mode: 'room', code: rawCode });
      }
    } else {
      let opponent = null;
      while (this.queue.length > 0) {
        const candidate = this.queue.shift();
        if (candidate.ws !== server && candidate.ws.readyState === 1) {
          opponent = candidate;
          break;
        }
      }
      if (opponent) {
        const roomId = 'Q' + Math.random().toString(36).slice(2, 6).toUpperCase();
        this.pairPlayers(opponent, playerObj, opponent.targetPoints, roomId);
      } else {
        this.queue.push(playerObj);
        this.safeSend(server, { type: 'waiting', mode: 'quick', queueSize: this.queue.length });
      }
    }

    server.addEventListener('message', evt => {
      let msg;
      try { msg = JSON.parse(evt.data); } catch (_) { return; }
      if (msg.type === 'ping') { this.safeSend(server, { type: 'pong', t: msg.t }); return; }
      const match = this.matches.get(server);
      if (match && match.peer) this.safeSend(match.peer, msg);
    });

    server.addEventListener('close', () => this.cleanupSocket(server));
    server.addEventListener('error', () => this.cleanupSocket(server));

    return new Response(null, { status: 101, webSocket: client });
  }
}

export default {
  async fetch(request, env) {
    const id = env.BMT_MATCHMAKER.idFromName('global-matchmaker-v1');
    const stub = env.BMT_MATCHMAKER.get(id);
    return stub.fetch(request);
  }
};
