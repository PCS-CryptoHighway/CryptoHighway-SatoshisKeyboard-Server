import fs from 'fs';
import path from 'path';

import prisma from '../../src/core/config/db';
import { resetDatabase } from '../utils/resetDatabase';
import {
  MENZIL_KALAN_ORAN,
  SERI_ESIGI,
  bildirebilirMi,
  bugunZincirVarMi,
  gunDamgasi,
  hakHarcarMi,
  hakHukmu,
  menzildeMi,
  mesafe,
  slotSayisi,
} from '../../src/features/hunt/hunt.hesap';
import {
  huntBildir,
  huntBirak,
  huntDurumu,
  menzilIsaretle,
} from '../../src/features/hunt/hunt.service';

/**
 * AV DEFTERİ (THE HUNT) — 21.19 (2026-09-12).
 *
 * Rastgeleliğin üstüne oyuncunun kendi iradesi konur ve NİYET KAYDEDİLİR.
 * Daralma bir şans değil bir BEYANIN karşılığıdır; elde edilemeyen şey bile
 * ödül değil PUSULA olur.
 *
 * ═══ ON İKİ YASA ═══════════════════════════════════════════════════════════
 *  Y1  VAKUM — tablo var, defter boş, taze oyuncunun tavanı 1.
 *  Y2  SLOT MERDİVENİ — taban 1 (herkes) · seri YA DA mühürlü tahta ile 2 ·
 *      İKİSİ BİRDEN ile 3. Slot açan ürün YOK.
 *  Y3  İLK BİLDİRİM BEDELSİZ — boş slota hedef koymak zincir İSTEMEZ. Yoksa
 *      boş durum kilitli bir kapı olur ve defter kendi boş ekranını satar.
 *  Y4  DEĞİŞTİRMEK HAK İSTER — kullanılmış slota yeni hedef, bugün zincir
 *      kapanmadıysa REDDEDİLİR ve sebep ADIYLA döner.
 *  Y5  HAK GÜNDE BİR — zincir kapandıysa bir değişiklik geçer, İKİNCİSİ geçmez.
 *  Y6  BIRAKMAK HAK İSTEMEZ, SATIR KALIR — bırakılan slot "hiç kullanılmamış"
 *      hâline DÖNMEZ; yoksa bırak+bildir değiştirmenin hakkını atlardı.
 *  Y7  KAPALI SLOT — tavanın üstüne bildirim REDDEDİLİR.
 *  Y8  MENZİL %10 ve ÖMÜR BOYU TEK HABER — ikinci çağrı false döner.
 *  Y9  İLK MESAFE DONAR — bildirim anındaki değer saklanır; menzil onun
 *      %10'udur. Yeniden hesaplansaydı hedef yaklaştıkça menzil de kaçardı.
 * Y10  MESAFE TAMSAYI DİZESİ — P1X ölçeği JSON `number`ın güvenli sınırını
 *      aşar; kesirli/negatif/boş girdi REDDEDİLİR.
 * Y11  BIRAKMAK HAKKI GERİ GETİRMEZ — `hakGunu` bırakışta silinmez.
 * Y12  SATIŞ YOLU YOK — özellik klasöründe ödeme/Gold/abonelik çağrısı SIFIR.
 *
 * ═══ MUTASYON HARİTASI ═════════════════════════════════════════════════════
 *  M1 `let n = 1` → `let n = 0`                                        ⇒ Y2
 *  M2 `if (seri && tahta) n += 1` → `if (seri || tahta)`               ⇒ Y2
 *  M3 BEDELSIZ dalı hak kapısının ALTINA alınır                        ⇒ Y3
 *  M4 `hakGunu: harcar ? … : null` → daima gün damgası                 ⇒ Y3
 *  M5 `birak` satırı DELETE eder                                       ⇒ Y6
 *  M6 `menzilBildirildi` güncellemesi kaldırılır                       ⇒ Y8
 *  M7 `mesafe * 10n <= ilkMesafe` → `<` (eşik kayar)                   ⇒ Y8
 *  M8 `hakGunu` bırakışta null'lanır                                   ⇒ Y11
 */

const EK = `av${Date.now()}`;
const UID = `${EK}-u`;

async function kullaniciAc(id: string) {
  await prisma.user.create({
    data: {
      id,
      email: `${id}@t.local`,
      username: id.slice(0, 20),
      identities: {},
      provider: 'password',
      platform: 'ios',
      status: 'ACTIVE',
    } as never,
  });
}

/** Bugün zincir kapandı mı — canlı kolonun kendisi yazılır, sahte kapı yok. */
async function bugunZinciriYaz(userId: string, simdi: Date, adet = 1) {
  await prisma.userMissionProgress.upsert({
    where: { userId },
    create: { userId, dailyChainCount: adet, dailyChainDate: simdi } as never,
    update: { dailyChainCount: adet, dailyChainDate: simdi },
  });
}

beforeAll(async () => {
  await resetDatabase();
  await kullaniciAc(UID);
}, 120000);

afterAll(async () => {
  await prisma.$disconnect();
});

describe('av defteri — niyet kaydedilir, ödül değil pusula döner', () => {
  it('🔴 Y1 VAKUM: tablo var, defter boş, taze oyuncunun tavanı 1', async () => {
    const d = await huntDurumu(UID);
    expect(d.slotlar).toHaveLength(0);
    expect(d.slotTavani).toBe(1);
    expect(d.bugunZincirVar).toBe(false);
    expect(d.bugunHarcandi).toBe(false);
  });

  it('🔴 Y2 SLOT MERDİVENİ: 1 · (seri YA DA tahta) 2 · (ikisi) 3', () => {
    expect(slotSayisi({ seriGun: 0, muhurluTahta: false })).toBe(1);
    expect(slotSayisi({ seriGun: SERI_ESIGI - 1, muhurluTahta: false })).toBe(1);
    expect(slotSayisi({ seriGun: SERI_ESIGI, muhurluTahta: false })).toBe(2);
    expect(slotSayisi({ seriGun: 0, muhurluTahta: true })).toBe(2);
    expect(slotSayisi({ seriGun: SERI_ESIGI, muhurluTahta: true })).toBe(3);
  });

  it('🔴 Y3 İLK BİLDİRİM BEDELSİZ: zincir kapanmadan da hedef konur', async () => {
    expect(hakHukmu({ bugunZincirVar: false, bugunHarcandi: false, slotDahaOnceKullanildi: false }))
      .toBe('BEDELSIZ');
    const s = await huntBildir(UID, {
      slot: 1,
      hedefTuru: 'kilitli-relic',
      hedefKodu: 'ITM_001',
      categoryId: 'cat-body',
      ilkMesafe: '2400000',
    });
    expect(s.hukum).toBe('BEDELSIZ');
    expect(s.hakHarcandi).toBe(false);
    // BEDELSİZ bildirim günün hakkını YEMEZ — defter hâlâ harcanmamış.
    const satir = await prisma.userHunt.findUnique({
      where: { userId_slot: { userId: UID, slot: 1 } },
    });
    expect(satir?.hakGunu).toBeNull();
    expect((await huntDurumu(UID)).bugunHarcandi).toBe(false);
  });

  it('🔴 Y4 DEĞİŞTİRMEK HAK İSTER: zincir yoksa sebep ADIYLA reddedilir', async () => {
    await expect(
      huntBildir(UID, {
        slot: 1, hedefTuru: 'kervan-ilani', hedefKodu: 'LST_9',
        categoryId: null, ilkMesafe: '100',
      }),
    ).rejects.toThrow(/Close a chain today/);
    // Eski hedef YERİNDE — reddedilen bir istek yarım yazmaz.
    const satir = await prisma.userHunt.findUnique({
      where: { userId_slot: { userId: UID, slot: 1 } },
    });
    expect(satir?.hedefKodu).toBe('ITM_001');
  });

  it('🔴 Y5 HAK GÜNDE BİR: biri geçer, ikincisi geçmez', async () => {
    const simdi = new Date();
    await bugunZinciriYaz(UID, simdi);
    const s = await huntBildir(UID, {
      slot: 1, hedefTuru: 'kervan-ilani', hedefKodu: 'LST_9',
      categoryId: null, ilkMesafe: '900',
    }, simdi);
    expect(s.hukum).toBe('HAK_VAR');
    expect(s.hakHarcandi).toBe(true);
    expect((await huntDurumu(UID, simdi)).bugunHarcandi).toBe(true);

    await expect(
      huntBildir(UID, {
        slot: 1, hedefTuru: 'kilitli-relic', hedefKodu: 'ITM_002',
        categoryId: null, ilkMesafe: '5',
      }, simdi),
    ).rejects.toThrow(/right is spent/);
  });

  it('🔴 Y6 BIRAKMAK HAK İSTEMEZ ve SATIR KALIR', async () => {
    await huntBirak(UID, 1);
    const satir = await prisma.userHunt.findUnique({
      where: { userId_slot: { userId: UID, slot: 1 } },
    });
    // Satır DURUYOR: varlığı "bu slot bir kez kullanıldı" demektir.
    expect(satir).not.toBeNull();
    expect(satir?.hedefKodu).toBeNull();
    expect(satir?.ilkMesafe).toBeNull();
    // Ve boşalmış slot BEDELSİZ hâline DÖNMEZ — hak hâlâ istenir.
    expect(hakHukmu({ bugunZincirVar: true, bugunHarcandi: true, slotDahaOnceKullanildi: true }))
      .toBe('HAK_HARCANDI');
  });

  it('🔴 Y7 KAPALI SLOT: tavanın üstüne bildirim reddedilir', async () => {
    await expect(
      huntBildir(UID, {
        slot: 2, hedefTuru: 'kilitli-relic', hedefKodu: 'ITM_003',
        categoryId: null, ilkMesafe: '10',
      }),
    ).rejects.toThrow(/not open yet/);
  });

  it('🔴 Y8 MENZİL %10 ve ÖMÜR BOYU TEK HABER', async () => {
    expect(MENZIL_KALAN_ORAN).toBe(0.1);
    // Saf kural: eşik DAHİLDİR (tam %10 menzildir), üstü değildir.
    expect(menzildeMi(1000n, 100n)).toBe(true);
    expect(menzildeMi(1000n, 101n)).toBe(false);
    expect(menzildeMi(1000n, 0n)).toBe(true);
    expect(menzildeMi(0n, 0n)).toBe(false);   // ilk mesafe yoksa haber de yok

    const simdi = new Date(Date.now() + 86_400_000); // ertesi gün → hak tazelendi
    await bugunZinciriYaz(UID, simdi);
    await huntBildir(UID, {
      slot: 1, hedefTuru: 'kervan-ilani', hedefKodu: 'LST_10',
      categoryId: null, ilkMesafe: '1000',
    }, simdi);
    expect(await menzilIsaretle(UID, 1, 500n)).toBe(false); // henüz uzak
    expect(await menzilIsaretle(UID, 1, 100n)).toBe(true);  // menzile girdi
    expect(await menzilIsaretle(UID, 1, 10n)).toBe(false);  // haber ZATEN verildi
  });

  it('🔴 Y9 İLK MESAFE DONAR — bildirim anındaki değer saklanır', async () => {
    const satir = await prisma.userHunt.findUnique({
      where: { userId_slot: { userId: UID, slot: 1 } },
    });
    expect(satir?.ilkMesafe?.toFixed(0)).toBe('1000');
    expect(mesafe(1000n, 300n)).toBe(700n);
    expect(mesafe(300n, 1000n)).toBe(0n);  // "eksi mesafe" diye bir şey yok
  });

  it('🔴 Y10 MESAFE TAMSAYI DİZESİ — kesirli/negatif/boş reddedilir', async () => {
    for (const kotu of ['2.5', '-1', '', 'abc', '1e9']) {
      await expect(
        huntBildir(UID, {
          slot: 1, hedefTuru: 'kervan-ilani', hedefKodu: 'LST_X',
          categoryId: null, ilkMesafe: kotu,
        }),
      ).rejects.toThrow(/ilkMesafe|non-negative/);
    }
  });

  it('🔴 Y11 BIRAKMAK HAKKI GERİ GETİRMEZ', async () => {
    const simdi = new Date(Date.now() + 2 * 86_400_000);
    await bugunZinciriYaz(UID, simdi);
    await huntBildir(UID, {
      slot: 1, hedefTuru: 'kilitli-relic', hedefKodu: 'ITM_77',
      categoryId: null, ilkMesafe: '42',
    }, simdi);
    expect((await huntDurumu(UID, simdi)).bugunHarcandi).toBe(true);
    await huntBirak(UID, 1);
    // Bırakmak günün hakkını GERİ GETİRMEZ — yoksa bildir/bırak/bildir
    // döngüsüyle hak sınırsızlaşırdı.
    expect((await huntDurumu(UID, simdi)).bugunHarcandi).toBe(true);
  });

  it('🔴 Y12 SATIŞ YOLU YOK: özellik klasöründe ödeme çağrısı SIFIR', () => {
    const dizin = path.join(process.cwd(), 'src/features/hunt');
    const dosyalar = fs.readdirSync(dizin).filter(f => f.endsWith('.ts'));
    expect(dosyalar.length).toBeGreaterThanOrEqual(4); // VAKUM: klasör dolu
    const yasak = /applyMutationTx|goldBalance|purchase|StoreKit|subscription|deltaGold/i;
    for (const f of dosyalar) {
      const kod = fs
        .readFileSync(path.join(dizin, f), 'utf-8')
        .replace(/\/\*[\s\S]*?\*\//g, '')
        .replace(/^\s*\/\/.*$/gm, '');
      expect(kod).not.toMatch(yasak);
    }
    // Uçlar GERÇEKTEN bağlı — bağlanmamış bir router ölü kapıdır.
    const app = fs.readFileSync(path.join(process.cwd(), 'src/app.ts'), 'utf-8');
    expect(app).toContain("app.use('/hunt', huntRouter)");
    // Saf çekirdeğin kapıları kablolu.
    expect(bildirebilirMi('BEDELSIZ')).toBe(true);
    expect(bildirebilirMi('HAK_YOK')).toBe(false);
    expect(hakHarcarMi('BEDELSIZ')).toBe(false);
    expect(hakHarcarMi('HAK_VAR')).toBe(true);
    expect(bugunZincirVarMi(1, null, new Date())).toBe(false);
    expect(gunDamgasi(new Date('2026-09-12T23:59:59Z'))).toBe('2026-09-12');
  });
});
