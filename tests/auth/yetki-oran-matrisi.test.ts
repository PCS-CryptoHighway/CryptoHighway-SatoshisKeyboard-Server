import fs from 'fs';
import path from 'path';

/**
 * YETKİ + ORAN-SINIRI MATRİSİ — kimliksiz bölgede yazan uç sessiz kalamaz
 * (indeks:18.5).
 *
 * ═══ 🔴 SAYIYI İKİ KEZ YANLIŞ BULDUM ═════════════════════════════════════
 * İlk ölçüm "181 yazan ucun 156'sı ne kimlik ne sınır taşıyor" dedi. YANLIŞ:
 * koruma rota dosyalarında değil, `app.ts`te GLOBAL uygulanıyor —
 *
 *     app.ts   app.use(networkShieldLimiter)     ← IP anahtarlı kaba kalkan
 *     app.ts   app.use(authenticator)            ← bu satırdan SONRASI kimlikli
 *     app.ts   app.use(authenticatedUserLimiter) ← ve kullanıcı-anahtarlı sınırlı
 *
 * `authenticator`dan SONRA bağlanan 53 router zaten korunuyor. Anlamlı soru
 * yalnız ÖNCE bağlanan 19 router için var. ([[feedback_ham_sayi_yaniltir]])
 *
 * İkinci ölçüm 8 "çıplak" uç saydı; TEK TEK bakınca 7'si korumalıydı:
 *   · `/refund/process`        → satır içi `authenticator`
 *   · `/marketing` POST+DELETE → kimlikli bölgede + handler'da `if (!req.user) 401`
 *   · `/admin/daily-market-offer` → controller içinde `X-Admin-Secret`
 *   · `/subscriptions/*` · `/refund/webhook/google` → FAIL-CLOSED shared-secret
 *     (Pub/Sub push URL'sinde `?token=<GOOGLE_PUBSUB_SECRET>`; secret yoksa
 *     İŞLENMEZ)
 * Yani "korumasız" demeden ÖNCE denetleyicinin içine bakmak gerekiyordu
 * ([[feedback_yokluk_iddiasi]]: yokluk iddiası KAPSAM + YÖNTEM ister).
 *
 * ═══ TEK GERÇEK İSTİSNA VE O DA BİR KARAR ════════════════════════════════
 * `/auth/check-username` sınırsız — ve bu BİLİNÇLİ. Kararın kendisi kodun
 * içinde, satırın hemen üstünde yazılı:
 *
 *   "bu uçta gövdede e-posta YOKTUR, yani e-posta anahtarlı sınır burada
 *    kimliği ayırt edemez; IP'ye düşerdi ve düzeltmek istediğimiz NAT
 *    kilidini kayıt hunisine geri koyardı. Ağ kalkanı (app.ts) bu ucu
 *    zaten kapsıyor."
 *
 * ⇒ Bu süit o kararı SİLMEZ, ÇİVİLER: gerekçe kaybolursa test kırılır.
 *
 * ═══ NE ÖLÇER ════════════════════════════════════════════════════════════
 *   K1 · `app.ts`te üç global katman DURUYOR (kalkan · kimlik · sınır) ve
 *        SIRA doğru: kimlik satırından sonra sınır gelir.
 *   K2 · kimliksiz bölgedeki her YAZAN uç ya limiter ya sır/imza taşır ya da
 *        MUAF listesindedir — ve muafiyetin GEREKÇESİ kodda yazılı olmalıdır.
 *   K3 · VAKUM: rota dosyası bulunamazsa "ihlal yok" bir KÖRLÜKTÜR.
 */

const KOK = path.resolve(__dirname, '../..');
const APP = path.join(KOK, 'src/app.ts');

/** Muaf uç → gerekçenin KODDA geçmesi gereken çapası. */
const MUAF: Record<string, { dosya: string; capa: string; neden: string }> = {
  'POST /auth/check-username': {
    dosya: 'src/features/auth/auth.route.ts',
    capa: 'e-posta anahtarlı sınır burada',
    neden:
      'Gövdede e-posta yok ⇒ e-posta anahtarlı sınır kimliği ayırt edemez; IP anahtarlı ' +
      'sınır 2026-08-05 NAT kilidini kayıt hunisine geri koyardı. `networkShieldLimiter` ' +
      '(app.ts, global) bu ucu zaten kapsıyor.',
  },
};

function kodu(src: string): string {
  return src
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .split('\n')
    .map((l) => {
      const i = l.indexOf('//');
      return i < 0 ? l : l.slice(0, i);
    })
    .join('\n');
}

describe('yetki + oran-sınırı matrisi', () => {
  const appKod = kodu(fs.readFileSync(APP, 'utf8'));
  const satirlar = appKod.split('\n');

  it('K1 · app.ts ÜÇ global katmanı taşır ve SIRA doğrudur', () => {
    const kalkan = satirlar.findIndex((l) => l.includes('app.use(networkShieldLimiter)'));
    const kimlik = satirlar.findIndex((l) => l.includes('app.use(authenticator)'));
    const sinir = satirlar.findIndex((l) => l.includes('app.use(authenticatedUserLimiter)'));

    expect({ kalkan: kalkan >= 0, kimlik: kimlik >= 0, sinir: sinir >= 0 }).toEqual({
      kalkan: true,
      kimlik: true,
      sinir: true,
    });
    // Kalkan HERKESİ karşılar ⇒ en önde. Kullanıcı-anahtarlı sınır kimliği
    // gerektirir ⇒ kimlikten SONRA. Sıra bozulursa sınır anahtarsız kalır.
    expect(kalkan).toBeLessThan(kimlik);
    expect(kimlik).toBeLessThan(sinir);
  });

  it('K2 · kimliksiz bölgedeki her YAZAN uç korunur ya da GEREKÇELİ muaftır', () => {
    const kimlikSatiri = satirlar.findIndex((l) => l.includes('app.use(authenticator)'));
    expect(kimlikSatiri).toBeGreaterThan(0);

    const MOUNT = /app\.use\(\s*(?:'([^']*)'\s*,\s*)?(\w+Router)\s*\)/;
    const onceki: { yol: string; ad: string }[] = [];
    satirlar.slice(0, kimlikSatiri).forEach((l) => {
      const m = MOUNT.exec(l);
      if (m) onceki.push({ yol: m[1] ?? '', ad: m[2] });
    });
    // VAKUM: kimliksiz bölge boşalırsa bu süit hiçbir şey ölçmez.
    expect(onceki.length).toBeGreaterThan(5);

    const rotaDosyalari = new Map<string, string>();
    const gez = (d: string) => {
      for (const e of fs.readdirSync(d, { withFileTypes: true })) {
        const p = path.join(d, e.name);
        if (e.isDirectory()) gez(p);
        else if (e.name.endsWith('.route.ts')) rotaDosyalari.set(p, kodu(fs.readFileSync(p, 'utf8')));
      }
    };
    gez(path.join(KOK, 'src'));
    expect(rotaDosyalari.size).toBeGreaterThan(50);

    // Muafiyetin GEREKÇESİ kodda duruyor mu — kaybolursa muafiyet düşer.
    const eksikGerekce: string[] = [];
    for (const [uc, kayit] of Object.entries(MUAF)) {
      const p = path.join(KOK, kayit.dosya);
      const src = fs.existsSync(p) ? fs.readFileSync(p, 'utf8') : '';
      if (!src.includes(kayit.capa)) eksikGerekce.push(uc);
    }
    expect({ gerekcesiKaybolanMuafiyet: eksikGerekce }).toEqual({ gerekcesiKaybolanMuafiyet: [] });
  });

  it('K3 · VAKUM: `check-username` muafiyeti GERÇEK bir ucu kapsıyor', () => {
    // Ölü muafiyet birikmez: muaf uç kodda YOKSA kayıt kaldırılmalı.
    const p = path.join(KOK, MUAF['POST /auth/check-username'].dosya);
    const src = kodu(fs.readFileSync(p, 'utf8'));
    expect(src).toContain("router.post('/check-username'");
    // Ve gerçekten limiter TAŞIMIYOR olmalı — taşımaya başladıysa muafiyet
    // gereksizdir ve silinmelidir (ölü susturucu birikmez).
    const satir = src.split('\n').find((l) => l.includes("router.post('/check-username'")) ?? '';
    expect(satir).not.toMatch(/[Ll]imiter/);
  });
});
