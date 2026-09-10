/**
 * ETKİNLİK DEVRİ — HAT ÜRETİM RİTMİ (F09.4, 2026-09-09)
 *
 * ═══ NEDEN VAR ═══════════════════════════════════════════════════════════
 * FAZ-4 Live Events'in kodu uçtan uca hazırdı (enroll · server-authoritative
 * skor · rank-based idempotent settle · leaderboard · WS fanout) ama hattı
 * ÜRETEN hiçbir şey yoktu:
 *   · `reconcileEvents` yalnız bir DURUM MAKİNESİDİR — SCHEDULED→ACTIVE→
 *     SETTLING→ENDED. Pencereyi kimse YENİDEN AÇMIYOR.
 *   · Tek üretim yolu insan eliydi: `scripts/etkinlik-penceresi-tazele.ts`
 *     (`ALLOW_WRITE=1` ister). Yani "ritim" bir cron değil, BİRİNİN
 *     HATIRLAMASIYDI.
 * Prod ölçümü (salt-okur, script başlığında yazılı): `EVENTS_ENABLED` %100
 * AÇIK, üç tanımın üçü de 15-19 gün önce ENDED. Oyuncu Events'e giriyor ve
 * boş görüyor; `getEventDetail`in sattığı etkinlik-etiketli paketlere giden
 * TEK yol kapalı. 19 gün boyunca hiçbir satır bunu söylemedi.
 *
 * ═══ 🔴 NEDEN "YERİNDE PENCERELEME" DEĞİL, YENİ OCCURRENCE ═══════════════
 * İlk tasarım elle koşan script'in davranışını cron'a taşımaktı: AYNI satırın
 * `startsAt/endsAt`ini bir sonraki hafta sonuna çekmek. ÖLÇÜM ÇÜRÜTTÜ — o
 * yol SESSİZ KAYIP üretir ve script bugün o kusuru taşıyor:
 *
 *   1. ÖDÜL ÖDENMEZ. `settleEvent` ödülü
 *      `idempotencyKey: \`event:<eventId>:<userId>\`` ile veriyor. Satır aynı
 *      kaldığı için `eventId` de aynı kalır ⇒ önceki turda ödül almış bir
 *      oyuncu, YENİ turu kazandığında `applyMutation` `{ replayed: true }`
 *      döner ve HİÇBİR ŞEY VERMEZ (economy.service: `createMany
 *      skipDuplicates` → mevcut satır geri okunur). `settleEvent` dönüşteki
 *      `replayed`i OKUMUYOR: `settledRank` yazılır, oyuncu kazanan görünür,
 *      kasa hiç açılmaz. Kimse bağırmaz.
 *   2. SKOR MİRAS KALIR. `UserLiveEventEntry` satırları event'e bağlıdır;
 *      pencere taşınınca eski skorlar duruyor ⇒ yeni tur "önden başlamış"
 *      bir tabloyla açılır. Yarışın kendisi sahte olur.
 *
 * Bu yüzden devir, bitmiş tanımın YENİ BİR OCCURRENCE'ını doğurur:
 *   · yeni `id`  ⇒ ödül anahtarı yeni ⇒ kazanan gerçekten ödenir,
 *   · yeni satır ⇒ skor tablosu boş,
 *   · eski satır ENDED kalır ⇒ geçmiş leaderboard silinmez
 *     ([[feedback_transform_dont_delete]]).
 *
 * ⚠ BU "YENİ İÇERİK ÜRETMEK" DEĞİLDİR. `title · theme · type · scoreMetric ·
 * rewardConfigJson · goalTarget` kaynaktan BİREBİR kopyalanır. Yeni ödül
 * tablosu, yeni fiyat, yeni hedef YAZILMAZ — o bir LiveOps kararıdır.
 *
 * ═══ MÜHÜR: AÇMAK BİR KARARDIR, PENCERE BİR OLGUDUR ══════════════════════
 * `season-rollover.job.ts`in yazılı doktrini burada da geçerlidir. `active`
 * bayrağı admin'in dark-launch kararıdır:
 *   · yalnız `active: true` tanımlar devre girer,
 *   · `active: false` bir tanım ne KAYNAK olur ne de KOPYASI doğar,
 *   · bu iş hiçbir satırın `active`ini `false → true` çevirmez.
 * Kopya `active`ini kaynağından alır (süzgeç zaten `true`), yani kimsenin
 * vermediği bir af çıkmaz.
 *
 * ═══ İŞİN KENDİSİ KARANLIK DOĞAR ═════════════════════════════════════════
 * `EVENT_ROTATION_ENABLED === 'true'` olmadan HİÇBİR SATIR YAZILMAZ. Kod
 * canlıda olmak, canlıda çalışmak DEĞİLDİR
 * ([[feedback_canlida_kurulu_calisti_degil]]); açılış ayrı ve açık bir
 * karardır. Kapalıyken iş yine de koşar ve takvim boşsa BUNU SÖYLER —
 * "kapalı" ile "bozuk" aynı şekle sahip olamaz.
 *
 * ═══ SAHTE KITLIK YOK ════════════════════════════════════════════════════
 * Pencere ÇALIŞMA ANINDA hesaplanır (bir sonraki Cuma 18:00 UTC → Pazar
 * 22:00 UTC — politika `scripts/etkinlik-penceresi-tazele.ts`ten taşındı) ve
 * gerçek `startsAt/endsAt`e yazılır. Uydurma aciliyet, geri sayım vaadi ya da
 * "son X saat" metni bu işin çıktısı DEĞİLDİR.
 */

import { Prisma } from '@prisma/client';
import prisma from '../core/config/db';
import logger from '../core/config/logger';

// Devri açan tek anahtar: ortam değişkeni `process.env.EVENT_ROTATION_ENABLED`
// (bayrak tablosu DEĞİL). Yokken iş salt-okurdur. Adı bir sabitte taşınmaz:
// bayrak-seed nöbeti env'i ERİŞİM YOLUNDAN ayırır (`process.env.X`), tırnaklı
// bir sabit onu bayrak sanırdı (2026-09-11).

/**
 * Occurrence ayıracı. `code` @unique olduğu için her tur yeni bir kod ister;
 * `--` seçildi çünkü (a) URL-güvenlidir (`/events/:code`), (b) bugünkü hiçbir
 * kodda geçmiyor (`double_yield_weekend` · `trading_cup_launch` ·
 * `lfa_tournament_launch`), yani AİLE ADI belirsizliğe düşmez.
 */
export const AILE_AYIRACI = '--';

export type DevirNedeni = 'karanlik' | 'aktif-var' | 'aday-yok' | 'devredildi';

export interface EtkinlikDevriSonucu {
  /** `false` = iş koştu ama SONUÇ SAĞLIKSIZ (vakum). Çağıran BUNU okur. */
  ok: boolean;
  neden: DevirNedeni;
  /** Doğan yeni occurrence sayısı. */
  dogan: number;
  /** Devre girebilecek aile sayısı (bitmiş + açık tanım). */
  aday: number;
  /** Zaten kuyrukta/sahada olduğu için atlanan aileler. */
  atlanan: string[];
  pencere: { basla: string; bit: string } | null;
}

/**
 * Bir sonraki Cuma 18:00 UTC → Pazar 22:00 UTC. ÇALIŞMA ANINDA hesaplanır —
 * böylece politika bayatlamaz (script'teki `haftaSonuPenceresi`nin ikizi).
 */
export function haftaSonuPenceresi(now: Date): { basla: Date; bit: Date } {
  const basla = new Date(now);
  const gun = (5 - basla.getUTCDay() + 7) % 7 || 7; // 5 = Cuma
  basla.setUTCDate(basla.getUTCDate() + gun);
  basla.setUTCHours(18, 0, 0, 0);
  const bit = new Date(basla);
  bit.setUTCDate(bit.getUTCDate() + 2);
  bit.setUTCHours(22, 0, 0, 0);
  return { basla, bit };
}

/** `double_yield_weekend--2026-09-11` → `double_yield_weekend`. */
export function aileKodu(code: string): string {
  const i = code.indexOf(AILE_AYIRACI);
  return i < 0 ? code : code.slice(0, i);
}

/** `<aile>--YYYY-MM-DD` — DETERMİNİSTİK: aynı pencerede ikinci koşum aynı kodu üretir. */
export function occurrenceKodu(aile: string, basla: Date): string {
  return `${aile}${AILE_AYIRACI}${basla.toISOString().slice(0, 10)}`;
}

export async function processEventRotation(now: Date = new Date()): Promise<EtkinlikDevriSonucu> {
  const bos = (neden: DevirNedeni, ok = true): EtkinlikDevriSonucu => ({
    ok,
    neden,
    dogan: 0,
    aday: 0,
    atlanan: [],
    pencere: null,
  });

  // ── ① ŞU AN DÖNEN BİR HAT VAR MI ────────────────────────────────────────
  // Dört koşul birden: durum + admin bayrağı + pencerenin İÇİ. Yalnız
  // `status: 'ACTIVE'` bakmak yetmez — reconciler gecikirse süresi dolmuş bir
  // satır hâlâ ACTIVE görünür ve devir sessizce atlanırdı.
  const acikHat = await prisma.liveEvent.count({
    where: { status: 'ACTIVE', active: true, startsAt: { lte: now }, endsAt: { gt: now } },
  });
  if (acikHat > 0) return bos('aktif-var');

  // ── ② KARANLIK KAPISI ───────────────────────────────────────────────────
  // Takvim BOŞ ve devir KAPALI: bu bilinerek seçilmiş bir durum olabilir, ama
  // sessiz kalamaz — `cron:...duration` satırı işin koştuğunu söyler, neden
  // hiçbir şey yapmadığını söylemez ([[feedback_vakum_basari]]).
  if (process.env.EVENT_ROTATION_ENABLED !== 'true') {
    logger.info('events.rotation.dark', {
      acikHat: 0,
      neden: 'ortam anahtarı EVENT_ROTATION_ENABLED true değil — takvim boş ama devir KAPALI (açılış ayrı bir karardır)',
    });
    return bos('karanlik');
  }

  const { basla, bit } = haftaSonuPenceresi(now);
  const pencere = { basla: basla.toISOString(), bit: bit.toISOString() };

  // ── ③ MEŞGUL AİLELER ────────────────────────────────────────────────────
  // Bir ailenin ENDED OLMAYAN tek bir occurrence'ı bile varsa o aile devre
  // girmez:
  //   · SCHEDULED → kuyrukta zaten var, ikinci satır çift yarış üretir,
  //   · ACTIVE    → (① yüzünden pencere dışı) ama yine de sahada,
  //   · SETTLING  → ÖDÜLÜ HÂLÂ DAĞITILIYOR. Yeni tur açmak, yarım kalmış bir
  //                 dağıtımın üstüne yeni bir yarış bindirir.
  // `active` süzgeci BİLEREK YOK: karanlık bir kuyruk satırı da kuyruktur;
  // muhafazakâr taraf DAHA AZ satır doğurmaktır.
  const mesgul = await prisma.liveEvent.findMany({
    where: { status: { not: 'ENDED' } },
    select: { code: true },
  });
  const mesgulAileler = new Set(mesgul.map(m => aileKodu(m.code)));

  // ── ④ ADAYLAR: bitmiş VE admin'in AÇIK bıraktığı tanımlar ───────────────
  const bitmisler = await prisma.liveEvent.findMany({
    where: { status: 'ENDED', active: true },
    orderBy: { endsAt: 'desc' },
  });

  // Aile başına EN SON biten occurrence kaynak olur (aksi hâlde her tur hem
  // atadan hem torundan satır doğar — kod uzayı ikiye katlanırdı).
  const kaynaklar = new Map<string, (typeof bitmisler)[number]>();
  for (const e of bitmisler) {
    const aile = aileKodu(e.code);
    if (!kaynaklar.has(aile)) kaynaklar.set(aile, e);
  }

  const atlanan: string[] = [];
  let dogan = 0;

  for (const [aile, kaynak] of kaynaklar) {
    if (mesgulAileler.has(aile)) {
      atlanan.push(aile);
      continue;
    }
    const kod = occurrenceKodu(aile, basla);
    try {
      // ⚠ PER-KALEM `catch`: bir tanımın arızası (ör. kod çakışması) diğer
      // ailelerin turunu düşürmez — bu depodaki gözetimsiz iş deseni
      // (`events.reconcileEvents` · `vip.grantMonthlyStipend`).
      const yeni = await prisma.liveEvent.create({
        data: {
          code: kod,
          // ── İÇERİK KOPYALANIR, ÜRETİLMEZ ──────────────────────────────
          title: kaynak.title,
          theme: kaynak.theme,
          type: kaynak.type,
          scoreMetric: kaynak.scoreMetric,
          goalTarget: kaynak.goalTarget,
          ...(kaynak.rewardConfigJson !== null
            ? { rewardConfigJson: kaynak.rewardConfigJson as Prisma.InputJsonValue }
            : {}),
          // ── DURUM: SCHEDULED yazılır, ACTIVE değil ────────────────────
          // Durumu `reconcileEvents` çevirir; doğrudan ACTIVE yazmak state
          // machine'i atlar ve pencereden ÖNCE hattı açardı.
          status: 'SCHEDULED',
          // ── MÜHÜR: kaynağından miras; bu iş hiçbir şeyi AÇMAZ ─────────
          active: kaynak.active,
          startsAt: basla,
          endsAt: bit,
        },
        select: { id: true, code: true },
      });
      dogan++;
      logger.info('events.rotation.born', {
        aile,
        kaynakKod: kaynak.code,
        yeniKod: yeni.code,
        pencere,
        neden: 'bitmiş tanımın yeni occurrence\'ı — içerik kopya, skor tablosu BOŞ',
      });
    } catch (err) {
      // Deterministik kod sayesinde en olası hata "aynı pencerede zaten
      // doğmuş"tur (P2002) — bu bir arıza değil, İDEMPOTENSİN kendisidir.
      const zatenVar =
        err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002';
      if (zatenVar) {
        atlanan.push(aile);
        continue;
      }
      logger.error('events.rotation.born_failed', {
        aile,
        kod,
        err: err instanceof Error ? err.message : String(err),
      });
    }
  }

  if (dogan === 0) {
    // 🔴 VAKUM AYRIMI: "hiçbir şey doğmadı" iki farklı gerçeğin aynı şeklidir.
    //   · kuyrukta/sahada bir şey VARSA  → sağlıklı NO-OP,
    //   · hiçbir aile yoksa              → tablo fiilen boş, devir de
    //     doldurmaz (YARATMAK bu işin değil LiveOps'un kararı) ⇒ BAĞIR.
    if (kaynaklar.size === 0 && mesgulAileler.size === 0) {
      logger.error('events.rotation.vacuum', {
        pencere,
        neden:
          'devre girebilecek TEK bir açık tanım yok — LiveEvent tablosu boş ya da ' +
          'tümü active:false. Takvim süresiz karanlık; yeni tanım üretmek bu işin işi DEĞİL.',
      });
      return { ok: false, neden: 'aday-yok', dogan: 0, aday: 0, atlanan, pencere };
    }
    return { ok: true, neden: 'aday-yok', dogan: 0, aday: kaynaklar.size, atlanan, pencere };
  }

  return { ok: true, neden: 'devredildi', dogan, aday: kaynaklar.size, atlanan, pencere };
}
