/**
 * SİTE TELEMETRİSİ — sunucu tarafı, çerezsiz, PII'sız (2026-08-19).
 *
 * ═══ NEDEN VAR ════════════════════════════════════════════════════════════
 * `strategic-marketing` §0 TABAN METRİKLER: *"Hiçbir teşhis sayısız
 * konulmaz."* Beş sayının dördüncüsü ve beşincisi:
 *     · Mevcut kanalda kaç kişi GÖRÜYOR?
 *     · Gören kaç kişi AKSİYONA GEÇİYOR?
 * Ölçüldü: site tarafında **sıfır** ölçüm çağrısı, sunucu tarafında **sıfır**
 * kayıt. Yani bir DÖNÜŞÜM YÜZEYİ inşa edilmişti ve dönüşümü ölçülemiyordu.
 * Motorun kalite kontrolü bunu doğrudan reddediyor (asgari soru 4:
 * *"proje MONEY IN mi — TRAFİK VE DÖNÜŞÜM halkasına dokunuyor mu?"*).
 *
 * ⚠ Ve bu, ilk kohortun bir kez geldiği bir yerde en pahalı eksik: bugün bir
 * link paylaşılsa kaç kişinin gördüğü ve kaçının forma dokunduğu BİR DAHA
 * öğrenilemezdi.
 *
 * ═══ NEDEN SUNUCU TARAFI (istemci JS değil) ══════════════════════════════
 * · Mevcut `/analytics/events` ucu KİMLİK İSTİYOR (401) — site ziyaretçisi
 *   anonim, o ucu kullanamaz. Onu anonime açmak yeni bir kötüye kullanım
 *   yüzeyi olurdu.
 * · Sunucu tarafı JS gerektirmez, ÇEREZ gerektirmez, onay bandı gerektirmez.
 *   Bu, oyunun kendi duruşuyla da tutarlı: attribution SDK'sı bilinçli SIFIR.
 *
 * ═══ DÜRÜST SINIR — YAZILI, ÇÜNKÜ SÖYLEMEYEN ÖLÇÜM YALAN SÖYLER ══════════
 * Bu, GÖSTERİM sayar; TEKİL ZİYARETÇİ **saymaz**. Tekil sayım çerez ya da
 * parmak izi ister; ikisi de bu projenin gizlilik duruşuna aykırı. Yani
 * "10 gösterim" 10 kişi DEMEK DEĞİLDİR ve raporda öyle yazılmaz.
 * Dönüşüm oranı yine de YÖNSEL olarak anlamlıdır (aynı sayaç, aynı sapma).
 *
 * SAKLANMAYANLAR: IP · tam User-Agent · çerez · kullanıcı kimliği.
 * SAKLANANLAR: yol · dil · `?ref` etiketi · bot mu.
 */
import prisma from '../../core/config/db';
import logger from '../../core/config/logger';

/** Site olaylarının kanonik adı — rapor ve indeks bunu kullanır. */
export const SITE_VIEW = 'site_view';

/**
 * Kaba bot tespiti. AMAÇ TAM İSABET DEĞİL — ölçümü BOZMAYACAK kadar temizlik.
 * Bot sayılan istek YİNE KAYDEDİLİR (`bot: true`) ama rapor onu ayırır:
 * atmak yerine ETİKETLEMEK, "kaç bot geldi" sorusunu da cevaplanabilir kılar
 * ve "sessizce sildim" sınıfına düşmez.
 */
const BOT_IZI = /bot|crawl|spider|slurp|bingpreview|facebookexternalhit|preview|monitor|curl|wget|headless|lighthouse|pingdom|uptime/i;

export function botMu(userAgent: string | undefined): boolean {
  if (!userAgent) return true; // UA'sız istek neredeyse her zaman otomattır
  return BOT_IZI.test(userAgent);
}

/** `?ref` etiketini landing formuyla AYNI biçime indirger — tek sözlük. */
export function kanalEtiketi(raw: unknown): string {
  const t = typeof raw === 'string' ? raw.trim().toLowerCase() : '';
  if (!t) return 'unknown';
  const temiz = t.replace(/[^a-z0-9_-]/g, '').slice(0, 32);
  return temiz.length > 0 ? temiz : 'unknown';
}

/**
 * Sayfa görüntülemesini kaydeder. **FIRE-AND-FORGET**: çağıran BEKLEMEZ.
 *
 * Neden `await` edilmiyor: sayfa render'ı bir DB yazımını beklerse ölçüm,
 * ölçtüğü şeyi YAVAŞLATIR — ve yavaş sayfa dönüşümü düşürür. Ölçümün
 * gözlemciyi etkilememesi gerekir.
 *
 * Neden hata YUTULUYOR (bilinçli, ve bu deponun genel kuralının İSTİSNASI):
 * telemetri yazımı başarısız olursa SAYFA YİNE SUNULMALI. Ama sessiz de
 * kalmaz — `logger.warn` ile iz bırakır, yani "kaç ölçüm kaybettik"
 * sorulabilir. Yutulan ama İZ BIRAKMAYAN hata yasaktır; bu iz bırakıyor.
 */
export function recordSiteView(args: {
  path: string;
  lang: string;
  ref?: unknown;
  userAgent?: string;
}): void {
  const bot = botMu(args.userAgent);
  void prisma.analyticsEvent
    .create({
      data: {
        name: SITE_VIEW,
        userId: null,
        platform: 'web',
        props: {
          path: args.path,
          lang: args.lang,
          ref: kanalEtiketi(args.ref),
          bot,
        },
      },
    })
    .catch((e: any) => {
      logger.warn('site.view.record_failed', { path: args.path, message: e?.message });
    });
}
