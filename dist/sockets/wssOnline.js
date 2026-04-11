"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.initWebSocketServer = initWebSocketServer;
exports.initializeRedisSubscriptionsForWs = initializeRedisSubscriptionsForWs;
const ws_1 = require("ws");
const logger_1 = __importDefault(require("../core/config/logger"));
const url_1 = require("url");
const firebase_1 = __importDefault(require("../core/config/firebase"));
const redis_1 = require("../core/config/redis");
const activeMission_service_1 = require("../features/leverage/activeMission/activeMission.service");
const notification_event_worker_1 = require("../workers/notification-event.worker");
const POSITION_CHANGE_CHANNEL = 'activeMissions:change';
const PCS_UPDATE_CHANNEL = 'pcs:update';
const EQUITY_UPDATE_CHANNEL = 'equity:update';
const clients = new Map();
const dirtyDebounceTimers = new Map();
const REDIS_ONLINE_SET = 'ws:online_users';
const REDIS_WATCH_PREFIX = 'ws:watch:';
function setAuthExpiryTimer(ws) {
    if (!ws.tokenExp)
        return;
    const skewMs = 10_000; // 10sn tolerans
    const wait = Math.max(0, ws.tokenExp - Date.now() - skewMs);
    setTimeout(() => {
        try {
            // istemciye haber ver, yenilemezse kapat
            ws.send(JSON.stringify({ type: 'reauthRequired' }));
            setTimeout(() => {
                if (ws.readyState === ws_1.WebSocket.OPEN)
                    ws.close(4001, 'Auth expired');
            }, 15_000); // 15sn grace
        }
        catch { }
    }, wait);
}
function initWebSocketServer(wss) {
    logger_1.default.info('WS init: starting Online/Positions server');
    wss.on('connection', async (ws, req) => {
        const { query } = (0, url_1.parse)(req.url, true);
        const token = query.token;
        if (!token) {
            try {
                ws.close(1008, 'Missing token');
            }
            catch { }
            return;
        }
        let userId;
        try {
            const decoded = await firebase_1.default.auth().verifyIdToken(token);
            userId = decoded.uid;
            ws.uid = userId;
            ws.tokenExp = decoded.exp * 1000;
            setAuthExpiryTimer(ws);
            ws.subscriptions = new Set();
            ws.watchPositions = new Set();
        }
        catch (err) {
            logger_1.default.warn('WS auth failed');
            try {
                ws.close(1008, 'Auth failed');
            }
            catch { }
            return;
        }
        try {
            await redis_1.publisher.sAdd(REDIS_ONLINE_SET, userId);
            const onlineCheck = await redis_1.publisher.sIsMember(REDIS_ONLINE_SET, userId);
            logger_1.default.debug(`[WS] online set add: user=${userId} -> now=${onlineCheck}`);
        }
        catch { }
        logger_1.default.info(`WS connected: ${userId}`);
        clients.set(userId, { ws, userId });
        broadcastOnlineCount();
        ws.on('message', buf => {
            logger_1.default.debug(`WS msg from ${userId}: ${buf}B`);
            handleClientMessage(ws, userId, buf.toString());
        });
        ws.on('close', async () => {
            if (dirtyDebounceTimers.has(userId)) {
                clearTimeout(dirtyDebounceTimers.get(userId));
                dirtyDebounceTimers.delete(userId);
            }
            clients.delete(userId);
            logger_1.default.info(`WS disconnected: ${userId}`);
            try {
                await redis_1.publisher.sRem(REDIS_ONLINE_SET, userId);
            }
            catch { }
            try {
                await redis_1.publisher.del(`${REDIS_WATCH_PREFIX}${userId}`);
            }
            catch { }
            try {
                await redis_1.publisher.sRem('ws:subs:pcs', userId);
            }
            catch { }
            broadcastOnlineCount();
        });
        ws.on('error', err => {
            logger_1.default.error(`WS error (${userId}): ${String(err)}`);
        });
    });
}
async function handleClientMessage(ws, userId, messageString) {
    try {
        const message = JSON.parse(messageString);
        switch (message.type) {
            case 'subscribe': {
                const topics = Array.isArray(message.payload?.topics) ? message.payload.topics : [];
                for (const t of topics) {
                    if (t === 'presence' || t === 'pcs' || t === 'activeMissions' || t === 'notifications') {
                        ws.subscriptions.add(t);
                    }
                }
                if (topics.includes('pcs')) {
                    await redis_1.publisher.sAdd('ws:subs:pcs', userId);
                    const subCheck = await redis_1.publisher.sIsMember('ws:subs:pcs', userId);
                    logger_1.default.debug(`[WS] pcs sub add: user=${userId} -> now=${subCheck}`);
                }
                const positionIds = Array.isArray(message.payload?.positionIds)
                    ? message.payload.positionIds
                    : [];
                if (ws.subscriptions.has('pcs')) {
                    ws.watchPositions = new Set(positionIds);
                    const key = `${REDIS_WATCH_PREFIX}${userId}`;
                    try {
                        await redis_1.publisher.del(key);
                        if (positionIds.length > 0) {
                            await redis_1.publisher.sAdd(key, positionIds);
                        }
                    }
                    catch { }
                }
                if (ws.subscriptions.has('presence')) {
                    sendToClient(userId, { type: 'onlineCount', payload: { count: clients.size } });
                }
                if (ws.subscriptions.has('activeMissions')) {
                    sendToClient(userId, { type: 'positionsReady' });
                }
                logger_1.default.debug(`WS subscribe ${userId}: topics=${Array.from(ws.subscriptions).join(',')} watch=${ws.watchPositions?.size ?? 0}`);
                sendToClient(userId, {
                    type: 'subscribed',
                    payload: { topics: Array.from(ws.subscriptions) },
                });
                break;
            }
            case 'updateWatch': {
                const positionIds = Array.isArray(message.payload?.positionIds)
                    ? message.payload.positionIds
                    : [];
                ws.watchPositions = new Set(positionIds);
                const key = `${REDIS_WATCH_PREFIX}${userId}`;
                try {
                    await redis_1.publisher.del(key);
                    if (positionIds.length > 0)
                        await redis_1.publisher.sAdd(key, positionIds);
                }
                catch { }
                logger_1.default.debug(`WS updateWatch ${userId}: count=${ws.watchPositions.size}`);
                sendToClient(userId, { type: 'watchUpdated', payload: { count: ws.watchPositions.size } });
                break;
            }
            case 'unsubscribe': {
                const topics = Array.isArray(message.payload?.topics) ? message.payload.topics : [];
                for (const t of topics) {
                    if (t === 'presence' || t === 'pcs' || t === 'activeMissions' || t === 'notifications') {
                        ws.subscriptions.delete(t);
                    }
                }
                if (topics.includes('pcs')) {
                    try {
                        await redis_1.publisher.sRem('ws:subs:pcs', userId);
                    }
                    catch { }
                }
                if (!ws.subscriptions.has('pcs')) {
                    ws.watchPositions = new Set();
                    try {
                        await redis_1.publisher.del(`${REDIS_WATCH_PREFIX}${userId}`);
                    }
                    catch { }
                }
                logger_1.default.debug(`WS unsubscribe ${userId}: topics=${topics.join(',')}`);
                sendToClient(userId, { type: 'unsubscribed', payload: { topics } });
                break;
            }
            case 'manualCloseRequest': {
                const id = message.payload?.positionId;
                if (!id) {
                    logger_1.default.warn(`WS manualClose invalid payload (${userId})`);
                    sendToClient(userId, {
                        type: 'errorResponse',
                        payload: { message: 'Invalid manualCloseRequest payload' },
                    });
                    break;
                }
                try {
                    const result = await (0, activeMission_service_1.closeActiveMission)({
                        positionId: id,
                        userId,
                        closeReason: 'MANUAL',
                    });
                    logger_1.default.info(`WS manualClose ok: ${id} (${userId}) -> ${result ? 'closed' : 'noop'}`);
                    sendToClient(userId, { type: 'manualCloseSuccess', payload: { positionId: id, result } });
                }
                catch (error) {
                    logger_1.default.error(`WS manualClose fail: ${id} (${userId}) ${String(error?.message ?? error)}`);
                    sendToClient(userId, {
                        type: 'manualCloseError',
                        payload: { positionId: id, error: error?.message || 'Failed' },
                    });
                }
                break;
            }
            case 'refreshAuth': {
                const next = message.payload?.token;
                if (!next) {
                    sendToClient(userId, { type: 'errorResponse', payload: { message: 'Missing token' } });
                    break;
                }
                try {
                    const dec = await firebase_1.default.auth().verifyIdToken(next, true); // revocation check istersen
                    if (ws.uid && ws.uid !== dec.uid) {
                        ws.close(4003, 'UID mismatch');
                        break;
                    }
                    ws.uid = dec.uid;
                    ws.tokenExp = dec.exp * 1000;
                    setAuthExpiryTimer(ws);
                    sendToClient(dec.uid, { type: 'authRefreshed' });
                }
                catch (e) {
                    logger_1.default.warn('WS refreshAuth failed', e);
                    ws.close(4001, 'Auth refresh failed');
                }
                break;
            }
            default: {
                logger_1.default.warn(`WS unknown msg type (${userId}): ${message.type}`);
                sendToClient(userId, {
                    type: 'errorResponse',
                    payload: { message: `Unknown message type: ${message.type}` },
                });
            }
        }
    }
    catch (error) {
        logger_1.default.error(`WS parse/handler error (${userId}): ${String(error)}`);
        sendToClient(userId, {
            type: 'errorResponse',
            payload: { message: 'Invalid message format or server error' },
        });
    }
}
async function initializeRedisSubscriptionsForWs(wss) {
    logger_1.default.info('WS: subscribing Redis channels...');
    try {
        await redis_1.subscriber.subscribe(POSITION_CHANGE_CHANNEL, message => {
            //logger.debug('Redis activeMissions:change msg');
            try {
                const evt = JSON.parse(message);
                if (!evt?.payload?.userId)
                    return;
                const ci = clients.get(evt.payload.userId);
                if (!ci)
                    return;
                const { ws } = ci;
                if (ws.readyState !== ws_1.WebSocket.OPEN)
                    return;
                if (!ws.subscriptions?.has('activeMissions'))
                    return;
                if (evt.type === 'CREATED' || evt.payload.status === 'CLOSED') {
                    const uid = evt.payload.userId;
                    if (dirtyDebounceTimers.has(uid)) {
                        clearTimeout(dirtyDebounceTimers.get(uid));
                    }
                    const timer = setTimeout(() => {
                        sendToClient(uid, {
                            type: 'positionsDirty',
                            payload: {
                                reason: evt.type === 'CREATED' ? 'CREATED' : 'CLOSED',
                            },
                        });
                        dirtyDebounceTimers.delete(uid);
                    }, 100);
                    dirtyDebounceTimers.set(uid, timer);
                }
            }
            catch (e) {
                logger_1.default.error(`Redis activeMissions:change parse error: ${String(e)}`);
            }
        });
        logger_1.default.info(`WS: subscribed ${POSITION_CHANGE_CHANNEL}`);
        await redis_1.subscriber.subscribe(PCS_UPDATE_CHANNEL, message => {
            try {
                const evt = JSON.parse(message);
                if (!evt?.payload?.userId)
                    return;
                const clientInfo = clients.get(evt.payload.userId);
                if (!clientInfo)
                    return;
                const { ws } = clientInfo;
                if (ws.readyState !== ws_1.WebSocket.OPEN)
                    return;
                if (!ws.subscriptions?.has('pcs'))
                    return;
                if (ws.watchPositions &&
                    ws.watchPositions.size > 0 &&
                    !ws.watchPositions.has(evt.payload.positionId))
                    return;
                sendToClient(evt.payload.userId, { type: 'pnlUpdate', payload: evt.payload });
            }
            catch (e) {
                logger_1.default.error(`Redis pcs:update parse error: ${String(e)}`);
            }
        });
        logger_1.default.info(`WS: subscribed ${PCS_UPDATE_CHANNEL}`);
        await redis_1.subscriber.subscribe(EQUITY_UPDATE_CHANNEL, message => {
            try {
                const evt = JSON.parse(message);
                if (!evt?.payload?.userId)
                    return;
                const clientInfo = clients.get(evt.payload.userId);
                if (!clientInfo)
                    return;
                const { ws } = clientInfo;
                if (ws.readyState !== ws_1.WebSocket.OPEN)
                    return;
                if (!ws.subscriptions?.has('pcs'))
                    return; // aynı topic altında gönderiyoruz
                sendToClient(evt.payload.userId, { type: 'equityUpdate', payload: evt.payload });
            }
            catch (e) {
                logger_1.default.error(`Redis equity:update parse error: ${String(e)}`);
            }
        });
        logger_1.default.info(`WS: subscribed ${EQUITY_UPDATE_CHANNEL}`);
        await redis_1.subscriber.subscribe(notification_event_worker_1.NOTIFICATION_CHANNEL, message => {
            try {
                const evt = JSON.parse(message);
                if (!evt?.userId)
                    return;
                const clientInfo = clients.get(evt.userId);
                if (!clientInfo)
                    return;
                const { ws } = clientInfo;
                if (ws.readyState !== ws_1.WebSocket.OPEN)
                    return;
                if (!ws.subscriptions?.has('notifications'))
                    return;
                sendToClient(evt.userId, {
                    type: 'notificationReceived',
                    payload: {
                        topic: evt.topic,
                        templateKey: evt.templateKey,
                    },
                });
            }
            catch (e) {
                logger_1.default.error(`Redis notifications:new parse error: ${String(e)}`);
            }
        });
        logger_1.default.info(`WS: subscribed ${notification_event_worker_1.NOTIFICATION_CHANNEL}`);
    }
    catch (err) {
        logger_1.default.error(`WS: Redis subscribe fail: ${String(err)}`);
    }
}
function sendToClient(userId, message) {
    const clientInfo = clients.get(userId);
    if (!clientInfo || clientInfo.ws.readyState !== ws_1.WebSocket.OPEN)
        return;
    try {
        clientInfo.ws.send(JSON.stringify(message));
    }
    catch (error) {
        logger_1.default.error(`WS send fail (${userId}): ${String(error)}`);
    }
}
function broadcastOnlineCount() {
    const payload = JSON.stringify({ type: 'onlineCount', payload: { count: clients.size } });
    clients.forEach(({ ws, userId }) => {
        if (ws.readyState === ws_1.WebSocket.OPEN && ws.subscriptions?.has('presence')) {
            try {
                ws.send(payload);
            }
            catch (error) {
                logger_1.default.error(`WS presence send fail (${userId}): ${String(error)}`);
            }
        }
    });
}
//# sourceMappingURL=wssOnline.js.map