
/**
 * LiveChat Pro - Node backend (Express + WebSocket)
 * - Serves static files
 * - Rooms, chat, presence
 * - WebRTC signaling (offer/answer/candidates)
 * - NOT production-ready (in-memory store)
 */
const express = require('express');
const path = require('path');
const { WebSocketServer } = require('ws');
const { v4: uuidv4 } = require('uuid');

const app = express();
const PORT = process.env.PORT || 8080;

app.use(express.json({ limit: '2mb' }));
app.use(express.urlencoded({ extended: true }));

app.use(express.static(path.join(__dirname, 'public'), {
  setHeaders: (res, filePath) => {
    if (filePath.endsWith('sw.js')) {
      res.set('Service-Worker-Allowed', '/');
    }
  }
}));

// Minimal healthcheck
app.get('/health', (_, res) => res.json({ ok: true }));

const server = app.listen(PORT, () => {
  console.log(`LiveChat Pro running on http://localhost:${PORT}`);
});

// --- WebSocket (chat + signaling) ---
const wss = new WebSocketServer({ server });

/** In-memory rooms:
 * rooms = {
 *   roomId: {
 *     users: Map<clientId, {name, ws}>,
 *     password?: string
 *   }
 * }
 */
const rooms = new Map();

function broadcast(roomId, data, excludeId = null) {
  const room = rooms.get(roomId);
  if (!room) return;
  for (const [cid, info] of room.users.entries()) {
    if (cid === excludeId) continue;
    try { info.ws.send(JSON.stringify(data)); } catch {}
  }
}

function safeParse(msg) {
  try { return JSON.parse(msg); } catch (e) { return {}; }
}

wss.on('connection', (ws) => {
  const clientId = uuidv4();
  let joinedRoom = null;

  ws.on('message', (message) => {
    const data = safeParse(message);
    const type = data.type;

    if (type === 'join') {
      const { roomId, name, password } = data;
      if (!rooms.has(roomId)) {
        rooms.set(roomId, { users: new Map(), password: password || null });
      } else {
        const room = rooms.get(roomId);
        if (room.password && room.password !== (password || null)) {
          ws.send(JSON.stringify({ type: 'error', message: 'Invalid room password' }));
          return;
        }
      }
      joinedRoom = roomId;
      rooms.get(roomId).users.set(clientId, { name: name || 'Guest', ws });
      // Notify others
      broadcast(roomId, { type: 'presence', action: 'join', clientId, name }, clientId);
      // Send roster + count
      const roster = Array.from(rooms.get(roomId).users.entries()).map(([id, info]) => ({ id, name: info.name }));
      ws.send(JSON.stringify({ type: 'welcome', clientId, roster }));
      broadcast(roomId, { type: 'count', count: rooms.get(roomId).users.size });
      return;
    }

    if (!joinedRoom) {
      ws.send(JSON.stringify({ type: 'error', message: 'Join a room first' }));
      return;
    }

    switch (type) {
      case 'chat':
        broadcast(joinedRoom, { type: 'chat', from: clientId, name: data.name, text: data.text, ts: Date.now() });
        break;
      case 'reaction':
        broadcast(joinedRoom, { type: 'reaction', from: clientId, emoji: data.emoji });
        break;
      // WebRTC signaling
      case 'signal-offer':
      case 'signal-answer':
      case 'signal-candidate':
        // Forward to target
        const targetId = data.to;
        const room = rooms.get(joinedRoom);
        if (!room) return;
        const target = room.users.get(targetId);
        if (target) {
          target.ws.send(JSON.stringify({ ...data, from: clientId }));
        }
        break;
      // Simple badges demo
      case 'badge':
        broadcast(joinedRoom, { type: 'badge', from: clientId, badge: data.badge });
        break;
      default:
        ws.send(JSON.stringify({ type: 'error', message: 'Unknown type' }));
    }
  });

  ws.on('close', () => {
    if (joinedRoom && rooms.has(joinedRoom)) {
      const room = rooms.get(joinedRoom);
      room.users.delete(clientId);
      broadcast(joinedRoom, { type: 'presence', action: 'leave', clientId });
      broadcast(joinedRoom, { type: 'count', count: room.users.size });
      if (room.users.size === 0) {
        rooms.delete(joinedRoom);
      }
    }
  });
});
