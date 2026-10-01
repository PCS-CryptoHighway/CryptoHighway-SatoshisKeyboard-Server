/**
 * SUPERTEST YEREL BAĞI — test sunucusu istemcinin aradığı adrese bağlanır
 * (2026-10-01 · dal sk-hijyen2 · `sk-onboarding` O6 "socket hang up")
 *
 * ═══ KUSUR NEYDİ (ölçüldü) ═══════════════════════════════════════════════
 * supertest `request(app)` her istekte `app.listen(0)` der — host YOK, yani
 * Node `[::]`e (IPv6 çift yığın) bağlar — ve istemciyi
 * `http://127.0.0.1:<port>`a yollar. libuv dinleyiciye SO_REUSEADDR koyar;
 * macOS çekirdeği o zaman yalnız BİREBİR aynı adres+port çakışmasına bakar ve
 * başka bir sürecin `127.0.0.1:P`de dinlediği portu `[::]:P` için yine verir.
 * Ephemeral sayaç sistem genelinde SIRALIDIR ve ~16 bin ayırmada sarar
 * (deney: 16 351. ayırmada dolu port seçildi). Bağlantı `127.0.0.1:P`ye
 * gelince çekirdek daha ÖZGÜL olan IPv4 dinleyiciyi seçer: istek yabancı
 * sürece gider → `socket hang up` / `ECONNRESET` / yabancı cevap. Bu makinede
 * kalıcı 127.0.0.1 dinleyicileri var (Gradle java, qemu emülatörü, netsimd);
 * tam süit binlerce supertest isteği yapar, sayaç o porta denk geldiğinde
 * HANGİ test koşuyorsa o kırmızı olur. O6 yalnız şanssız olandı — kusur
 * testte değil, bağlama düzeneğindeydi.
 *
 * ═══ ONARIM ══════════════════════════════════════════════════════════════
 * Sunucu `127.0.0.1`e ÖZGÜL bağlanır. Çekirdek bu adreste dolu portu vermez
 * (birebir çakışma → `EADDRINUSE`; 40 000 ayırmada dolu port 0 kez seçildi)
 * ve özgül bağ `0.0.0.0`/`[::]` jokerlerinden önce seçilir: istek her zaman
 * bu sunucuya gelir. `listen(0, host)` eşzamansızdır (Node host'u
 * `dns.lookup`tan geçirir), supertest ise adresi kurucuda ister; bu yüzden
 * `.end()` dinleme bitene dek bekletilir ve gerçek adres o an yazılır
 * (superagent URL'yi yalnız istek anında okur). Sunucuyu kim açtıysa o kapatır
 * — supertest'in kendi kuralı aynen.
 *
 * Bağlantı: `jest.config.js` › `moduleNameMapper` `^supertest$` → bu dosya; test
 * dosyaları `import request from 'supertest'` yazmaya devam eder.
 * Nöbet: `tests/utils/supertest-yerel-bag.test.ts`.
 */
import { Server as HttpsServer } from 'https';
import type { AddressInfo } from 'net';

// Gerçek paket YOL ile alınır: `^supertest$` eşlemesi bu dosyaya döner (jest.config.js).
// eslint-disable-next-line @typescript-eslint/no-var-requires
const supertest = require('supertest/index.js') as {
  Test: { prototype: Record<string | symbol, unknown> };
};
const { Test } = supertest;

const SUPERTEST_YEREL_ADRES = '127.0.0.1';
const YAMALI = Symbol.for('chw.supertest.yerelBag');
const DINLEME = Symbol.for('chw.supertest.dinleme');

type DinleyenSunucu = {
  address(): AddressInfo | string | null;
  listen(port: number, host: string, cb: () => void): unknown;
  once(olay: 'error', f: (e: Error) => void): unknown;
  removeListener(olay: 'error', f: (e: Error) => void): unknown;
  [DINLEME]?: Promise<void>;
};
type TestOrnegi = {
  url: string;
  _server?: unknown;
  [DINLEME]?: Promise<void> | null;
  emit(olay: 'error', e: unknown): boolean;
};
type Bitis = (err: unknown, res?: unknown) => void;

const proto = Test.prototype;
if (!proto[YAMALI]) {
  proto[YAMALI] = true;
  const asilEnd = proto.end as (this: TestOrnegi, fn?: Bitis) => unknown;

  proto.serverAddress = function serverAddress(this: TestOrnegi, app: DinleyenSunucu, path: string): string {
    const protokol = app instanceof HttpsServer ? 'https' : 'http';
    const adresYaz = () => {
      const adres = app.address() as AddressInfo;
      return `${protokol}://${SUPERTEST_YEREL_ADRES}:${adres.port}${path}`;
    };
    let dinleme = app[DINLEME];
    if (!app.address() && !dinleme) {
      // Bu Test sunucuyu açar → `end` yanıttan sonra kapatır (supertest kuralı).
      this._server = app;
      dinleme = new Promise<void>((coz, reddet) => {
        const hata = (e: Error) => reddet(e);
        app.once('error', hata);
        app.listen(0, SUPERTEST_YEREL_ADRES, () => {
          app.removeListener('error', hata);
          coz();
        });
      });
      app[DINLEME] = dinleme;
      const temizle = () => {
        if (app[DINLEME] === dinleme) delete app[DINLEME];
      };
      dinleme.then(temizle, temizle);
    }
    if (!dinleme) return adresYaz(); // zaten dinleyen sunucu: adresi hemen belli
    const hazir = dinleme.then(() => {
      this.url = adresYaz();
    });
    // `end` hiç çağrılmazsa (istek gönderilmedi) dinleme hatası sahipsiz kalmasın.
    hazir.catch(() => undefined);
    this[DINLEME] = hazir;
    // Yer tutucu: superagent URL'yi yalnız `end` anında okur; o ana dek gerçeği yazılır.
    return `${protokol}://${SUPERTEST_YEREL_ADRES}:0${path}`;
  };

  proto.end = function end(this: TestOrnegi, fn?: Bitis) {
    const dinleme = this[DINLEME];
    if (!dinleme) return asilEnd.call(this, fn);
    this[DINLEME] = null;
    // ⚠ Geri çağrılar DEĞER DÖNDÜRMEZ: `asilEnd` Test'i (bir thenable) döndürür;
    // promise zinciri onun `then`ini çağırır ve `.end(cb)` biçiminde superagent
    // isteği İKİNCİ kez başlatırdı ("end() was called twice" — Y4 ölçtü).
    dinleme.then(
      () => {
        asilEnd.call(this, fn);
      },
      (err: unknown) => {
        if (fn) fn(err);
        else this.emit('error', err);
      },
    );
    return this;
  };
}

export = supertest;
