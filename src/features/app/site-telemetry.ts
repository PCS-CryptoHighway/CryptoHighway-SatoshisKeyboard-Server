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
import crypto from 'crypto';
import prisma from '../../core/config/db';
import logger from '../../core/config/logger';

/**
 * ═══ ZİYARETÇİ PAYDASI — kimlik saklamadan (2026-08-21) ═════════════════
 *
 * 🔴 KAPATTIĞI SORUN: skill §0'ın İLK sorusu *"kaç kişi görüyor"*. Bugüne dek
 * cevap verilemiyordu — GÖSTERİM sayılıyor, ZİYARETÇİ sayılmıyordu. Canlı
 * raporda `/` 147 gösterim varken `/how` `/honest` `/founders` 10'ar; bu bir
 * avuç kişi de olabilir, yüz kişi de. **Paydası bilinmeyen bir oran, oran
 * değildir** — ve dönüşüm oranı tam olarak o paydaya dayanıyor.
 *
 * ⚠ VE BU İŞ ŞİMDİ YAPILIR, TRAFİKTEN SONRA DEĞİL: planın kayıtlı kuralı
 * *"ilk kohort BİR KEZ gelir; ölçüsüz karşılanan ilk kohort geri
 * getirilemez."* Bugün trafik ~0 olduğu için maliyeti de sıfır.
 *
 * ═══ GİZLİLİK DURUŞU BOZULMADI ═══════════════════════════════════════════
 * Bu dosyanın kendi kuralı: *"SAKLANMAYANLAR: IP · tam User-Agent · çerez ·
 * kullanıcı kimliği."* Kural AYNEN geçerli — IP ve UA hâlâ SAKLANMIYOR.
 * Saklanan tek şey tek-yönlü bir ÖZET ve o özet:
 *   · TUZLU  → kaba kuvvetle IP'ye geri döndürülemez,
 *   · GÜNLÜK DÖNER (gün anahtarı girdide) → aynı ziyaretçi yarın FARKLI özet
 *     üretir, yani günler arası İZLENEMEZ,
 *   · KISALTILMIŞ (16 hex) → çakışma olasılığı sayımı bozmayacak kadar küçük,
 *     tersine çevirme için ise fazladan bir engel.
 * Yani bu bir kimlik değil, YALNIZ "bugün kaç ayrı tarayıcı" sorusunun cevabı.
 *
 * TUZ: `SITE_VISITOR_SALT` env'i varsa o; yoksa `Configuration` tablosunda
 * bir kez üretilip saklanır (elle kurulum adımı GEREKTİRMEZ — unutulan bir
 * env, ölçümü sessizce kapatırdı). Tuz hiçbir yerde loglanmaz.
 */
const TUZ_ANAHTARI = 'site:visitorSalt';
let tuzCache: string | null = null;

async function tuzAl(): Promise<string | null> {
  if (tuzCache) return tuzCache;
  const envTuz = process.env.SITE_VISITOR_SALT;
  if (envTuz && envTuz.length >= 16) {
    tuzCache = envTuz;
    return tuzCache;
  }
  try {
    const mevcut = await prisma.configuration.findUnique({ where: { key: TUZ_ANAHTARI } });
    const kayitli = (mevcut?.data as { salt?: string } | null)?.salt;
    if (kayitli) {
      tuzCache = kayitli;
      return tuzCache;
    }
    const yeni = crypto.randomBytes(32).toString('hex');
    await prisma.configuration.create({ data: { key: TUZ_ANAHTARI, data: { salt: yeni } } });
    tuzCache = yeni;
    return tuzCache;
  } catch (e: any) {
    // Tuz alınamadıysa ÖZET YAZILMAZ — uydurma bir tuzla yazmak, günler arası
    // izlenebilir bir özet üretirdi. Sessiz de kalmaz.
    logger.warn('site.visitorSalt.failed', { message: e?.message });
    return null;
  }
}

/** UTC gün anahtarı — özetin günlük dönmesini sağlayan bileşen. */
const gunAnahtari = (d: Date = new Date()): string => d.toISOString().slice(0, 10);

/**
 * Ziyaretçi-gün özeti. IP ve UA yalnız HESAPTA kullanılır, HİÇBİR YERE
 * yazılmaz. Girdi eksikse `null` — uydurma bir paydadansa BİLİNMEYEN yeğdir.
 */
export async function ziyaretciGunOzeti(
  ip: string | undefined,
  userAgent: string | undefined,
  now: Date = new Date(),
): Promise<string | null> {
  if (!ip) return null;
  const tuz = await tuzAl();
  if (!tuz) return null;
  return crypto
    .createHash('sha256')
    .update(`${tuz}|${gunAnahtari(now)}|${ip}|${userAgent ?? ''}`)
    .digest('hex')
    .slice(0, 16);
}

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
  /** Yalnız özet HESABINDA kullanılır — saklanmaz. */
  ip?: string;
}): void {
  const bot = botMu(args.userAgent);
  void ziyaretciGunOzeti(args.ip, args.userAgent)
    .then(vd =>
      prisma.analyticsEvent.create({
        data: {
          name: SITE_VIEW,
          userId: null,
          platform: 'web',
          props: {
            path: args.path,
            lang: args.lang,
            ref: kanalEtiketi(args.ref),
            bot,
            // `vd` = ziyaretçi-gün özeti. NULL ise payda o kayıt için
            // BİLİNMİYOR demektir; rapor onu "sayılamayan" diye ayırır.
            vd,
          },
        },
      }),
    )
    .catch((e: any) => {
      logger.warn('site.view.record_failed', { path: args.path, message: e?.message });
    });
}
