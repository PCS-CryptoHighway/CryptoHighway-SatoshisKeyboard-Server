/**
 * SEZON ZİNCİRİ NÖBETİ — SALT OKUR (2026-08-19).
 *
 *   set -a && . ./.env && set +a && npx tsx scripts/season-chain-check.ts
 *
 * ═══ NEDEN VAR ════════════════════════════════════════════════════════════
 * Highway Pass, kataloğun **tek tekrarlanan gelir hattı**. Ve Sezon 1 bir kez
 * SESSİZCE kapandı: 61 ilerleme, **0 premium sahibi, 0 PREMIUM claim** — çünkü
 * ürün Apple tarafında hiç var olmamıştı ve HİÇBİR KAPI bunu sormuyordu.
 *
 * `season-rollover.job` artık hatayı yutmuyor ve `season.rollover.gap` alarmı
 * var — ama o alarm YALNIZ DEVİR ANINDA çalar. Devirden önce "hazır mıyız",
 * devirden sonra "gerçekten oldu mu" sorularının cevabı hiçbir yerde yoktu.
 * Bu script o iki soruyu HER AN sorulabilir hâle getirir.
 *
 * ── ZİNCİRİN BEŞ HALKASI (biri kopuksa gelir hattı kararır) ────────────────
 *   1. ŞU AN bir ACTIVE sezon var mı
 *   2. ARDIL bir SCHEDULED sezon var mı ve penceresi BOŞLUK bırakmıyor mu
 *   3. Her sezonun `premiumPackKey`i bir PackDefinition'a çözülüyor mu
 *   4. O PackDefinition `active` mi
 *   5. Onun `appleProductId`si StoreProduct'ta var ve ACTIVE mi
 *
 * ⚠ DÜRÜST SINIR: bu script YEREL VERİTABANINI okur. "Apple gerçekten
 * satabiliyor mu" AYRI bir sorudur ve `asc-catalog-reconcile.ts` onu sorar.
 * İkisi birbirinin yerine geçmez — bu deponun kayıtlı dersi: *"backend hazır"
 * ile "Apple satabilir" AYNI ŞEY DEĞİL* (kalkanın kör noktası buydu ve
 * iki kez ısırdı).
 *
 * HİÇBİR ŞEY YAZMAZ. Uyuşmazlıkta exit 1.
 */
import prisma from '../src/core/config/db';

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
      code: true,
      status: true,
      active: true,
      startsAt: true,
      endsAt: true,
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
      bulgular.push({
        agir: true,
        baslik: 'ARDIL SEZON YOK — devir gecesinde gelir hattı SÜRESİZ kararır',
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

  return bulgular;
}

/** CLI kabuğu — saf denetimi koşar, basar, uyuşmazlıkta exit 1. */
async function main(): Promise<void> {
  const bulgular = await seasonChainFindings();
  console.log('');
  if (bulgular.length === 0) {
    console.log('✅ ZİNCİR TAM — aktif sezon · zincirli ardıl · premium yolu satılabilir.');
    console.log('   ⚠ Bu YEREL veritabanıdır. "Apple gerçekten satabiliyor mu" ayrı');
    console.log('     sorudur: `asc-catalog-reconcile.ts`.');
    await prisma.$disconnect();
    return;
  }
  console.log(`🔴 ${bulgular.length} BULGU:\n`);
  for (const b of bulgular) {
    console.log(`  ▸ ${b.baslik}`);
    console.log(`    kanıt   : ${b.kanit}`);
    if (b.duzeltme) console.log(`    düzeltme: ${b.duzeltme}`);
    console.log('');
  }
  await prisma.$disconnect();
  process.exit(1);
}

// Yalnız DOĞRUDAN çalıştırıldığında CLI koşar — import edildiğinde (test)
// hiçbir yan etki üretmez.
if (require.main === module) {
  main().catch(async e => {
  console.error('🔴', e?.message ?? e);
    await prisma.$disconnect().catch(() => undefined);
    process.exit(1);
  });
}
