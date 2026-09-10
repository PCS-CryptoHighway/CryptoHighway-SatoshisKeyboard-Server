/**
 * ETKİNLİK DEVRİ + BOŞLUK ALARMI — F09.4 nöbeti (2026-09-09)
 *
 * ═══ NEYİ ÇİVİLER ════════════════════════════════════════════════════════
 * FAZ-4'ün kodu hazırdı ama hattı ÜRETEN hiçbir şey yoktu: `reconcileEvents`
 * yalnız bir durum makinesi, tek üretim yolu elle koşulan bir script. Prod'da
 * üç tanımın üçü de 15-19 gün önce ENDED oldu, `EVENTS_ENABLED` %100 açıktı
 * ve **19 gün boyunca hiçbir satır bunu söylemedi.**
 *
 * Bu dosya iki kapıyı çiviler:
 *   A) `processEventRotation` — bitmiş tanımın YENİ occurrence'ını doğurur
 *      (karanlık doğar · mühre dokunmaz · içerik kopyalar, üretmez · skor
 *      tablosunu miras BIRAKMAZ · idempotenttir · vakumda bağırır)
 *   B) `reconcileEvents` boşluk alarmı — açık hat 0 iken SÖYLER
 *      (emsal: `season.rollover.gap`)
 *
 * ═══ ORTAM ÖN KOŞULU ═════════════════════════════════════════════════════
 * Her iki kapı da TABLO-GENELİ sorgular ("takvimde açık hat var mı"), yalnız
 * bu dosyanın fixture'larına değil — takvim zaten globaldir. Bu yüzden süit
 * her testten önce `LiveEvent` tablosunu boşaltır. Güvenli: entry'ler
 * `onDelete: Cascade`, `CaravanItem.liveEventId` `onDelete: SetNull`.
 * (Emsal ve gerekçe: `tests/faz3/season-rollover-failure.test.ts` →
 * "başka bir süitin bıraktığı tek satır senaryoyu sessizce değiştirir".)
 */
import fs from 'fs';
import path from 'path';
import prisma from '../../src/core/config/db';
import logger from '../../src/core/config/logger';
import {
  processEventRotation,
  haftaSonuPenceresi,
  occurrenceKodu,
  aileKodu,
} from '../../src/jobs/event-rotation.job';
import { reconcileEvents, boslukAlarminiSifirla } from '../../src/features/events/events.service';

const SIMDI = new Date('2026-09-09T12:00:00Z'); // Çarşamba
const PENCERE = haftaSonuPenceresi(SIMDI); // Cuma 2026-09-11 18:00Z → Pazar 13 22:00Z

const AILE_A = 'evrot_alfa';
const AILE_B = 'evrot_beta';
const AILE_KARANLIK = 'evrot_karanlik';

const ODUL_TABLOSU = [
  { rankStart: 1, rankEnd: 1, gold: 1000 },
  { rankStart: 2, rankEnd: 3, gold: 400 },
];

interface EtkinlikYama {
  status?: string;
  active?: boolean;
  startsAt?: Date;
  endsAt?: Date;
}

async function etkinlikKur(code: string, yama: EtkinlikYama = {}) {
  return prisma.liveEvent.create({
    data: {
      code,
      title: `${code} başlığı`,
      theme: 'tema-x',
      type: 'LFA_TOURNAMENT',
      scoreMetric: 'OMEGATSU_COMPLETE',
      goalTarget: 4242,
      rewardConfigJson: ODUL_TABLOSU,
      status: yama.status ?? 'ENDED',
      active: yama.active ?? true,
      startsAt: yama.startsAt ?? new Date('2026-08-21T18:00:00Z'),
      endsAt: yama.endsAt ?? new Date('2026-08-23T22:00:00Z'),
    },
  });
}

/** Devri AÇAN tek anahtar; her test kendi kapısını açıp kapatır. */
function devriAc(acik: boolean) {
  if (acik) process.env.EVENT_ROTATION_ENABLED = 'true';
  else delete process.env.EVENT_ROTATION_ENABLED;
}

/** `logger` çağrılarının TAM metni — mesaj ilk argümanda mı detayda mı VARSAYILMAZ. */
function satirlar(spy: jest.SpyInstance): string[] {
  return (spy.mock.calls as unknown[][]).map(c =>
    c.map((x: unknown) => (typeof x === 'string' ? x : JSON.stringify(x))).join(' '),
  );
}

const kodlar = async () =>
  (await prisma.liveEvent.findMany({ select: { code: true }, orderBy: { code: 'asc' } })).map(
    e => e.code,
  );

/**
 * ISINMA — Prisma motorunun ilk bağlantısı bu kutuda ~10-15 sn sürüyor ve
 * ilk `beforeEach` 15 sn'lik varsayılan tavana takılıyordu. Maliyet TESTİN
 * DEĞİL, SOĞUK BAŞLAMANIN; bu yüzden kendi tavanıyla ayrı bir hook'a alındı
 * (jest.config'in kendi notu: "ağır seed yapan hook'lar kendi değerini verir").
 */
beforeAll(async () => {
  await prisma.$connect();
  await prisma.liveEvent.count();
}, 60000);

beforeEach(async () => {
  await prisma.liveEvent.deleteMany({});
  boslukAlarminiSifirla();
  devriAc(false);
});

afterAll(async () => {
  await prisma.liveEvent.deleteMany({});
  devriAc(false);
  await prisma.$disconnect();
});

describe('A · ETKİNLİK DEVRİ — processEventRotation', () => {
  it('§0 · VAKUM: fixture GERÇEKTEN kuruldu ve pencere hesabı doğru', async () => {
    await etkinlikKur(AILE_A);
    await etkinlikKur(AILE_KARANLIK, { active: false });
    expect(await kodlar()).toEqual([AILE_A, AILE_KARANLIK]);
    // Politika kaynağı `scripts/etkinlik-penceresi-tazele.ts` ile aynı:
    // bir sonraki Cuma 18:00 UTC → Pazar 22:00 UTC.
    expect(PENCERE.basla.toISOString()).toBe('2026-09-11T18:00:00.000Z');
    expect(PENCERE.bit.toISOString()).toBe('2026-09-13T22:00:00.000Z');
    // Aile ayıracı geriye dönük uyumlu: ayıraçsız kod KENDİ ailesidir.
    expect(aileKodu(AILE_A)).toBe(AILE_A);
    expect(aileKodu(occurrenceKodu(AILE_A, PENCERE.basla))).toBe(AILE_A);
  });

  it('🔴 Y1 · KARANLIK DOĞAR: anahtar yokken TEK SATIR yazılmaz', async () => {
    await etkinlikKur(AILE_A);
    const once = await kodlar();

    const r = await processEventRotation(SIMDI);

    expect(r.neden).toBe('karanlik');
    expect(r.dogan).toBe(0);
    // "Kod canlıda ≠ canlıda çalıştı": kayıt kurulu olabilir, yazma kapalıdır.
    expect(await kodlar()).toEqual(once);
  });

  it('🟢 KONTROL ÖRNEĞİ · Y2 · AÇIK HAT VARKEN DEVİR NO-OP', async () => {
    // Bu test, mutasyonların HEDEFİ DEĞİL: her mutasyonda YEŞİL kalmalı.
    // Kırılırsa mutasyon "kuralı" değil işin tamamını bozmuş demektir.
    devriAc(true);
    await etkinlikKur(AILE_A); // bitmiş — normalde devre girerdi
    await etkinlikKur(AILE_B, {
      status: 'ACTIVE',
      startsAt: new Date('2026-09-08T00:00:00Z'),
      endsAt: new Date('2026-09-20T00:00:00Z'),
    });
    const once = await kodlar();

    const r = await processEventRotation(SIMDI);

    expect(r.neden).toBe('aktif-var');
    expect(r.dogan).toBe(0);
    expect(await kodlar()).toEqual(once);
  });

  it('🔴 Y3 · MÜHÜR: `active:false` tanım devre GİRMEZ (kimsenin vermediği af)', async () => {
    devriAc(true);
    await etkinlikKur(AILE_A); // açık
    await etkinlikKur(AILE_KARANLIK, { active: false }); // admin bilerek kapalı

    const r = await processEventRotation(SIMDI);

    expect(r.dogan).toBe(1);
    const sonrasi = await kodlar();
    expect(sonrasi).toContain(occurrenceKodu(AILE_A, PENCERE.basla));
    // AÇMAK bir karardır: karanlık tanımın ne kendisi açılır ne kopyası doğar.
    expect(sonrasi).not.toContain(occurrenceKodu(AILE_KARANLIK, PENCERE.basla));
    expect(sonrasi.filter(k => k.startsWith(AILE_KARANLIK))).toEqual([AILE_KARANLIK]);
    const karanlik = await prisma.liveEvent.findUnique({ where: { code: AILE_KARANLIK } });
    expect(karanlik?.active).toBe(false);
    expect(karanlik?.status).toBe('ENDED');
  });

  it('🔴 Y4 · İÇERİK KOPYALANIR, ÜRETİLMEZ — ödül tablosu/tip/hedef birebir', async () => {
    devriAc(true);
    const kaynak = await etkinlikKur(AILE_A);

    await processEventRotation(SIMDI);

    const yeni = await prisma.liveEvent.findUnique({
      where: { code: occurrenceKodu(AILE_A, PENCERE.basla) },
    });
    expect(yeni).not.toBeNull();
    // Para etiği: yeni ödül tablosu / yeni hedef / yeni tip YAZILMAZ.
    expect(yeni!.rewardConfigJson).toEqual(kaynak.rewardConfigJson);
    expect(yeni!.title).toBe(kaynak.title);
    expect(yeni!.theme).toBe(kaynak.theme);
    expect(yeni!.type).toBe(kaynak.type);
    expect(yeni!.scoreMetric).toBe(kaynak.scoreMetric);
    expect(yeni!.goalTarget).toBe(kaynak.goalTarget);
    // Durum SCHEDULED yazılır — ACTIVE'e çeviren `reconcileEvents`tir.
    expect(yeni!.status).toBe('SCHEDULED');
    expect(yeni!.active).toBe(true);
    // Sahte kıtlık yok: pencere gerçek ve çalışma anında hesaplanmış.
    expect(yeni!.startsAt.toISOString()).toBe(PENCERE.basla.toISOString());
    expect(yeni!.endsAt.toISOString()).toBe(PENCERE.bit.toISOString());
    expect(yeni!.settledAt).toBeNull();
  });

  it('🔴 Y5 · SKOR TABLOSU MİRAS ALINMAZ — ödül anahtarı yeni tur için TAZE', async () => {
    devriAc(true);
    const kaynak = await etkinlikKur(AILE_A);
    // Önceki turun kazananı: skoru VE ödül damgası var.
    await prisma.userLiveEventEntry.create({
      data: {
        userId: 'evrotKazanan000000001',
        eventId: kaynak.id,
        score: 5000,
        settledRank: 1,
        mutationId: 'mut-onceki-tur',
      },
    });

    await processEventRotation(SIMDI);

    const yeni = await prisma.liveEvent.findUnique({
      where: { code: occurrenceKodu(AILE_A, PENCERE.basla) },
      select: { id: true },
    });
    // 🔴 BU SATIR SESSİZ KAYBI KAPATIR: aynı satır yeniden pencerelenseydi
    // `settleEvent`in `event:<eventId>:<userId>` anahtarı DEĞİŞMEZ ve
    // `applyMutation` `{replayed:true}` dönüp HİÇBİR ŞEY VERMEZDİ — kazanan
    // "ödüllendi" görünür, kasa hiç açılmazdı. Yeni id ⇒ yeni anahtar.
    expect(yeni!.id).not.toBe(kaynak.id);
    const yeniEntry = await prisma.userLiveEventEntry.count({ where: { eventId: yeni!.id } });
    expect(yeniEntry).toBe(0);
    // Geçmiş silinmez: eski turun tablosu yerinde durur.
    const eskiEntry = await prisma.userLiveEventEntry.findMany({ where: { eventId: kaynak.id } });
    expect(eskiEntry).toHaveLength(1);
    expect(eskiEntry[0].score).toBe(5000);
  });

  it('🔴 Y6 · İDEMPOTENT: aynı pencerede ikinci koşum İKİNCİ SATIR doğurmaz', async () => {
    devriAc(true);
    await etkinlikKur(AILE_A);

    const ilk = await processEventRotation(SIMDI);
    const sonrasiIlk = await kodlar();
    const ikinci = await processEventRotation(SIMDI);

    expect(ilk.dogan).toBe(1);
    expect(ikinci.dogan).toBe(0);
    expect(await kodlar()).toEqual(sonrasiIlk);
  });

  /**
   * ⚠ BU İKİ TEST BİR MUTASYONUN DÜZELTTİĞİ HÂLDİR (2026-09-09).
   *
   * İlk yazımda tek bir test vardı ve senaryosu ŞUYDU: `AILE_A` satırının
   * KENDİSİ SETTLING. Mutasyon (`mesgulAileler` süzgecini kapat) o testi
   * KIRMADI — çünkü SETTLING bir satır zaten aday sorgusuna (`status:'ENDED'`)
   * hiç girmiyor. Yani test, sınadığını SANDIĞI kuralı değil BAŞKA bir kuralı
   * çiviliyordu: kural İKİ YERDEYDİ ([[feedback_mutasyon_yesil_kalirsa]]).
   *
   * Aile süzgecinin GERÇEK işi başka: bir ailenin BİTMİŞ ATASI durur (aday
   * olur) ama aynı ailenin CANLI bir occurrence'ı vardır. Senaryo artık öyle
   * kurulur ve mutasyon ısırır.
   */
  it('🔴 Y6b · Ailenin SETTLING turu varsa — atası aday olsa bile YENİ TUR DOĞMAZ', async () => {
    devriAc(true);
    await etkinlikKur(AILE_A); // ata: ENDED (aday)
    await etkinlikKur(occurrenceKodu(AILE_A, new Date('2026-09-04T18:00:00Z')), {
      status: 'SETTLING', // önceki tur ÖDÜLÜNÜ HÂLÂ DAĞITIYOR
      startsAt: new Date('2026-09-04T18:00:00Z'),
      endsAt: new Date('2026-09-06T22:00:00Z'),
    });
    await etkinlikKur(AILE_B); // temiz aile — koşu vakumda kalmasın

    const r = await processEventRotation(SIMDI);

    expect(r.dogan).toBe(1);
    const sonrasi = await kodlar();
    expect(sonrasi).toContain(occurrenceKodu(AILE_B, PENCERE.basla));
    // Yarım kalmış dağıtımın üstüne yeni yarış bindirilmez.
    expect(sonrasi).not.toContain(occurrenceKodu(AILE_A, PENCERE.basla));
    expect(r.atlanan).toContain(AILE_A);
  });

  it('🔴 Y6c · Aile ZATEN KUYRUKTAYSA (başka pencerede) ikinci tur doğmaz', async () => {
    devriAc(true);
    await etkinlikKur(AILE_A); // ata: ENDED (aday)
    await etkinlikKur(occurrenceKodu(AILE_A, new Date('2026-09-25T18:00:00Z')), {
      status: 'SCHEDULED', // LiveOps daha ileri bir haftaya koymuş
      startsAt: new Date('2026-09-25T18:00:00Z'),
      endsAt: new Date('2026-09-27T22:00:00Z'),
    });
    await etkinlikKur(AILE_B); // temiz aile

    const r = await processEventRotation(SIMDI);

    expect(r.dogan).toBe(1);
    const sonrasi = await kodlar();
    expect(sonrasi).toContain(occurrenceKodu(AILE_B, PENCERE.basla));
    // Aynı aileden iki yarış aynı anda kuyrukta duramaz.
    expect(sonrasi).not.toContain(occurrenceKodu(AILE_A, PENCERE.basla));
    expect(r.atlanan).toContain(AILE_A);
  });

  it('🔴 Y7 · VAKUM: devre girebilecek tanım yokken "0 satır" BAŞARI DEĞİLDİR', async () => {
    devriAc(true);
    const spy = jest.spyOn(logger, 'error').mockImplementation(() => undefined as never);

    const r = await processEventRotation(SIMDI); // tablo BOŞ

    // exit-0 yalan söyler: dönüş `ok:false` ve satır basılır.
    expect(r.ok).toBe(false);
    expect(r.dogan).toBe(0);
    expect(satirlar(spy).find(s => s.includes('events.rotation.vacuum'))).toBeDefined();
    spy.mockRestore();
  });
});

describe('B · BOŞLUK ALARMI — reconcileEvents', () => {
  it('🔴 Y8 · AÇIK HAT 0 + KUYRUK 0 → `events.rotation.gap` ERROR (süresiz karanlık)', async () => {
    await etkinlikKur(AILE_A); // ENDED, kuyrukta hiçbir şey yok
    const spy = jest.spyOn(logger, 'error').mockImplementation(() => undefined as never);

    await reconcileEvents(SIMDI);

    const gap = satirlar(spy).find(s => s.includes('events.rotation.gap'));
    expect(gap).toBeDefined();
    expect(gap).toContain('"scheduledAhead":0');
    expect(gap).toContain('SÜRESİZ');
    spy.mockRestore();
  });

  it('🟢 KONTROL ÖRNEĞİ · Y9 · AÇIK HAT VARKEN ALARM ÇALMAZ', async () => {
    // Yanlış alarm kapıyı öldürür — bu test de mutasyonlarda YEŞİL kalmalı.
    await etkinlikKur(AILE_A, {
      status: 'ACTIVE',
      startsAt: new Date('2026-09-08T00:00:00Z'),
      endsAt: new Date('2026-09-20T00:00:00Z'),
    });
    const errSpy = jest.spyOn(logger, 'error').mockImplementation(() => undefined as never);
    const warnSpy = jest.spyOn(logger, 'warn').mockImplementation(() => undefined as never);

    await reconcileEvents(SIMDI);

    expect(satirlar(errSpy).find(s => s.includes('events.rotation.gap'))).toBeUndefined();
    expect(satirlar(warnSpy).find(s => s.includes('events.rotation.gap'))).toBeUndefined();
    errSpy.mockRestore();
    warnSpy.mockRestore();
  });

  it('🔴 Y8b · KUYRUKTA VARSA boşluk SÜRELİdir → error değil WARN', async () => {
    await etkinlikKur(AILE_A); // ENDED
    await etkinlikKur(AILE_B, {
      status: 'SCHEDULED',
      startsAt: PENCERE.basla,
      endsAt: PENCERE.bit,
    });
    const errSpy = jest.spyOn(logger, 'error').mockImplementation(() => undefined as never);
    const warnSpy = jest.spyOn(logger, 'warn').mockImplementation(() => undefined as never);

    await reconcileEvents(SIMDI);

    const warn = satirlar(warnSpy).find(s => s.includes('events.rotation.gap'));
    expect(warn).toBeDefined();
    expect(warn).toContain('"scheduledAhead":1');
    expect(warn).toContain('SÜRELİ');
    // Süreli boşluk `error` DEĞİLDİR: kalıcı error sinyali gürültüye çevirir.
    expect(satirlar(errSpy).find(s => s.includes('events.rotation.gap'))).toBeUndefined();
    errSpy.mockRestore();
    warnSpy.mockRestore();
  });

  it('🔴 Y10 · KISMA: saat içinde tekrar basmaz, saat sonra basar, sağlıklı hat SIFIRLAR', async () => {
    await etkinlikKur(AILE_A); // ENDED → boşluk
    const spy = jest.spyOn(logger, 'error').mockImplementation(() => undefined as never);

    await reconcileEvents(SIMDI);
    await reconcileEvents(new Date(SIMDI.getTime() + 5 * 60 * 1000)); // 5 dk sonra
    expect(satirlar(spy).filter(s => s.includes('events.rotation.gap'))).toHaveLength(1);

    await reconcileEvents(new Date(SIMDI.getTime() + 61 * 60 * 1000)); // 61 dk sonra
    expect(satirlar(spy).filter(s => s.includes('events.rotation.gap'))).toHaveLength(2);

    // Hat sağlığa dönerse sayaç sıfırlanır ⇒ bir sonraki boşluk BEKLEMEZ.
    const sonra = new Date(SIMDI.getTime() + 70 * 60 * 1000);
    await etkinlikKur(AILE_B, {
      status: 'ACTIVE',
      startsAt: new Date('2026-09-08T00:00:00Z'),
      endsAt: new Date('2026-09-20T00:00:00Z'),
    });
    await reconcileEvents(sonra); // açık hat var → sessiz + sıfırla
    expect(satirlar(spy).filter(s => s.includes('events.rotation.gap'))).toHaveLength(2);

    await prisma.liveEvent.update({ where: { code: AILE_B }, data: { active: false } });
    await reconcileEvents(new Date(sonra.getTime() + 60 * 1000)); // 1 dk sonra bile
    expect(satirlar(spy).filter(s => s.includes('events.rotation.gap'))).toHaveLength(3);
    spy.mockRestore();
  });
});

describe('C · KAYNAK KAPISI — cron gerçekten kurulu ve ÖLÇÜLÜYOR', () => {
  /**
   * Cron kaydı bir DAVRANIŞ değil bir KONFİGÜRASYONdur; hiçbir çalışma-zamanı
   * testi onu yakalayamaz (emsal: `season-rollover-failure.test.ts` → "devir
   * TARİFESİ"). Yakalayacak tek şey kaynağı okumaktır.
   */
  const src = fs.readFileSync(path.join(__dirname, '../../src/jobs/scheduler.ts'), 'utf-8');

  it('devir işi scheduler tarafından KURULUYOR', () => {
    expect(src).toContain('processEventRotation');
    expect(src).toMatch(/olcumlu\('events\.rotation'/);
  });

  it("🔴 ölçüm sarmalayıcısı ZORUNLU — çıplak `cron.schedule` ölçüm defterini deler", () => {
    // `initializeJobs` sonundaki kapı `kayitli !== olculen` olduğunda
    // `cron:olcum.kapsami.eksik` ERROR basar; bu satır o kapıyı kaynakta korur.
    const blok = src.slice(src.indexOf('ETKİNLİK DEVRİ (hat üretim ritmi)'));
    const kayit = blok.slice(0, blok.indexOf('{ timezone'));
    expect(kayit).toMatch(/cron\.schedule\(\s*'[^']+',\s*olcumlu\(/);
  });

  it('dönüş değeri OKUNUYOR — `ok:false` ile "0 satır" aynı şekle sahip olamaz', () => {
    const blok = src.slice(src.indexOf("olcumlu('events.rotation'"));
    expect(blok.slice(0, 900)).toMatch(/if \(!r\.ok\)/);
  });
});
