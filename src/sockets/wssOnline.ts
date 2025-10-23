import { WebSocketServer, WebSocket } from 'ws';
import logger from '../core/config/logger';
import { parse } from 'url';
import admin from '../core/config/firebase';
import { publisher, subscriber } from '../core/config/redis';
import { Position, PositionCloseReason } from '@prisma/client';
import { closePosition } from '../features/leverage/position/position.service';

const POSITION_CHANGE_CHANNEL = 'positions:change';
const PNL_UPDATE_CHANNEL = 'pnl:updates';

interface ClientInfo {
  ws: AuthedSocket;
  userId: string;
}
const clients = new Map<string, ClientInfo>();

const REDIS_ONLINE_SET = 'ws:online_users';
const REDIS_WATCH_PREFIX = 'ws:watch:';

interface AuthedSocket extends WebSocket {
  uid?: string;
  subscriptions?: Set<'presence' | 'pnl'>;
  watchPositions?: Set<string>;
}

export function initWebSocketServer(wss: WebSocketServer) {
  logger.info('WS init: starting Online/Positions server');

  wss.on('connection', async (ws: AuthedSocket, req) => {
    const { query } = parse(req.url!, true);
    const token = query.token as string;
    if (!token) {
      try {
        ws.close(1008, 'Missing token');
      } catch {}
      return;
    }
    let userId: string;
    try {
      const decoded = await admin.auth().verifyIdToken(token);
      userId = decoded.uid;
      ws.uid = userId;
      ws.subscriptions = new Set();
      ws.watchPositions = new Set();
    } catch (err) {
      logger.warn('WS auth failed');
      try {
        ws.close(1008, 'Auth failed');
      } catch {}
      return;
    }

    try {
      await publisher.sAdd(REDIS_ONLINE_SET, userId);
      const onlineCheck = await publisher.sIsMember(REDIS_ONLINE_SET, userId);
      logger.debug(`[WS] online set add: user=${userId} -> now=${onlineCheck}`);
    } catch {}

    logger.info(`WS connected: ${userId}`);
    clients.set(userId, { ws, userId });

    broadcastOnlineCount();

    ws.on('message', buf => {
      // gürültüyü azalt: sadece debug
      logger.debug(`WS msg from ${userId}: ${buf}B`);
      handleClientMessage(ws, userId, buf.toString());
    });

    ws.on('close', async () => {
      clients.delete(userId);
      logger.info(`WS disconnected: ${userId}`);
      try {
        await publisher.sRem(REDIS_ONLINE_SET, userId);
      } catch {}
      try {
        await publisher.del(`${REDIS_WATCH_PREFIX}${userId}`);
      } catch {}
      try {
        await publisher.sRem('ws:subs:pnl', userId);
      } catch {}
      broadcastOnlineCount();
    });

    ws.on('error', err => {
      logger.error(`WS error (${userId}): ${String(err)}`);
    });
  });
}

async function handleClientMessage(ws: AuthedSocket, userId: string, messageString: string) {
  try {
    const message = JSON.parse(messageString);

    switch (message.type) {
      case 'subscribe': {
        const topics = Array.isArray(message.payload?.topics) ? message.payload.topics : [];
        for (const t of topics) {
          if (t === 'presence' || t === 'pnl') ws.subscriptions!.add(t);
        }
        if (topics.includes('pnl')) {
          await publisher.sAdd('ws:subs:pnl', userId);
          const subCheck = await publisher.sIsMember('ws:subs:pnl', userId);
          logger.debug(`[WS] pnl sub add: user=${userId} -> now=${subCheck}`);
        }

        const positionIds = Array.isArray(message.payload?.positionIds)
          ? message.payload.positionIds
          : [];

        // Yerel cache (WS tarafı hızlı filtre için)
        if (ws.subscriptions!.has('pnl')) {
          ws.watchPositions = new Set(positionIds);
          // Redis global watch set
          const key = `${REDIS_WATCH_PREFIX}${userId}`;
          try {
            await publisher.del(key);
            if (positionIds.length > 0) {
              await publisher.sAdd(key, positionIds);
            }
          } catch {}
        }

        if (ws.subscriptions!.has('presence')) {
          sendToClient(userId, { type: 'onlineCount', payload: { count: clients.size } });
        }

        logger.debug(
          `WS subscribe ${userId}: topics=${Array.from(ws.subscriptions!).join(',')} watch=${ws.watchPositions?.size ?? 0}`,
        );
        sendToClient(userId, {
          type: 'subscribed',
          payload: { topics: Array.from(ws.subscriptions!) },
        });
        break;
      }

      case 'updateWatch': {
        const positionIds = Array.isArray(message.payload?.positionIds)
          ? message.payload.positionIds
          : [];
        ws.watchPositions = new Set(positionIds);
        // Redis set'i güncelle
        const key = `${REDIS_WATCH_PREFIX}${userId}`;
        try {
          await publisher.del(key);
          if (positionIds.length > 0) await publisher.sAdd(key, positionIds);
        } catch {}

        logger.debug(`WS updateWatch ${userId}: count=${ws.watchPositions.size}`);
        sendToClient(userId, { type: 'watchUpdated', payload: { count: ws.watchPositions.size } });
        break;
      }

      case 'unsubscribe': {
        const topics = Array.isArray(message.payload?.topics) ? message.payload.topics : [];
        for (const t of topics) {
          if (t === 'presence' || t === 'pnl') ws.subscriptions!.delete(t);
        }
        if (topics.includes('pnl')) {
          try {
            await publisher.sRem('ws:subs:pnl', userId);
          } catch {}
        }
        if (!ws.subscriptions!.has('pnl')) {
          ws.watchPositions = new Set();
          // Redis tarafını da sıfırla
          try {
            await publisher.del(`${REDIS_WATCH_PREFIX}${userId}`);
          } catch {}
        }
        logger.debug(`WS unsubscribe ${userId}: topics=${topics.join(',')}`);
        sendToClient(userId, { type: 'unsubscribed', payload: { topics } });
        break;
      }

      case 'manualCloseRequest': {
        const id = message.payload?.positionId;
        if (!id) {
          logger.warn(`WS manualClose invalid payload (${userId})`);
          sendToClient(userId, {
            type: 'errorResponse',
            payload: { message: 'Invalid manualCloseRequest payload' },
          });
          break;
        }
        try {
          const result = await closePosition({
            positionId: id,
            userId,
            closeReason: 'MANUAL' as PositionCloseReason,
          });
          logger.info(`WS manualClose ok: ${id} (${userId}) -> ${result ? 'closed' : 'noop'}`);
          sendToClient(userId, { type: 'manualCloseSuccess', payload: { positionId: id, result } });
        } catch (error: any) {
          logger.error(`WS manualClose fail: ${id} (${userId}) ${String(error?.message ?? error)}`);
          sendToClient(userId, {
            type: 'manualCloseError',
            payload: { positionId: id, error: error?.message || 'Failed' },
          });
        }
        break;
      }

      default: {
        logger.warn(`WS unknown msg type (${userId}): ${message.type}`);
        sendToClient(userId, {
          type: 'errorResponse',
          payload: { message: `Unknown message type: ${message.type}` },
        });
      }
    }
  } catch (error) {
    logger.error(`WS parse/handler error (${userId}): ${String(error)}`);
    sendToClient(userId, {
      type: 'errorResponse',
      payload: { message: 'Invalid message format or server error' },
    });
  }
}

export async function initializeRedisSubscriptionsForWs(wss: WebSocketServer) {
  logger.info('WS: subscribing Redis channels...');
  try {
    await subscriber.subscribe(POSITION_CHANGE_CHANNEL, message => {
      // debug seviyesinde kısa log
      logger.debug('Redis positions:change msg');
      try {
        const position = JSON.parse(message) as Position & { userId: string };
        if (!position?.userId) return;
        const type = position.status === 'CLOSED' ? 'positionClosed' : 'positionUpdated';
        sendToClient(position.userId, { type, payload: position });
      } catch (e) {
        logger.error(`Redis positions:change parse error: ${String(e)}`);
      }
    });
    logger.info(`WS: subscribed ${POSITION_CHANGE_CHANNEL}`);

    await subscriber.subscribe(PNL_UPDATE_CHANNEL, message => {
      try {
        // debug yerine hiç loglama; yoğun bir kanal
        const pnlUpdate = JSON.parse(message) as {
          positionId: string;
          userId: string;
          pnl: string;
        };
        if (!pnlUpdate?.userId) return;

        const clientInfo = clients.get(pnlUpdate.userId);
        if (!clientInfo) return;

        const { ws } = clientInfo;
        if (ws.readyState !== WebSocket.OPEN) return;
        if (!ws.subscriptions?.has('pnl')) return;
        if (
          ws.watchPositions &&
          ws.watchPositions.size > 0 &&
          !ws.watchPositions.has(pnlUpdate.positionId)
        )
          return;

        sendToClient(pnlUpdate.userId, { type: 'pnlUpdate', payload: pnlUpdate });
      } catch (e) {
        logger.error(`Redis pnl:updates parse error: ${String(e)}`);
      }
    });
    logger.info(`WS: subscribed ${PNL_UPDATE_CHANNEL}`);
  } catch (err) {
    logger.error(`WS: Redis subscribe fail: ${String(err)}`);
  }
}

function sendToClient(userId: string, message: object) {
  const clientInfo = clients.get(userId);
  if (!clientInfo || clientInfo.ws.readyState !== WebSocket.OPEN) return;
  try {
    clientInfo.ws.send(JSON.stringify(message));
  } catch (error) {
    logger.error(`WS send fail (${userId}): ${String(error)}`);
  }
}

function broadcastOnlineCount() {
  const payload = JSON.stringify({ type: 'onlineCount', payload: { count: clients.size } });
  clients.forEach(({ ws, userId }) => {
    if (ws.readyState === WebSocket.OPEN && ws.subscriptions?.has('presence')) {
      try {
        ws.send(payload);
      } catch (error) {
        logger.error(`WS presence send fail (${userId}): ${String(error)}`);
      }
    }
  });
}
