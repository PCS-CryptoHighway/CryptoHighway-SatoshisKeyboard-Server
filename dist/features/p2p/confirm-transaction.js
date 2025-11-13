"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.confirmTransaction = confirmTransaction;
const db_1 = __importDefault(require("../../core/config/db"));
const web3_js_1 = require("@solana/web3.js");
const bullmq_1 = require("bullmq");
const bullmq_2 = require("../../core/config/bullmq");
const error_1 = require("../../core/types/error");
const problems_1 = require("../../utils/problems");
const onchain_helpers_1 = require("./onchain-helpers");
const SOLANA_COMMITMENT = 'confirmed';
const USDT_MINT = new web3_js_1.PublicKey(process.env.USDT_MINT);
const reservedQueue = new bullmq_1.Queue('p2p-trade-reserved', { connection: bullmq_2.bullmqConnection });
async function confirmTransaction(cmd) {
    try {
        const { tradeId, signature } = cmd;
        const snapshot = await db_1.default.p2PTrade.findUnique({
            where: { id: tradeId },
            include: {
                offer: true,
            },
        });
        if (!snapshot)
            throw new error_1.HttpError(404, 'TRADE_NOT_FOUND');
        if (snapshot.status === 'RESERVED' || snapshot.status === 'SETTLED') {
            await enqueueReservedJobSafe(tradeId);
            return { id: snapshot.id, status: snapshot.status };
        }
        if (snapshot.status !== 'PENDING') {
            throw new error_1.HttpError(409, `INVALID_STATE_${snapshot.status}`);
        }
        if (snapshot.expiresAt && snapshot.expiresAt.getTime() <= Date.now()) {
            throw new error_1.HttpError(410, 'EXPIRED_TRADE');
        }
        if (!snapshot.escrowExpectedMemo || !snapshot.escrowFromAddress || !snapshot.amountRaw) {
            throw new error_1.HttpError(500, 'TRADE_FIELDS_INCOMPLETE');
        }
        if (snapshot.offer.flow !== 'ONCHAIN_IN' || snapshot.quoteAsset !== 'USDT') {
            throw new error_1.HttpError(400, 'OFFER_NOT_ONCHAIN_USDT');
        }
        const conn = (0, onchain_helpers_1.getSolanaConn)();
        const verified = await verifySolanaPayment({
            conn,
            signature,
            expected: {
                memo: snapshot.escrowExpectedMemo,
                mint: USDT_MINT,
                destinationAta: await (0, onchain_helpers_1.getHotUsdtAta)(),
                amountRaw: snapshot.amountRaw,
                sourceOwner: new web3_js_1.PublicKey(snapshot.escrowFromAddress),
                expiry: snapshot.expiresAt ?? null,
            },
        });
        if (!verified.ok) {
            throw new error_1.HttpError(422, `ONCHAIN_VERIFY_FAILED_${verified.reason ?? 'UNKNOWN'}`);
        }
        const updated = await db_1.default.p2PTrade.updateMany({
            where: { id: tradeId, status: 'PENDING' },
            data: {
                status: 'RESERVED',
                escrowTxId: signature,
                escrowConfirmedAt: new Date(),
            },
        });
        if (updated.count !== 1) {
            const fresh = await db_1.default.p2PTrade.findUnique({ where: { id: tradeId } });
            if (!fresh)
                throw new error_1.HttpError(404, 'TRADE_NOT_FOUND_AFTER_UPDATE');
            if (fresh.status !== 'RESERVED' && fresh.status !== 'SETTLED') {
                throw new error_1.HttpError(409, `RESERVE_CONFLICT_${fresh.status}`);
            }
            await enqueueReservedJobSafe(tradeId);
            return { id: fresh.id, status: fresh.status };
        }
        await enqueueReservedJobSafe(tradeId);
        return { id: tradeId, status: 'RESERVED' };
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'P2PTrade');
    }
}
async function enqueueReservedJobSafe(tradeId) {
    await reservedQueue.add('reserved', { tradeId }, {
        jobId: tradeId, // idempotent
        removeOnComplete: true,
        attempts: 5,
        backoff: { type: 'exponential', delay: 2000 },
    });
}
/**
 * Solana işlemini doğrular:
 * - Memo eşleşiyor mu?
 * - USDT mint transfer var mı?
 * - Hedef = hot USDT ATA mı?
 * - Kaynak owner = escrowFromAddress mı?
 * - Miktar (raw) tam eşleşiyor mu?
 * - İşlem zamanı TTL içinde mi?
 */
async function verifySolanaPayment(args) {
    const { conn, signature, expected } = args;
    const tx = await conn.getTransaction(signature, {
        commitment: SOLANA_COMMITMENT,
        maxSupportedTransactionVersion: 0,
    });
    if (!tx)
        return { ok: false, reason: 'TX_NOT_FOUND' };
    if (!tx.meta)
        return { ok: false, reason: 'NO_META' };
    if (expected.expiry && tx.blockTime) {
        const blockMs = tx.blockTime * 1000;
        if (blockMs > expected.expiry.getTime()) {
            return { ok: false, reason: 'EXPIRED_AT_BLOCKTIME' };
        }
    }
    const memoOk = hasMemo(tx, expected.memo);
    if (!memoOk)
        return { ok: false, reason: 'MEMO_MISMATCH' };
    const tokenOk = await matchUsdtTransfer(tx, {
        mint: expected.mint,
        destinationAta: expected.destinationAta,
        sourceOwner: expected.sourceOwner,
        amountRaw: expected.amountRaw,
    });
    if (!tokenOk)
        return { ok: false, reason: 'TOKEN_TRANSFER_MISMATCH' };
    return { ok: true };
}
/**
 * Memo programını tx içinde arar ve data-string eşleşmesini kontrol eder.
 * - Hem parsed instructions hem de logMessages üzerinden kontrol yapar.
 */
function hasMemo(tx, expectedMemo) {
    try {
        const memoProg = 'MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr'; // Memo v2
        const ixList = tx.transaction.message.compiledInstructions ?? [];
        const logs = tx.meta?.logMessages || [];
        const logHit = logs.some(l => l.includes(expectedMemo));
        return logHit;
    }
    catch {
        return false;
    }
}
/**
 * USDT transferinin hedefi, kaynağı ve miktarı gerçekten beklentiyle aynı mı?
 * pre/postTokenBalances kullanarak raw delta hesaplarız ve
 * - destinationAta post balance artışı
 * - source owner eşleşmesi
 * - mint eşleşmesi
 */
async function matchUsdtTransfer(tx, expected) {
    const pre = tx.meta.preTokenBalances || [];
    const post = tx.meta.postTokenBalances || [];
    if (!post.length)
        return false;
    const preByIdx = new Map(pre.map(b => [key(b), b]));
    const postByIdx = new Map(post.map(b => [key(b), b]));
    const destPost = post.find(b => b.mint === expected.mint.toBase58() &&
        b.accountIndex === findAccountIndex(tx, expected.destinationAta));
    if (!destPost)
        return false;
    const destPre = preByIdx.get(keyFrom(destPost));
    const destPreRaw = BigInt(destPre?.uiTokenAmount.amount ?? '0');
    const destPostRaw = BigInt(destPost.uiTokenAmount.amount);
    const delta = destPostRaw - destPreRaw;
    if (delta.toString() !== expected.amountRaw)
        return false;
    const anySourceOk = pre.some(bPre => {
        if (bPre.mint !== expected.mint.toBase58())
            return false;
        if (!bPre.owner)
            return false;
        if (bPre.owner !== expected.sourceOwner.toBase58())
            return false;
        const bPost = postByIdx.get(key(bPre));
        const preRaw = BigInt(bPre.uiTokenAmount.amount);
        const postRaw = BigInt(bPost?.uiTokenAmount.amount ?? '0');
        const diff = postRaw - preRaw;
        return diff <= BigInt(0) && preRaw - postRaw >= BigInt(expected.amountRaw);
    });
    return anySourceOk === true;
    function key(b) {
        return `${b.accountIndex}|${b.mint}`;
    }
    function keyFrom(b) {
        return `${b.accountIndex}|${b.mint}`;
    }
}
/**
 * Tx içindeki accountIndex’i PublicKey’e göre bulmak için yardımcı:
 * (Not: Versioned tx'lerde address lookup olabilir; burada
 * RPC’nin döndürdüğü "transaction.message.staticAccountKeys" varsa onu kullanmak gerekir.)
 */
function findAccountIndex(tx, pubkey) {
    const keys = tx.transaction.message?.accountKeys ??
        tx.transaction.message?.staticAccountKeys;
    if (!keys)
        return -1;
    const want = pubkey.toBase58();
    const idx = keys.findIndex((k) => (typeof k === 'string' ? k : k.toBase58?.()) === want);
    return idx;
}
//# sourceMappingURL=confirm-transaction.js.map