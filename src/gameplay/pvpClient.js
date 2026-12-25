import { PVP_CONFIG } from '../config/constants.js';

export function createPvpClient(callbacks) {
  let ws = null;

  async function fetchStats() {
    const res = await fetch(`${PVP_CONFIG.HTTP}/stats`);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return res.json();
  }

  function close() {
    if (ws) {
      try { ws.close(); } catch { /* ignore */ }
      ws = null;
    }
  }

  function send(payload) {
    if (ws && ws.readyState === 1) {
      try { ws.send(JSON.stringify(payload)); } catch { /* ignore */ }
    }
  }

  function connect(mode, roomCode, name, targetPoints) {
    close();
    const safeCode = (roomCode || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
    const safeName = (name || 'PLAYER').trim().slice(0, 12) || 'PLAYER';
    const url = `${PVP_CONFIG.WS}?mode=${encodeURIComponent(mode)}&code=${encodeURIComponent(safeCode)}&name=${encodeURIComponent(safeName)}&points=${targetPoints}`;

    ws = new WebSocket(url);
    ws.onopen = () => callbacks.onOpen?.(mode, safeCode);
    ws.onmessage = evt => {
      try {
        const msg = JSON.parse(evt.data);
        callbacks.onMessage?.(msg);
      } catch {
        // ignore malformed frame
      }
    };
    ws.onerror = () => callbacks.onError?.();
    ws.onclose = () => callbacks.onClose?.();
    return safeCode;
  }

  return { fetchStats, connect, send, close, isOpen: () => !!(ws && ws.readyState === 1) };
}
