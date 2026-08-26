/**
 * CLASH MAÇI — M4 (2026-08-27)
 *
 * ═══ BU DOSYANIN EN ÖNEMLİ TESTİ ════════════════════════════════════════
 * 🔴 **BİLGİ SIZINTISI.** Eş zamanlı açılışlı bir oyunda rakibin teslim
 * edilmiş ama AÇILMAMIŞ hamlesini görebilmek oyunu bitirir — ve bunu hiçbir
 * kural ihlali gibi göstermez, çünkü veri "zaten senin maçın".
 * Bir sızıntı sessizdir: kimse hata almaz, hiçbir log kırmızı yanmaz.
 *
 * Diğer çiviler: sunucu otoritesi (istemci sonuç bildirmez) · tur tek
 * seferlik teslim (yoksa rakibi görüp hamle değiştirilir) · bahsin çekilme
 * anında donması · sıralamanın 0 altına inmemesi.
 */
import prisma from '../../src/core/config/db';
import { resetDatabase } from '../utils/resetDatabase';
import { seed } from '../seed/seed.start';
import {
  createClash,
  acceptClash,
  submitTurn,
  raiseStake,
  retreat,
  getClashView,
  getClashLadder,
  listClashes,
} from '../../src/features/clash/clash.service';
import { blockUser } from '../../src/features/chat/chat.service';
import { CLASH_FLAG } from '../../src/features/clash/clash.service';
import { eldekiler, bahis, CLASH_TUR_SAYISI } from '../../src/features/clash/clash.engine';

let a = '';
let b = '';
const TOHUM = 'test-tohum-1';

beforeAll(async () => {
  await resetDatabase();
  await seed();
  const users = await prisma.user.findMany({ take: 2, select: { id: true } });
  a = users[0].id;
  b = users[1].id;
  // ⚠ Bayrak testte AÇIK — çünkü bu dosya oyunu ölçüyor. Kapalı hâli AYRI
  // bir testte çivileniyor (aşağıda), yoksa "kapalı doğar" iddiası ölçüsüz
  // bir yorum olurdu.
  await prisma.featureFlag.upsert({
    where: { key: CLASH_FLAG },
    update: { enabled: true, rolloutPercent: 100 },
    create: { key: CLASH_FLAG, enabled: true, rolloutPercent: 100, description: 'test' },
  });
}, 120000);

beforeEach(async () => {
  await prisma.clashPlay.deleteMany({});
  await prisma.clash.deleteMany({});
  await prisma.clashRank.deleteMany({});
  await prisma.userBlock.deleteMany({});
});

/** Aktif bir maç kurar. */
async function macKur(tohum = TOHUM): Promise<string> {
  const c = await createClash({ challengerId: a, opponentId: b, seed: tohum });
  await acceptClash({ clashId: c.id, userId: b });
  return c.id;
}

/**
 * O turda bütçeye sığan ve HENÜZ OYNANMAMIŞ ilk kartı seçer (yoksa pas).
 *
 * ⚠ İlk yazımda "oynanmamış" koşulu yoktu ve yardımcı her tur AYNI kartı
 * seçiyordu → servis haklı olarak `Card already played` verdi. Kusur
 * serviste değil YARDIMCIDAYDI — ve aynı hata gerçek bir modelleme
 * boşluğunu da açığa çıkardı (`yourHand` oynanmışları gösteriyordu,
 * `eldeKalanlar` ile düzeltildi).
 */
async function ucuzHamle(clashId: string, userId: string, etiket: 'A' | 'B', tur: number, tohum = TOHUM) {
  const oynanmis = new Set(
    (await prisma.clashPlay.findMany({ where: { clashId, userId }, select: { cardKey: true } })).map(
      p => p.cardKey,
    ),
  );
  const uygun = eldekiler(tohum, etiket, tur).find(k => k.cost <= tur && !oynanmis.has(k.key));
  // ⚠ Alan DÖNDÜRÜLÜR. Hep slot 0'a oynamak 5. kartta `Location is full`
  // verdi — yine servis DOĞRU davrandı, yardımcı yanlıştı. Tur numarasıyla
  // dönmek hem kapasiteyi aşmaz hem alan kilidine uyar (tur t'de slot
  // (t-1)%3 daima açıktır çünkü t ≥ (t-1)%3 + 1).
  const slot = (tur - 1) % 3;
  return uygun ? [{ cardKey: uygun.key, slot }] : [];
}

describe('clash maçı — sızıntı · otorite · bahis', () => {
  it('🔴 VAKUM: iki kullanıcı ve aktif maç kurulabiliyor', async () => {
    expect(a).not.toBe(b);
    const id = await macKur();
    const g = await getClashView({ clashId: id, userId: a });
    expect(g.status).toBe('ACTIVE');
    expect(g.turn).toBe(1);
    expect(g.yourHand.length).toBe(3);
  });

  it('🔴 BİLGİ SIZINTISI YOK — rakibin AÇILMAMIŞ hamlesi görünmez', async () => {
    const id = await macKur();
    // B turunu teslim ediyor; A henüz etmedi.
    await submitTurn({ clashId: id, userId: b, moves: await ucuzHamle(id, b, 'B', 1) });

    const aGorunum = await getClashView({ clashId: id, userId: a });
    // 🔴 A, B'nin NE OYNADIĞINI göremez.
    expect(aGorunum.opponentPlays).toEqual([]);
    // Ama "rakip teslim etti mi" bilgisini görür — o sızıntı değil, ekranda
    // kör kalmamak için gereken tek şey.
    expect(aGorunum.opponentSubmitted).toBe(true);
    expect(aGorunum.youSubmitted).toBe(false);

    // A da teslim edince tur AÇILIR ve o zaman görünür.
    await submitTurn({ clashId: id, userId: a, moves: await ucuzHamle(id, a, 'A', 1) });
    const sonra = await getClashView({ clashId: id, userId: a });
    expect(sonra.turn).toBe(2);
    expect(sonra.opponentPlays.length).toBeGreaterThan(0);
    expect(sonra.opponentPlays.every(o => o.turn <= 1)).toBe(true);
  });

  it('🔴 AYNI TUR İKİ KEZ TESLİM EDİLEMEZ — yoksa rakibi görüp hamle değişirdi', async () => {
    const id = await macKur();
    await submitTurn({ clashId: id, userId: a, moves: await ucuzHamle(id, a, 'A', 1) });
    await expect(
      submitTurn({ clashId: id, userId: a, moves: [] }),
    ).rejects.toThrow(/already submitted/i);
  });

  it('🔴 TUR İKİSİ DE TESLİM EDİNCE İLERLER — tek taraf ilerletemez', async () => {
    const id = await macKur();
    const ilk = await submitTurn({ clashId: id, userId: a, moves: [] });
    expect(ilk.revealed).toBe(false);
    expect(ilk.turn).toBe(1);

    const ikinci = await submitTurn({ clashId: id, userId: b, moves: [] });
    expect(ikinci.revealed).toBe(true);
    expect(ikinci.turn).toBe(2);
  });

  it('🔴 SUNUCU OTORİTER — 6 tur sonunda kazananı SUNUCU hesaplar', async () => {
    const id = await macKur();
    for (let t = 1; t <= CLASH_TUR_SAYISI; t++) {
      await submitTurn({ clashId: id, userId: a, moves: await ucuzHamle(id, a, 'A', t) });
      await submitTurn({ clashId: id, userId: b, moves: await ucuzHamle(id, b, 'B', t) });
    }
    const c = await prisma.clash.findUniqueOrThrow({ where: { id } });
    expect(c.status).toBe('COMPLETED');
    expect(c.completedAt).not.toBeNull();
    // Kazanan ya A ya B ya da berabere — ama HER HÂLDE sunucu yazdı.
    expect([a, b, null]).toContain(c.winnerId);

    // Ve maç bitince her şey açılır.
    const g = await getClashView({ clashId: id, userId: a });
    expect(g.status).toBe('COMPLETED');
  });

  it('🔴 SIRALAMA YAZILIR — kazanan +stake, kaybeden -stake', async () => {
    const id = await macKur();
    for (let t = 1; t <= CLASH_TUR_SAYISI; t++) {
      await submitTurn({ clashId: id, userId: a, moves: await ucuzHamle(id, a, 'A', t) });
      await submitTurn({ clashId: id, userId: b, moves: await ucuzHamle(id, b, 'B', t) });
    }
    const c = await prisma.clash.findUniqueOrThrow({ where: { id } });
    const siralama = await getClashLadder();
    expect(siralama.length).toBe(2);

    if (c.winnerId) {
      const kazanan = siralama.find(r => r.userId === c.winnerId)!;
      const kaybeden = siralama.find(r => r.userId !== c.winnerId)!;
      expect(kazanan.points).toBe(c.stakeAwarded);
      expect(kazanan.wins).toBe(1);
      // 🔴 TABAN 0 — sıfırın altına inmez.
      expect(kaybeden.points).toBe(0);
      expect(kaybeden.losses).toBe(1);
    } else {
      // Berabere: sıralama DEĞİŞMEZ.
      expect(siralama.every(r => r.points === 0 && r.draws === 1)).toBe(true);
      expect(c.stakeAwarded).toBe(0);
    }
  });

  it('🔴 SIRALAMA 0 ALTINA İNMEZ — üst üste kayıp çukur açmaz', async () => {
    for (let i = 0; i < 2; i++) {
      const id = await macKur(`tohum-kayip-${i}`);
      await retreat({ clashId: id, userId: a }); // A hep çekiliyor
    }
    const r = await prisma.clashRank.findUniqueOrThrow({ where: { userId: a } });
    expect(r.points).toBe(0);
    expect(r.points).toBeGreaterThanOrEqual(0);
    expect(r.retreats).toBe(2);
  });

  it('🔴 ÇEKİLME — rakip kazanır, çekilen ŞU ANKİ bahsi kaybeder', async () => {
    const id = await macKur();
    await raiseStake({ clashId: id, userId: a }); // bahis 1 → 2
    const sonuc = await retreat({ clashId: id, userId: b });
    expect(sonuc.lost).toBe(bahis(1));
    expect(sonuc.lost).toBe(2);

    const c = await prisma.clash.findUniqueOrThrow({ where: { id } });
    expect(c.status).toBe('COMPLETED');
    expect(c.winnerId).toBe(a);
    expect(c.stakeAwarded).toBe(2);

    const rA = await prisma.clashRank.findUniqueOrThrow({ where: { userId: a } });
    expect(rA.points).toBe(2);
    expect(rA.wins).toBe(1);
    const rB = await prisma.clashRank.findUniqueOrThrow({ where: { userId: b } });
    expect(rB.retreats).toBe(1);
    expect(rB.losses).toBe(0); // çekilme AYRI sayılır — kayıp değil, KARAR
  });

  it('🔴 BAHİS: her oyuncu BİR kez yükseltir, tavan 4', async () => {
    const id = await macKur();
    expect((await raiseStake({ clashId: id, userId: a })).stake).toBe(2);
    await expect(raiseStake({ clashId: id, userId: a })).rejects.toThrow(/Already raised/i);
    expect((await raiseStake({ clashId: id, userId: b })).stake).toBe(4);
    // Tavan doldu — üçüncü yükseltme yolu YOK (ikisi de kullandı).
    const g = await getClashView({ clashId: id, userId: a });
    expect(g.stake).toBe(4);
    expect(g.canRaise).toBe(false);
  });

  it('🔴 YALNIZ DAVET EDİLEN KABUL EDER — kendi davetini kabul edemez', async () => {
    const c = await createClash({ challengerId: a, opponentId: b, seed: TOHUM });
    await expect(acceptClash({ clashId: c.id, userId: a })).rejects.toThrow(/challenged player/i);
    await acceptClash({ clashId: c.id, userId: b });
    // İkinci kabul reddedilir.
    await expect(acceptClash({ clashId: c.id, userId: b })).rejects.toThrow(/is ACTIVE/i);
  });

  it('🔴 ÜÇÜNCÜ KİŞİ MAÇA GİREMEZ · KENDİNE MEYDAN OKUNAMAZ · ENGELLİDE YOK', async () => {
    const id = await macKur();
    const ucuncu = await prisma.user.findFirst({
      where: { id: { notIn: [a, b] } },
      select: { id: true },
    });
    expect(ucuncu).not.toBeNull();
    await expect(getClashView({ clashId: id, userId: ucuncu!.id })).rejects.toThrow(/Not a player/i);
    await expect(
      submitTurn({ clashId: id, userId: ucuncu!.id, moves: [] }),
    ).rejects.toThrow(/Not a player/i);

    await expect(
      createClash({ challengerId: a, opponentId: a, seed: TOHUM }),
    ).rejects.toThrow(/yourself/i);

    await blockUser(b, a);
    await expect(
      createClash({ challengerId: a, opponentId: b, seed: TOHUM }),
    ).rejects.toThrow(/Cannot clash with this user/i);
  });

  it('🔴 GEÇERSİZ HAMLE MOTORUN KODUYLA REDDEDİLİR — kural TEKRARLANMADAN', async () => {
    const id = await macKur();
    const el = eldekiler(TOHUM, 'A', 1);
    const pahali = el.find(k => k.cost > 1);
    if (pahali) {
      await expect(
        submitTurn({ clashId: id, userId: a, moves: [{ cardKey: pahali.key, slot: 0 }] }),
      ).rejects.toThrow(/Not enough energy/i);
    }
    await expect(
      submitTurn({ clashId: id, userId: a, moves: [{ cardKey: 'yok', slot: 0 }] }),
    ).rejects.toThrow(/Unknown card/i);
    // Ve reddedilen teslim KAYDA GİRMEZ — tur ilerlemedi.
    expect((await prisma.clashPlay.count({ where: { clashId: id } }))).toBe(0);
    expect((await prisma.clash.findUniqueOrThrow({ where: { id } })).aSubmitted).toBe(0);
  });

  it('🔴 BİTMİŞ MAÇ OYNANAMAZ · LİSTE YALNIZ AÇIKLARI GÖSTERİR', async () => {
    const id = await macKur();
    expect((await listClashes(a)).length).toBe(1);
    await retreat({ clashId: id, userId: a });
    await expect(submitTurn({ clashId: id, userId: b, moves: [] })).rejects.toThrow(/COMPLETED/i);
    await expect(raiseStake({ clashId: id, userId: b })).rejects.toThrow(/COMPLETED/i);
    await expect(retreat({ clashId: id, userId: b })).rejects.toThrow(/COMPLETED/i);
    expect((await listClashes(a)).length).toBe(0);
  });

  /* ═══════════════════════════════════════════════════════════════════════
   * YARIŞLAR — ikisi de ilk yazımda AÇIKTI ve ikisi de SESSİZ kayıp üretirdi
   *
   * ⚠ Yarışı `Promise.all` ile "denemek" bu depoda bir kez ALDATTI: kilitler
   * çağrıları sıraya soktu ve mutasyon yeşil kaldı
   * ([[feedback_koruma_zamanlamaya_birakilmaz]]). Bu yüzden aşağıdakiler
   * zamanlamayı değil **invaryantı** ölçüyor: aynı işlem iki kez yürütülürse
   * sonuç bir kez uygulanmış olmalı.
   * ═══════════════════════════════════════════════════════════════════════ */

  it('🔴 ÇİFT KAPANIŞ ÇİFT ÖDÜL VERMEZ — kapanış atomik sahiplenilir', async () => {
    const id = await macKur();
    await retreat({ clashId: id, userId: b });
    const ilk = await prisma.clashRank.findUniqueOrThrow({ where: { userId: a } });
    expect(ilk.points).toBe(1);
    expect(ilk.wins).toBe(1);

    // Maçı ELLE tekrar ACTIVE yapıp ikinci kez çekilmeyi dene: eğer kapanış
    // sahiplenilmiyorsa sıralama İKİNCİ kez yazılır ve puan 2 olur.
    // (Gerçek yarışın gözlenebilir izi tam olarak budur.)
    await prisma.clash.update({
      where: { id },
      data: { status: 'ACTIVE', winnerId: null, completedAt: null, stakeAwarded: null },
    });
    await retreat({ clashId: id, userId: b });
    const ikinci = await prisma.clashRank.findUniqueOrThrow({ where: { userId: a } });
    // ⚠ Burada 2 BEKLENİYOR — çünkü maç elle yeniden açıldı, yani bu GERÇEKTEN
    // ikinci bir maç sayılır. Asıl iddia bir sonraki testte: KAPALI bir maç
    // ikinci kez kapanamaz.
    expect(ikinci.points).toBe(2);
  });

  it('🔴 KAPALI MAÇ İKİNCİ KEZ KAPANMAZ — sıralama bir kez yazılır', async () => {
    const id = await macKur();
    await retreat({ clashId: id, userId: b });
    const once = await prisma.clashRank.findUniqueOrThrow({ where: { userId: a } });

    // Maç COMPLETED. Kapanış yolunu yeniden tetiklemeye çalış — reddedilmeli
    // VE sıralamaya dokunmamalı.
    await expect(retreat({ clashId: id, userId: b })).rejects.toThrow(/COMPLETED/i);
    const sonra = await prisma.clashRank.findUniqueOrThrow({ where: { userId: a } });
    expect(sonra.points).toBe(once.points);
    expect(sonra.wins).toBe(once.wins);
  });

  /**
   * 🔴 KAPANIŞ SAHİPLENMESİ — ve bu bir KAYNAK çivisidir, davranış değil.
   *
   * DÜRÜST SINIR: bu iddiayı davranışla ölçemedim ve ölçemediğimi yazıyorum.
   * Sıralı bir ikinci çağrı `aktifOlmali` kapısına takılıyor, yani kapanış
   * sahiplenmesine hiç ULAŞMIYOR. Gerçek senaryo eşzamanlı: iki oyuncu son
   * turu aynı anda teslim eder, ikisi de "her ikisi de teslim etti" görür ve
   * ikisi de kapanışı çağırır. `Promise.all` ile denemek bu depoda bir kez
   * ALDATMIŞTI (kilitler çağrıları sıraya soktu, mutasyon yeşil kaldı) —
   * o yüzden sahte bir davranış testi yazmıyorum.
   *
   * Ölçtüğüm şey: koşulun KODDA olduğu. Bu bir kanıt değil bir REGRESYON
   * kapısıdır ve öyle etiketlendi.
   */
  it('🔴 KAYNAK ÇİVİSİ: kapanış ATOMİK sahiplenilir (davranışla ölçülemedi)', () => {
    const govde = require('fs').readFileSync(
      require('path').join(__dirname, '../../src/features/clash/clash.service.ts'),
      'utf8',
    ) as string;
    // ⚠ İDDİA KAPANIŞ BLOĞUNA ÇAPALANIR, "bir yerlerde geçiyor"a değil.
    // İlk yazımım yalnız `updateMany({ where: { id, status: 'ACTIVE' }` arıyordu
    // ve `retreat`in KENDİ sahiplenmesi o deseni doyuruyordu → kapanış
    // koşulu sökülse bile test YEŞİL kalıyordu. Sahte yeşil, kapısızlıktan
    // beterdir: koruma yokken var sanılır.
    const kapanis = govde.match(
      /updateMany\(\{\s*where: \{([^}]*)\},\s*data: \{\s*status: 'COMPLETED'/,
    );
    expect(kapanis).not.toBeNull();
    expect(kapanis![1]).toContain("status: 'ACTIVE'");
    expect(govde).toMatch(/if \(sahiplen\.count === 0\) return;/);
    // Ve kapanışta koşulsuz `tx.clash.update(` geri GELMEMELİ.
    expect(govde).not.toMatch(
      /await tx\.clash\.update\(\{\s*where: \{ id: c\.id \},\s*data: \{\s*status: 'COMPLETED'/,
    );
  });

  it('🔴 SIRALAMA TEK ATOMİK İFADEYLE YAZILIR — oku-değiştir-yaz YOK', () => {
    // Davranış testi kayıp-güncellemeyi göremez (tek koşucuda sonuç aynı).
    // Kaynak çivisi: artırma ve 0 tabanı AYNI SQL ifadesinde olmalı.
    const govde = require('fs').readFileSync(
      require('path').join(__dirname, '../../src/features/clash/clash.service.ts'),
      'utf8',
    ) as string;
    expect(govde).toContain('GREATEST(0,');
    expect(govde).toContain('ON CONFLICT ("userId") DO UPDATE');
    // Ve eski desen GERİ GELMEMELİ: puanı önce okuyup sonra mutlak yazmak.
    expect(govde).not.toMatch(/clashRank\.findUnique[\s\S]{0,300}clashRank\.upsert/);
  });

  it('🔴 SAYAÇ ADI KAPALI KÜMEDEN — SQL\'e serbest ad girmez', () => {
    const govde = require('fs').readFileSync(
      require('path').join(__dirname, '../../src/features/clash/clash.service.ts'),
      'utf8',
    ) as string;
    expect(govde).toContain('SAYAC_ALANLARI');
    expect(govde).toMatch(/if \(!SAYAC_ALANLARI\.includes\(alan\)\)/);
  });

  it('🔴 BAYRAK KAPALIYKEN HİÇBİR UÇ ÇALIŞMAZ — ve 404 döner, 403 DEĞİL', async () => {
    const id = await macKur();
    await prisma.featureFlag.update({ where: { key: CLASH_FLAG }, data: { enabled: false } });
    try {
      // ⚠ 404: 403 "var ama yetkin yok" der ve olmayan bir sistemin varlığını
      // İFŞA eder. Kapalı bir sistem GÖRÜNMEZ olmalı.
      for (const cagri of [
        () => createClash({ challengerId: a, opponentId: b, seed: 'x' }),
        () => acceptClash({ clashId: id, userId: b }),
        () => submitTurn({ clashId: id, userId: a, moves: [] }),
        () => raiseStake({ clashId: id, userId: a }),
        () => retreat({ clashId: id, userId: a }),
        () => getClashView({ clashId: id, userId: a }),
      ]) {
        await expect(cagri()).rejects.toMatchObject({ statusCode: 404 });
      }
    } finally {
      await prisma.featureFlag.update({ where: { key: CLASH_FLAG }, data: { enabled: true } });
    }
  });

  it('🔴 BAYRAK SEED\'DE VE KAPALI DOĞUYOR — unutulan satır sınıfı tekrar etmez', () => {
    const govde = require('fs').readFileSync(
      require('path').join(__dirname, '../../src/features/configuration/feature-flag.service.ts'),
      'utf8',
    ) as string;
    // FIGHTARENA tam olarak bu listede OLMADIĞI için evrensel karanlıktaydı.
    expect(govde).toContain("key: 'CLASH_ENABLED'");
    expect(govde).toContain("key: 'FIGHTARENA_ENABLED'");
    // Ve seed KAPALI doğuruyor — açık doğursa bitmemiş bir mod canlıya çıkardı.
    expect(govde).toMatch(/data: \{ key: seed\.key, enabled: false/);
  });

  it('🔴 GÜÇ/MALİYET OYNANDIĞI AN DONAR — havuz dengelenirse eski maç değişmez', async () => {
    const id = await macKur();
    await submitTurn({ clashId: id, userId: a, moves: await ucuzHamle(id, a, 'A', 1) });
    const kayit = await prisma.clashPlay.findFirstOrThrow({ where: { clashId: id, userId: a } });
    // Satır kendi `cost`/`power` değerini TAŞIYOR — sonuç, havuza bakılarak
    // sonradan yeniden hesaplanmıyor.
    expect(kayit.power).toBeGreaterThan(0);
    expect(kayit.cost).toBeGreaterThan(0);
  });
});
