"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.setSecureContext = setSecureContext;
exports.getSecureContext = getSecureContext;
const async_hooks_1 = require("async_hooks");
const als = new async_hooks_1.AsyncLocalStorage();
/**
 * Verilen `SecurityContext` ile bir asenkron kapsam başlatır ve bu kapsamda geçen
 * tüm asenkron akış boyunca bağlamı erişilebilir kılar.
 *
 * @param ctx Aktif isteğin güvenlik bağlamı
 * @param fn Bağlam içerisinde çalıştırılacak asenkron fonksiyon
 */
function setSecureContext(ctx, fn) {
    return als.run(ctx, fn);
}
/**
 * Aktif asenkron kapsamdan `SecurityContext` değerini döndürür.
 * Bağlam bulunamazsa `undefined` döner.
 */
function getSecureContext() {
    return als.getStore();
}
//# sourceMappingURL=context.js.map