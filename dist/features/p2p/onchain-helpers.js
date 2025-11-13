"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.getSolanaConn = exports.HOT_WALLET_PUBKEY = exports.USDT_DECIMALS = exports.USDT_MINT = void 0;
exports.getHotUsdtAta = getHotUsdtAta;
exports.toRaw = toRaw;
exports.buildEscrowMemo = buildEscrowMemo;
const web3_js_1 = require("@solana/web3.js");
const spl_token_1 = require("@solana/spl-token");
const crypto_1 = __importDefault(require("crypto"));
exports.USDT_MINT = new web3_js_1.PublicKey(process.env.USDT_MINT);
exports.USDT_DECIMALS = Number(process.env.USDT_DECIMALS ?? 6);
exports.HOT_WALLET_PUBKEY = new web3_js_1.PublicKey(process.env.HOT_WALLET_PUBKEY);
const getSolanaConn = () => new web3_js_1.Connection(process.env.RPC_HTTP_URL || 'https://api.devnet.solana.com', 'confirmed');
exports.getSolanaConn = getSolanaConn;
async function getHotUsdtAta() {
    return (0, spl_token_1.getAssociatedTokenAddress)(exports.USDT_MINT, exports.HOT_WALLET_PUBKEY);
}
/** UI amount (Decimal) -> raw integer microunits (bigint) */
function toRaw(amountUi) {
    const ui = typeof amountUi === 'string' ? Number(amountUi) : amountUi;
    return BigInt(Math.round(ui * 10 ** exports.USDT_DECIMALS));
}
/** Basit, benzersiz ve loglanabilir memo (UUID + kısa hash) */
function buildEscrowMemo(tradeId) {
    const nonce = crypto_1.default.randomBytes(6).toString('hex');
    const digest = crypto_1.default
        .createHash('sha1')
        .update(tradeId + nonce)
        .digest('hex')
        .slice(0, 12);
    return `p2p:${tradeId}:${digest}`;
}
//# sourceMappingURL=onchain-helpers.js.map