import { AsyncLocalStorage } from 'async_hooks';

/**
 * İstek başına güvenlik bağlamını (kullanıcı, roller, izinler) taşır.
 * Erişim kontrolü ve denetim (audit) gereksinimleri için kullanılır.
 */
export interface SecurityContext {
  userId: string;
  roles: string[];
  permissions: string[];
}

const als = new AsyncLocalStorage<SecurityContext>();

/**
 * Verilen `SecurityContext` ile bir asenkron kapsam başlatır ve bu kapsamda geçen
 * tüm asenkron akış boyunca bağlamı erişilebilir kılar.
 *
 * @param ctx Aktif isteğin güvenlik bağlamı
 * @param fn Bağlam içerisinde çalıştırılacak asenkron fonksiyon
 */
export function setSecureContext(ctx: SecurityContext, fn: () => Promise<any>) {
  return als.run(ctx, fn);
}

/**
 * Aktif asenkron kapsamdan `SecurityContext` değerini döndürür.
 * Bağlam bulunamazsa `undefined` döner.
 */
export function getSecureContext(): SecurityContext | undefined {
  return als.getStore();
}
