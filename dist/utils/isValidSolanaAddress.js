"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.isValidSolanaAddress = isValidSolanaAddress;
const web3_js_1 = require("@solana/web3.js");
/**
 * Verilen string'in geçerli bir Solana cüzdan adresi olup olmadığını kontrol eder.
 *
 * @param address Kontrol edilecek Solana adresi
 * @returns boolean Geçerliyse true, aksi halde false
 */
function isValidSolanaAddress(address) {
    try {
        new web3_js_1.PublicKey(address);
        return true;
    }
    catch (e) {
        return false;
    }
}
//# sourceMappingURL=isValidSolanaAddress.js.map