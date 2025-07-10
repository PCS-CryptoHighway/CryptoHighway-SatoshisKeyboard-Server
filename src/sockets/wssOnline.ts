import { WebSocketServer, WebSocket } from 'ws';
import logger from '../core/config/logger';
import { parse } from 'url';
import admin from '../core/config/firebase';

const clients = new Map<string, WebSocket>();

interface AuthedSocket extends WebSocket {
  uid?: string;
}

export function initWebSocketServer(wss: WebSocketServer) {
  wss.on('connection', async (ws, req) => {
    const { query } = parse(req.url!, true);
    const token = query.token as string;

    if (!token) {
      logger.warn('❌ Missing token');
      ws.close(4001, 'Missing token');
      return;
    }

    try {
      const decoded = await admin.auth().verifyIdToken(token);
      const uid = decoded.uid;
      const authedWs = ws as AuthedSocket;
      authedWs.uid = uid;

      logger.info(`✅ WebSocket connected: ${uid}`);
      clients.set(uid, authedWs);

      broadcastOnline();

      authedWs.on('message', msg => {
        logger.info(`[${uid}] → ${msg.toString()}`);
      });

      authedWs.on('close', () => {
        if (authedWs.uid) {
          clients.delete(authedWs.uid);
          broadcastOnline();
        }
      });
    } catch (err) {
      logger.warn(`❌ Invalid token`, { err });
      ws.close(4002, 'Invalid token');
    }
  });
}

function broadcastOnline() {
  const payload = JSON.stringify({
    type: 'onlineCount',
    count: clients.size,
  });
  clients.forEach(client => {
    if (client.readyState === WebSocket.OPEN) {
      client.send(payload);
    }
  });
}
