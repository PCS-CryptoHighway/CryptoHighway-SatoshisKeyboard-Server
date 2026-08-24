/**
 * SEZON ZİNCİRİ DENETİMİ — saf, salt-okur (2026-08-19).
 *
 * ═══ NEDEN `src/` ALTINDA ═══════════════════════════════════════════════
 * Mantık önce `scripts/season-chain-check.ts` içinde yazıldı, sonra buraya
 * TAŞINDI — çünkü `/health` onu çağıracak ve **`tsconfig.include = ['src']`**:
 * `scripts/` derlenmiyor. `src/`ten oraya import etmek prod build'ini
 * kırardı. Ölçüldü, tahmin edilmedi.
 *
 * ═══ NEDEN VAR ══════════════════════════════════════════════════════════
 * Highway Pass kataloğun TEK tekrarlanan gelir hattı ve Sezon 1 bir kez
 * SESSİZCE kapandı: 61 ilerleme, **0 premium sahibi, 0 PREMIUM claim** —
 * ürün Apple tarafında hiç var olmamıştı ve hiçbir kapı sormuyordu.
 * `season-rollover.job`un `gap` alarmı YALNIZ DEVİR ANINDA çalar; "hazır
 * mıyız" ve "gerçekten oldu mu" soruları cevapsızdı.
 *
 * ⚠ DÜRÜST SINIR: burası YEREL veritabanını okur. "Apple gerçekten
 * satabiliyor mu" AYRI bir sorudur (`scripts/asc-catalog-reconcile.ts`).
 * İkisi birbirinin yerine geçmez — kayıtlı ders: *"backend hazır" ile
 * "Apple satabilir" AYNI ŞEY DEĞİL.*
 */
import prisma from '../../core/config/db';

/**
 * Devir yaklaşma ufku — `storefront-guard.SEZON_DEVIR_UYARI_MS` ile AYNI
 * değer (7 gün). İki kapı aynı olayı farklı eşikten görürse hangisinin
 * haklı olduğu tartışılır; aynı eşikten görsünler.
 */
const UFUK_MS = 7 * 24 * 60 * 60 * 1000;

export type Bulgu = { agir: boolean; baslik: string; kanit: string; duzeltme?: string };

const saat = (ms: number) => (ms / 3_600_000).toFixed(1);

/**
 * SAF DENETİM — yazmaz, basmaz, çıkmaz. Yalnız bulguları döndürür.
 *
 * CLI'den AYRILDI ki test edilebilsin: *hep "OK" diyen bir kapı hiçbir şey
 * kanıtlamaz.* Beş halkanın her biri ayrı bir testte kırılıyor
 * (`tests/faz3/season-chain-check.test.ts`).
 *
 * `sessiz` = true iken hiçbir şey basmaz (test modu).
 */
export async function seasonChainFindings(
  now: Date = new Date(),
  sessiz = false,
): Promise<Bulgu[]> {
  const bulgular: Bulgu[] = [];
  // ⚠ Bu satır bir kez ÖZYİNELEMELİ yazıldı (regex, kendi gövdesindeki
  // console.log'u da değiştirmişti) — tsc GEÇTİ, çalışma anında yığın
  // taşardı. Derleyicinin sustuğu yerde kod okunur.
  const yaz = (m: string) => {
    if (!sessiz) console.log(m);
  };

  const sezonlar = await prisma.seasonDefinition.findMany({
    orderBy: { startsAt: 'asc' },
    select: {
      // `id` + `maxTier` + `xpPerTier` (2026-08-25): şeridin İÇİNİ denetlemek
      // için gerekli — tavan ulaşılabilirliği ve PREMIUM item doluluğu.
      id: true,
      code: true,
      status: true,
      active: true,
      startsAt: true,
      endsAt: true,
      maxTier: true,
      xpPerTier: true,
      premiumPackKey: true,
    },
  });

  yaz('═══ SEZON ZİNCİRİ NÖBETİ ═══');
  yaz(`  şimdi: ${now.toISOString()}\n`);

  if (sezonlar.length === 0) {
    // Saf fonksiyon ÇIKMAZ — bu da bir bulgudur ve çağıran karar verir.
    // (İlk yazımda burada `process.exit` vardı: testten çağrıldığında
    // jest sürecini öldürürdü.)
    return [
      {
        agir: true,
        baslik: 'HİÇ SEZON TANIMI YOK — gelir hattı tamamen karanlık',
        kanit: 'SeasonDefinition tablosu boş',
        duzeltme: 'Sezon seed edilir; premiumPackKey + ASC ürünü zinciriyle.',
      },
    ];
  }

  for (const s of sezonlar) {
    const gecmis = s.endsAt <= now;
    const kalan = gecmis ? '' : `  (${saat(+s.endsAt - +now)} sa kaldı)`;
    yaz(
      `  ${s.code.padEnd(20)} ${s.status.padEnd(10)} active=${String(s.active).padEnd(6)}` +
        ` ${s.startsAt.toISOString().slice(0, 16)} → ${s.endsAt.toISOString().slice(0, 16)}${kalan}`,
    );
  }
  yaz('');

  // ── 1. ŞU AN ACTIVE bir sezon var mı ────────────────────────────────────
  const aktif = sezonlar.find(s => s.status === 'ACTIVE');
  if (!aktif) {
    bulgular.push({
      agir: true,
      baslik: 'ŞU AN AKTİF SEZON YOK — Highway Pass karanlık',
      kanit: 'status=ACTIVE olan hiçbir SeasonDefinition yok',
      duzeltme:
        'Devir koştu ama ardıl açılmadıysa `processSeasonRollover` yeniden koşturulur;\n' +
        '      ardıl HİÇ yoksa yeni sezon seed edilir (bu, Sezon 1 sessizliğinin sebebiydi).',
    });
  } else if (aktif.endsAt <= now) {
    bulgular.push({
      agir: true,
      baslik: `AKTİF SEZON SÜRESİ DOLMUŞ AMA HÂLÂ ACTIVE — devir koşmamış`,
      kanit: `${aktif.code} endsAt=${aktif.endsAt.toISOString()} < şimdi`,
      duzeltme: 'cron çalışmıyor olabilir; `season.rollover` log satırı aranır.',
    });
  } else {
    yaz(`  ✅ aktif sezon: ${aktif.code} (${saat(+aktif.endsAt - +now)} sa kaldı)`);
  }

  // ── 2. ARDIL var mı ve BOŞLUK bırakıyor mu ──────────────────────────────
  if (aktif) {
    const ardil = sezonlar
      .filter(s => s.status === 'SCHEDULED' && s.startsAt > aktif.startsAt)
      .sort((a, b) => +a.startsAt - +b.startsAt)[0];

    if (!ardil) {
      // ── ŞİDDET UFKA BAĞLI (2026-08-20) ─────────────────────────────────
      // Bulgu ASLA gizlenmez; yalnız AĞIRLIĞI devre kalan süreye bağlanır.
      //
      // 🔴 SEBEP, AYNI GÜN YAŞANARAK ÖĞRENİLDİ: bu bulgu koşulsuz `agir`di,
      // yani devre 29 gün varken de canlı bir kesintiyle AYNI şiddetteydi ve
      // `/health`i bir ay boyunca `degraded` tutuyordu. Aynı turda bitmiş
      // sezon pass'ini kapatırken yazdığım gerekçe birebir bunu yasaklıyor:
      // *"kalıcı `degraded` bir sağlık sinyalini gürültüye çevirir; gürültülü
      // sinyal göz ardı edilir ve BİR SONRAKİ gerçek ihlal onun içinde
      // kaybolur."* Kendi kuralımı kendi alarmımda çiğniyordum.
      //
      // ⚠ ZAYIFLATMA DEĞİL: ufuk İÇİNDE hâlâ `agir` — Sezon 1'i sessizce
      // kapatan vakayı bu alarm yakalar. Ufuk DIŞINDA da GÖRÜNÜR kalır
      // (bulgu listesinde, başlığıyla) — yalnız `/health` özetini kırmızıya
      // boyamaz. Eşik uydurulmadı: `storefront-guard`ın kendi
      // `SEZON_DEVIR_UYARI_MS`i (7 gün) ile AYNI.
      const kalanMs = +aktif.endsAt - +now;
      const ufukIcinde = kalanMs <= UFUK_MS;
      bulgular.push({
        agir: ufukIcinde,
        baslik: ufukIcinde
          ? 'ARDIL SEZON YOK — devir gecesinde gelir hattı SÜRESİZ kararır'
          : `ARDIL SEZON YOK (planlama) — devre ${saat(kalanMs)} sa var, ufuk ${UFUK_MS / 3600000} sa`,
        kanit: `${aktif.code} ${aktif.endsAt.toISOString()} tarihinde bitiyor, SCHEDULED ardıl yok`,
        duzeltme: 'Sezon seed edilir; `premiumPackKey` + ASC ürünü ZİNCİRİYLE birlikte.',
      });
    } else {
      // Boşluk = ardıl, aktif bittikten SONRA başlıyor.
      const bosluk = +ardil.startsAt - +aktif.endsAt;
      if (bosluk > 0) {
        bulgular.push({
          agir: true,
          baslik: `ZİNCİRDE BOŞLUK: ${saat(bosluk)} saat sezonsuz kalınacak`,
          kanit: `${aktif.code} biter ${aktif.endsAt.toISOString()} · ${ardil.code} başlar ${ardil.startsAt.toISOString()}`,
          duzeltme: `${ardil.code}.startsAt, ${aktif.code}.endsAt ile AYNI ana çekilir.`,
        });
      } else {
        yaz(`  ✅ ardıl zincirli: ${ardil.code} (boşluk yok)`);
      }
      if (!ardil.active) {
        bulgular.push({
          agir: true,
          baslik: `ARDIL SEZON active=false — devir olsa bile oyuncuya GÖRÜNMEZ`,
          kanit: `${ardil.code} active=false`,
          duzeltme: `${ardil.code}.active = true`,
        });
      }
    }
  }

  // ── 3-5. PREMIUM ZİNCİRİ: sezon → pack → Apple ürünü ────────────────────
  // Yalnız ŞU AN ve SONRASI için anlamlı; bitmiş sezonun zinciri denetlenmez.
  const ilgili = sezonlar.filter(s => s.endsAt > now);
  for (const s of ilgili) {
    if (!s.premiumPackKey) {
      bulgular.push({
        agir: true,
        baslik: `${s.code}: premiumPackKey YOK — premium şerit satılamaz`,
        kanit: 'SeasonDefinition.premiumPackKey null',
      });
      continue;
    }
    const pack = await prisma.packDefinition.findFirst({
      where: { key: s.premiumPackKey },
      select: { key: true, active: true, appleProductId: true },
    });
    if (!pack) {
      bulgular.push({
        agir: true,
        baslik: `${s.code}: premiumPackKey bir PackDefinition'a ÇÖZÜLMÜYOR`,
        kanit: `aranan key: ${s.premiumPackKey} → kayıt yok`,
        duzeltme: 'Pack seed edilir (`packdefinition.seed.json` kanonik kaynaktır).',
      });
      continue;
    }
    if (!pack.active) {
      bulgular.push({
        agir: true,
        baslik: `${s.code}: premium pack active=false — ÖLÜ BUTON`,
        kanit: `${pack.key} active=false`,
        duzeltme: `${pack.key}.active = true`,
      });
    }
    const sp = await prisma.storeProduct.findFirst({
      where: { appleProductId: pack.appleProductId },
      select: { appleProductId: true, status: true, productType: true },
    });
    if (!sp) {
      bulgular.push({
        agir: true,
        baslik: `${s.code}: pack'in Apple ürünü StoreProduct'ta YOK`,
        kanit: `appleProductId: ${pack.appleProductId}`,
      });
    } else if (sp.status !== 'ACTIVE') {
      bulgular.push({
        agir: true,
        baslik: `${s.code}: Apple ürünü ACTIVE değil (${sp.status})`,
        kanit: `${sp.appleProductId} status=${sp.status}`,
      });
    } else if (sp.productType !== 'NON_CONSUMABLE') {
      // Kayıtlı ders: Consumable olursa App Store aynı pass'i İKİNCİ kez satar,
      // sunucu grant'i idempotent olduğu için oyuncu öder ve HİÇBİR ŞEY ALMAZ.
      bulgular.push({
        agir: true,
        baslik: `${s.code}: Apple ürünü ${sp.productType} — NON_CONSUMABLE OLMALI`,
        kanit: `${sp.appleProductId} productType=${sp.productType}`,
        duzeltme:
          'Consumable pass, grant idempotent olduğu için oyuncunun ikinci kez\n' +
          '      ödeyip hiçbir şey almamasına yol açar. Product ID kalıcı yanar.',
      });
    } else {
      yaz(`  ✅ ${s.code}: pack ${pack.key} → ${sp.appleProductId} (ACTIVE NON_CONSUMABLE)`);
    }
  }

  // ══ ŞERİDİN İÇİ — 2026-08-25 ═════════════════════════════════════════════
  // Zincir "sezon var mı, satılabilir mi" sorusunu çözdü. Ama ŞERİDİN İÇİ
  // hiç denetlenmiyordu ve ölçüm iki kusur buldu (prod, season_2 CANLI):
  //
  //   · PREMIUM şeridinin 50 kademesinin 44'ünde `itemsJson` BOŞ. Oyuncu
  //     $4.99 ödüyor, Gold alıyor ama ITEM ekseni neredeyse yok — ve
  //     Reader'ın KAZANIM YASASI ("oyuncular LFA combo · ödül · zincir ·
  //     streak · quest · Highway Pass ile ELDE EDECEK") tam da bunu ister.
  //   · `maxTier 50 × xpPerTier 1000 = 50.000 HXP`. S1 ölçümü: 71 kayıtta
  //     EN İYİ oyuncu 17.820 HXP'de kaldı (tier 17) — üst 33 kademe hiç
  //     görünmedi. Ulaşılamayan tavan bir vaat değil, sessiz bir yalandır.
  //
  // ⚠ AKTİF SEZON UYARIDIR, ZORUNLU DEĞİL (`agir: false`).
  //   Gerekçe: aktif sezonun ekonomisi CANLI BİR SÖZLEŞMEDİR — season_2'nin
  //   ödemeli bir premium müşterisi var ve 16 ödül claim edilmiş. Ortasında
  //   xpPerTier düşürmek herkesi anında tier atlatır; boş kademeye item
  //   eklemek ise ZATEN CLAIM ETMİŞ oyuncunun alamayacağı bir vaat üretir.
  //   ⇒ Kusur SCHEDULED sezonda kapatılır (season_3 seed'i ikisini de
  //     düzeltmiş: xpPerTier 400 · itemsJson dolu). Nöbet bir sonrakinin
  //     aynı kusurla doğmasını engeller.
  const ULASILABILIR_TAVAN = 25_000; // S1 ölçümü 17.820 × ~1,4 emniyet payı
  // Bitmiş sezonun içi denetlenmez — zincir kuralının aynısı (`ilgili`).
  for (const s of ilgili) {
    const zorunlu = s.status === 'SCHEDULED';
    const etiket = zorunlu ? '' : ' (aktif sezon — UYARI)';

    const gereken = s.maxTier * s.xpPerTier;
    if (gereken > ULASILABILIR_TAVAN) {
      bulgular.push({
        agir: zorunlu,
        baslik: `${s.code}: TAVAN ULAŞILAMAZ — ${s.maxTier} tier × ${s.xpPerTier} HXP = ${gereken}${etiket}`,
        kanit: `S1 ölçümü: 71 ilerleme kaydında en iyi oyuncu 17.820 HXP (tier 17/50).`,
        duzeltme: `xpPerTier ≤ ${Math.floor(ULASILABILIR_TAVAN / s.maxTier)} olmalı. Ulaşılamayan kademe bir ödül değil, gösterilen ama verilmeyen bir vaattir.`,
      });
    }

    const premTiers = await prisma.seasonRewardTier.findMany({
      where: { seasonId: s.id, track: 'PREMIUM' },
      select: { tier: true, itemsJson: true },
    });
    if (premTiers.length > 0) {
      const bos = premTiers.filter(
        (t) => !t.itemsJson || (Array.isArray(t.itemsJson) && t.itemsJson.length === 0),
      );
      if (bos.length > premTiers.length / 2) {
        bulgular.push({
          agir: zorunlu,
          baslik: `${s.code}: PREMIUM şeridin ${bos.length}/${premTiers.length} kademesi ITEMSİZ${etiket}`,
          kanit: `Ödenen şeridin yarısından fazlası yalnız Gold taşıyor.`,
          duzeltme:
            'KAZANIM YASASI (Reader): içerik oyuncuya kazanımla verilir — ' +
            'Highway Pass o kanallardan biridir. Gold tek başına "kazanılan bir şey" değil, bir sayıdır.',
        });
      }
    }
  }

  return bulgular;
}
