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
/** Emniyet payı — en iyi oyuncunun hızını tavan saymak, tavanı TEK kişiye
 *  bağlar. Pay, "en iyiye yakın oynayan" bandını da erişilebilir tutar. */
const TAVAN_EMNIYET = 1.4;

/**
 * Ulaşılabilir tavanı CANLI VERİDEN ölçer — sabitten değil.
 *
 * Yöntem: biten ve aktif sezonların EN İYİ ilerlemesini, o sezonun O ANA KADAR
 * geçen gün sayısına böler ⇒ günlük hız. En yüksek günlük hız alınır (en iyi
 * oyuncu neyi başarabiliyor) ve emniyet payıyla çarpılır.
 *
 * ⚠ NEDEN "en iyi", "ortalama" değil: soru *"herkes tavanı görür mü"* değil,
 * *"tavan HİÇ görülebilir mi"* — ulaşılamayan bir kademe, en iyi oyuncunun
 * bile ulaşamadığı kademedir.
 *
 * ⚠ VERİ YOKSA `null` DÖNER ve hüküm VERİLMEZ. Ölçemediğini "ihlal" diye
 * basmak, ölçmemekten kötüdür — yanlış alarm gerçek alarmı gizler.
 */
async function olcUlasilabilirTavan(): Promise<{ gunlukHiz: number; kaynak: string } | null> {
  const sezonlar = await prisma.seasonDefinition.findMany({
    where: { status: { in: ['ACTIVE', 'ENDED'] } },
    select: { id: true, code: true, startsAt: true, endsAt: true, status: true },
  });
  let enIyi: { gunlukHiz: number; kaynak: string } | null = null;
  const simdi = Date.now();
  for (const s of sezonlar) {
    const top = await prisma.userSeasonProgress.findFirst({
      where: { seasonId: s.id },
      orderBy: { xp: 'desc' },
      select: { xp: true },
    });
    if (!top || top.xp <= 0) continue;
    // Aktif sezonda ŞİMDİYE kadar geçen süre; bitmişte tüm pencere.
    const bitis = s.status === 'ACTIVE' ? Math.min(simdi, s.endsAt.getTime()) : s.endsAt.getTime();
    const gun = Math.max(0.5, (bitis - s.startsAt.getTime()) / 86_400_000);
    const hiz = (top.xp / gun) * TAVAN_EMNIYET;
    if (!enIyi || hiz > enIyi.gunlukHiz) {
      enIyi = {
        gunlukHiz: hiz,
        kaynak: `${s.code} · en iyi ${top.xp} HXP / ${gun.toFixed(1)} gün`,
      };
    }
  }
  return enIyi;
}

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
  //   ⇒ Kusur SCHEDULED sezonda kapatılır. Nöbet bir sonrakinin aynı kusurla
  //     doğmasını engeller.
  //
  // 🔴 VE BU YORUMUN KENDİSİ BAYATTI (düzeltildi 2026-08-25). Eskiden
  // *"season_3 seed'i İKİSİNİ DE düzeltmiş: xpPerTier 400 · itemsJson dolu"*
  // diyordu. Prod ölçümü yarısını çürüttü:
  //   · xpPerTier 400 ✅ DOĞRU (tavan 20.000)
  //   · itemsJson **DOLU DEĞİL** — season_3 de tam olarak season_2 gibi:
  //     PREMIUM 50 kademenin yalnız **6'sında** item var (tier 5·10·20·30·40·50)
  //     ve o item de `REFINEMENT_BOOST_SCROLL`, yani bir SARF malzemesi.
  // Yorum "düzeltildi" derken nöbet aynı anda "44/50 itemsiz" diyordu —
  // ikisi aynı dosyada, birbirini görmeden. Bir yorumun kodu taklit etmesi
  // bu deponun kayıtlı kusurudur ([[feedback_yokluk_iddiasi]]).
  // 🔴 SABİT KALDIRILDI (2026-08-25) — NÖBETİN KENDİSİ BAYAT KONUŞUYORDU.
  //
  // Eski hâl: `const ULASILABILIR_TAVAN = 25_000; // S1 ölçümü 17.820 × ~1,4`.
  // Bu sayı S1'in kapanışında DONDU ve bir daha ölçülmedi. S2 ölçümü (bugün,
  // prod) onu çürüttü: sezonun **6. gününde** en iyi oyuncu **8.840 HXP** —
  // günlük ~1.473 ⇒ 30 günde ~44.200. Yani S2'de tavan S1'dekinden **iki
  // kattan fazla** yakın, ama nöbet hâlâ S1'in hızıyla hüküm veriyordu.
  //
  // Bu, bu deponun kayıtlı kusur sınıfı ([[feedback_vakum_basari]] ailesi):
  // *araç koştu, sayı üretti, ve sayı bayat bir referansa dayanıyordu.* Ve
  // yanlış alarm bedava değildir — sürekli kırmızı bir bulgu, bir sonraki
  // GERÇEK bulguyu kendi gürültüsünde saklar (aynı ders `storefront` tarafında
  // da bugün yaşandı).
  //
  // YENİ HÂL: tavan CANLI VERİDEN türetilir — geçmiş/aktif sezonların gerçek
  // GÜNLÜK hızı ölçülür, denetlenen sezonun KENDİ süresiyle çarpılır.
  // ⚠ Veri yoksa hüküm VERİLMEZ (sabite düşülmez): ölçemediğini "ihlal" diye
  //   basmak, ölçmemekten kötüdür.
  const ulasilabilirTavan = await olcUlasilabilirTavan();
  // Bitmiş sezonun içi denetlenmez — zincir kuralının aynısı (`ilgili`).
  for (const s of ilgili) {
    const zorunlu = s.status === 'SCHEDULED';
    const etiket = zorunlu ? '' : ' (aktif sezon — UYARI)';

    const gereken = s.maxTier * s.xpPerTier;
    // Sezonun KENDİ penceresi — 30 günlük bir sezonla 7 günlük bir sezon aynı
    // tavanı hak etmez.
    const gunSayisi = Math.max(
      1,
      (s.endsAt.getTime() - s.startsAt.getTime()) / 86_400_000,
    );
    if (ulasilabilirTavan && gereken > ulasilabilirTavan.gunlukHiz * gunSayisi) {
      const erisilir = Math.floor(ulasilabilirTavan.gunlukHiz * gunSayisi);
      bulgular.push({
        agir: zorunlu,
        baslik: `${s.code}: TAVAN ULAŞILAMAZ — ${s.maxTier} tier × ${s.xpPerTier} HXP = ${gereken}${etiket}`,
        kanit:
          `CANLI ÖLÇÜM (${ulasilabilirTavan.kaynak}): en iyi oyuncu günlük ` +
          `~${Math.round(ulasilabilirTavan.gunlukHiz)} HXP ⇒ ${Math.round(gunSayisi)} günde ` +
          `~${erisilir} (tier ${Math.floor(erisilir / s.xpPerTier)}/${s.maxTier}). ` +
          `⚠ Emniyet payı ×${TAVAN_EMNIYET} dahildir.`,
        duzeltme:
          `xpPerTier ≤ ${Math.max(1, Math.floor(erisilir / s.maxTier))} olmalı. ` +
          `Ulaşılamayan kademe bir ödül değil, gösterilen ama verilmeyen bir vaattir.`,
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
