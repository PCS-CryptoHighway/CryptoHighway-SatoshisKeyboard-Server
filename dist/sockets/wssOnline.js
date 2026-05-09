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
const lfa_socket_1 = require("../features/lfa/lfa.socket");
const lfa_service_1 = require("../features/lfa/lfa.service");
const lfa_redis_1 = require("../features/lfa/lfa.redis");
const mission_progress_service_1 = require("../features/mission/mission.progress.service");
const POSITION_CHANGE_CHANNEL = 'activeMissions:change';
const PCS_UPDATE_CHANNEL = 'pcs:update';
const EQUITY_UPDATE_CHANNEL = 'equity:update';
const MARKET_PRICE_UPDATE_CHANNEL = 'market:price_update';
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
    // 2026-05-02 — Eski 5sn snapshot broadcast `startMarketPricePush()`
    // kaldırıldı. Saliesine fanout `MARKET_PRICE_UPDATE_CHANNEL` Redis Pub/Sub
    // subscriber'ı ile yapılıyor (initializeRedisSubscriptionsForWs).
    // binance.service.ts her flush'ta (~500ms) prices yayınlar; client
    // sıfır gecikme ile alır.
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
            ws.subscriptions = new Set(['pcs', 'activeMissions', 'presence']);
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
        // Eski bağlantıyı kapat — aynı user'dan yeni bağlantı geldi.
        // iOS tarafında "sessionReplaced" mesajı alındığında reconnect tetiklenmemeli
        // (normal bir tab/session değişimi). close(4000) tek başına geldiğinde
        // iOS bunu network hatası sanıp reconnect loop'a giriyordu (C332→C334→C335...).
        const existing = clients.get(userId);
        if (existing && existing.ws !== ws) {
            try {
                existing.ws.send(JSON.stringify({ type: 'sessionReplaced' }));
            }
            catch { }
            try {
                existing.ws.close(4000, 'Replaced by new connection');
            }
            catch { }
        }
        logger_1.default.info(`WS connected: ${userId}`);
        clients.set(userId, { ws, userId });
        // 2026-05-05 — Daily streak gateway. WS connection accept = "user is here
        // today" sinyali. ensureDailyStreak günde 1 kez DB'ye dokunur (in-memory
        // cache + idempotent recordActivity). Fire-and-forget, connect path bloklanmaz.
        void (0, mission_progress_service_1.ensureDailyStreak)(userId);
        broadcastOnlineCount();
        // Push current LFA state on connect — so client sees real combo immediately
        pushCurrentLFAState(userId);
        ws.on('message', buf => {
            logger_1.default.debug(`WS msg from ${userId}: ${buf}B`);
            handleClientMessage(ws, userId, buf.toString());
        });
        ws.on('close', async () => {
            if (dirtyDebounceTimers.has(userId)) {
                clearTimeout(dirtyDebounceTimers.get(userId));
                dirtyDebounceTimers.delete(userId);
            }
            // Sadece kendi bağlantısıysa sil — yeni bağlantı override etmiş olabilir
            const current = clients.get(userId);
            if (current && current.ws === ws) {
                clients.delete(userId);
                logger_1.default.info(`WS disconnected: ${userId}`);
            }
            else {
                logger_1.default.info(`WS old connection closed: ${userId} (replaced)`);
            }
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
        logger_1.default.info(`WS message from ${userId}: type=${message.type}`);
        switch (message.type) {
            case 'subscribe': {
                const topics = Array.isArray(message.payload?.topics) ? message.payload.topics : [];
                logger_1.default.info(`WS subscribe from ${userId}: topics=${JSON.stringify(topics)}`);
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
            case 'lfa:action': {
                await (0, lfa_socket_1.handleLFAAction)(userId, message.payload, sendToClient);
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
                logger_1.default.info(`WS Redis pcs:update received, clients=${clients.size}`);
                const evt = JSON.parse(message);
                if (!evt?.payload?.userId)
                    return;
                const clientInfo = clients.get(evt.payload.userId);
                if (!clientInfo) {
                    logger_1.default.info(`WS pcs:update - no client for ${evt.payload.userId}`);
                    return;
                }
                const { ws } = clientInfo;
                if (ws.readyState !== ws_1.WebSocket.OPEN) {
                    logger_1.default.info(`WS pcs:update - ws not open for ${evt.payload.userId}`);
                    return;
                }
                if (!ws.subscriptions?.has('pcs')) {
                    logger_1.default.info(`WS pcs:update - no pcs sub for ${evt.payload.userId}, subs=${JSON.stringify([...(ws.subscriptions ?? [])])}`);
                    return;
                }
                if (ws.watchPositions &&
                    ws.watchPositions.size > 0 &&
                    !ws.watchPositions.has(evt.payload.positionId)) {
                    logger_1.default.info(`WS pcs:update - position ${evt.payload.positionId} not watched`);
                    return;
                }
                logger_1.default.info(`WS sending pnlUpdate to ${evt.payload.userId}`);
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
                logger_1.default.info(`WS sending equityUpdate to ${evt.payload.userId}`);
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
        // Subscribe to LFA Decay updates — push combo drops to clients in real-time.
        // fireStacks worker payload'ında geliyor; eskiden hardcoded 0 idi → her tick
        // iOS rozeti sıfırlıyordu ("FireMaster calismiyor" bug'ı). Artık doğru değer.
        await redis_1.subscriber.subscribe('lfa:decay_update', (msg) => {
            try {
                const evt = JSON.parse(msg);
                if (!evt?.userId)
                    return;
                const rawCombo = evt.combo;
                const rawScore = evt.score ?? "0";
                sendToClient(evt.userId, {
                    type: 'lfa:state_update',
                    payload: {
                        rawCombo,
                        displayCombo: rawCombo,
                        rawScore,
                        displayScore: (0, lfa_service_1.formatHugeNumber)(rawScore),
                        isOmegatsuActive: false,
                        isOmegatsuTriggered: false,
                        p1xEarned: "0",
                        fireStacks: evt.fireStacks ?? 0,
                    },
                });
            }
            catch (e) {
                logger_1.default.error(`Redis lfa:decay_update parse error: ${String(e)}`);
            }
        });
        logger_1.default.info('WS: subscribed lfa:decay_update');
        // Saliesine market price fanout — binance.service.ts flushPricesToRedis
        // her 500ms (Binance trade frequency'e bağlı) bu kanala publish eder.
        // Burada subscriber tüm bağlı client'lara WS frame olarak iletir; iOS
        // RealTimeService.swift `market:price_update` topic'i parse etmek üzere
        // zaten abone (line 755-760). Per-client filter yok — fiyatlar global.
        await redis_1.subscriber.subscribe(MARKET_PRICE_UPDATE_CHANNEL, message => {
            if (clients.size === 0)
                return;
            try {
                const evt = JSON.parse(message);
                if (!evt?.payload?.prices)
                    return;
                const frame = JSON.stringify({
                    type: 'market:price_update',
                    payload: { prices: evt.payload.prices },
                });
                clients.forEach(({ ws }) => {
                    if (ws.readyState === ws_1.WebSocket.OPEN) {
                        try {
                            ws.send(frame);
                        }
                        catch { }
                    }
                });
            }
            catch (e) {
                logger_1.default.error(`Redis market:price_update parse error: ${String(e)}`);
            }
        });
        logger_1.default.info(`WS: subscribed ${MARKET_PRICE_UPDATE_CHANNEL}`);
    }
    catch (err) {
        logger_1.default.error(`WS: Redis subscribe fail: ${String(err)}`);
    }
}
async function pushCurrentLFAState(userId) {
    try {
        await (0, lfa_redis_1.initLFAState)(userId);
        const state = await (0, lfa_redis_1.getLFAState)(userId);
        if (!state)
            return;
        const now = Date.now();
        const omegatsuEndTs = parseInt(state.omegatsu_end_ts ?? "0", 10);
        const isOmegatsuActive = omegatsuEndTs > 0 && now <= omegatsuEndTs;
        // Fire expiry check — 100s geçtiyse stack'ler sönmüş
        let fireStacks = parseInt(state.fire_stacks ?? "0", 10);
        const fireLastStackTs = parseInt(state.fire_last_stack_ts ?? "0", 10);
        if (fireStacks > 0 && fireLastStackTs > 0 && (now - fireLastStackTs) >= 100_000) {
            fireStacks = 0;
            // Redis'te de sıfırla
            const key = `lfa:state:${userId}`;
            redis_1.publisher.hSet(key, { fire_stacks: "0", fire_aps_accumulator: "0" }).catch(() => { });
        }
        sendToClient(userId, {
            type: 'lfa:state_update',
            payload: {
                rawCombo: state.combo,
                displayCombo: state.combo,
                rawScore: state.score,
                displayScore: (0, lfa_service_1.formatHugeNumber)(state.score),
                isOmegatsuActive,
                isOmegatsuTriggered: false,
                p1xEarned: "0",
                fireStacks,
            },
        });
        // Check for pending Omegatsu drops that failed to deliver before disconnect
        await (0, lfa_socket_1.resendPendingDrop)(userId, sendToClient);
    }
    catch (err) {
        logger_1.default.error(`Failed to push initial LFA state for ${userId}`, err);
    }
}
// 2026-05-02 — Eski `startMarketPricePush` (5sn snapshot polling +
// broadcast) silindi. Saliesine fanout `MARKET_PRICE_UPDATE_CHANNEL`
// Redis Pub/Sub subscriber'ında — binance.service.ts her flush'ta
// (~500ms) publish eder, sıfır gecikmeyle client'a iletilir.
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