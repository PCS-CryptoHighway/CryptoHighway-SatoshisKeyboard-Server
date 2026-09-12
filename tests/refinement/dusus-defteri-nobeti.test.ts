/**
 * ═══════════════════════════════════════════════════════════════════════════
 * SINANMA DEFTERİ — YAZICI NÖBETİ (THE PROVING · 2026-09-12)
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * Bu nöbet İÇERİĞİ değil ZEMİNİ sınar. İçerik bildirimi ve iOS aynası
 * `tests/icerik/deneme-ve-dusus-defteri-nobet.test.ts` içinde çivili; burada
 * sınanan şey şudur: **defter gerçekten yazıyor mu, ve yazdığı sayı oyuncuya
 * GÖSTERİLEN sayı mı.**
 *
 * ═══ NİYE VAR ══════════════════════════════════════════════════════════════
 * Reforge yıllardır `effectiveChance` hesaplayıp oyuncuya gösteriyor, zar
 * atıyor, sonucu döndürüyor ve sayıyı ATIYORDU. Yani "sana %25 dendi" denen
 * bir sistemde, "%25 dendi ve 40 denemede 7 tuttu" cümlesini kuracak veri
 * HİÇBİR YERDE yoktu. Bu defterin tek işi o cümlenin zeminini tutmaktır — ve
 * bir zemin, ancak yazdığı sayı DEĞİŞMEDİĞİ sürece zemindir.
 *
 * ═══ DOKUZ YASA ════════════════════════════════════════════════════════════
 *  Y1  VAKUM               merdiven dolu · bant formülü sayı üretiyor
 *  Y2  SIFIR DENEME YÜZDE BASMAZ   boş defter `null` döner, `0` DEĞİL
 *  Y3  ORAN OLDUĞU GİBİ YAZILIR    0,0748'lik adım DB'den kayıpsız döner
 *  Y4  YAZICI CANLI        gerçek bir dövme gerçek bir satır doğurur
 *  Y5  SAYI GÖSTERİLENDİR  yazılan `effectiveChance`, dönen sonuçla AYNI
 *  Y5b ONDALIK YUVARLANMAZ  98,9252 yolu — tam sayıda yuvarlama GÖRÜNMEZ
 *  Y6  MERDİVEN EŞİĞİ      18 ham · 19 okuma · 73 kanıt (bildirimden)
 *  Y7  BANT DARALIR        n büyüdükçe bant küçülür; bildirilen ≥ hesaplanan
 *  Y8  DEFTER KİŞİSELDİR   başkasının satırı okumaya karışmaz
 *  Y9  GERİYE DÖNÜK YAZIM YOK      bildirim kapalı diyor, kodda backfill yok
 *
 * ⚠ KAPSAM SINIRI: Y9 bir METİN ÇİVİSİDİR — "backfill" adlı bir yol olmadığını
 *   sayar ([[feedback_varlik_sorgusu_kordur]]). Yakaladığı tek şey, birinin
 *   sessizce geçmiş üretmeye başlamasıdır; bu defterin en tehlikeli çürümesi
 *   tam olarak odur, çünkü uydurulmuş bir geçmiş GERÇEK gibi görünür.
 */
import fs from 'fs';
import path from 'path';

import prisma from '../../src/core/config/db';
import { resetDatabase } from '../utils/resetDatabase';
import { seed } from '../seed/seed.start';
import { refinementTestSeed } from './seed/refinement.start';
import { refineItem, getProvingLedger } from '../../src/features/refinement/refinement.service';
import {
  defteriOku,
  bantGenisligi,
  kademeSec,
  type DenemeSatiri,
} from '../../src/features/refinement/dusus-defteri.hesap';
import {
  SAYIM_MERDIVENI,
  BANT_PARAMETRELERI,
  GECMIS_KURALI,
} from '../../src/content/deneme-ve-dusus-defteri/deneme-ve-dusus-defteri.icerik';

const USER_1_ID = 'LYoOFYZey8YU7c7rIoGTCw5QpJU2';
const KOK = path.resolve(__dirname, '..', '..');

beforeAll(async () => {
  await resetDatabase();
  await seed();
  await refinementTestSeed();
}, 120000);

afterAll(async () => {
  await prisma.$disconnect();
});

/** Saf çekirdek için satır üretir — DB'ye dokunmaz. */
function satir(chance: number, success: boolean, gunFarki = 0): DenemeSatiri {
  return {
    effectiveChance: chance,
    success,
    createdAt: new Date(Date.UTC(2026, 8, 12 + gunFarki, 12, 0, 0)),
  };
}

describe('sınanma defteri — saf çekirdek', () => {
  it('🔴 Y1 VAKUM: merdiven dolu ve bant formülü sayı üretiyor', () => {
    expect(SAYIM_MERDIVENI.length).toBeGreaterThanOrEqual(3);
    // Boş merdiven bir kademe UYDURAMAZ.
    expect(bantGenisligi(100)).toBeGreaterThan(0);
    expect(bantGenisligi(0)).toBe(0);
    expect(BANT_PARAMETRELERI.p).toBeGreaterThan(0);
    expect(BANT_PARAMETRELERI.z).toBeGreaterThan(0);
  });

  it('🔴 Y2 SIFIR DENEME YÜZDE BASMAZ: boş defter null döner, 0 DEĞİL', () => {
    const o = defteriOku([]);
    // `0` dönmek "%0 gösterildi" diye okunurdu — ve bu bir YALANDIR.
    expect({ gosterilen: o.gosterilen, senin: o.senin, bant: o.bantPuan }).toEqual({
      gosterilen: null,
      senin: null,
      bant: null,
    });
    expect(o.yuzdeGoster).toBe(false);
    expect(o.acilisTarihi).toBeNull();
  });

  it('🔴 Y6 MERDİVEN EŞİĞİ: eşiği geçen EN YÜKSEK basamak seçilir', () => {
    const basamaklar = [...SAYIM_MERDIVENI].sort((a, b) => a.enAzDeneme - b.enAzDeneme);
    for (const k of basamaklar) {
      expect({ n: k.enAzDeneme, kimlik: kademeSec(k.enAzDeneme).kimlik })
        .toEqual({ n: k.enAzDeneme, kimlik: k.kimlik });
    }
    // Eşiğin BİR ALTI hep bir önceki basamaktır — sınır kayarsa burası yanar.
    for (let i = 1; i < basamaklar.length; i++) {
      expect({
        n: basamaklar[i].enAzDeneme - 1,
        kimlik: kademeSec(basamaklar[i].enAzDeneme - 1).kimlik,
      }).toEqual({ n: basamaklar[i].enAzDeneme - 1, kimlik: basamaklar[i - 1].kimlik });
    }
  });

  it('🔴 Y7 BANT DARALIR ve bildirilen bant hesaplananı KARŞILAR', () => {
    expect(bantGenisligi(19)).toBeGreaterThan(bantGenisligi(73));
    expect(bantGenisligi(73)).toBeGreaterThan(bantGenisligi(289));
    for (const k of SAYIM_MERDIVENI) {
      if (!k.yuzdeGoster) continue;
      // Bildirilen puan, o sayıdaki GERÇEK belirsizliği KÜÇÜK göstermemeli.
      expect({ kimlik: k.kimlik, yeterli: k.bantPuan >= bantGenisligi(k.enAzDeneme) })
        .toEqual({ kimlik: k.kimlik, yeterli: true });
    }
  });

  it('ortalama İLAN EDİLEN orandan, yaşanan SONUÇTAN gelir', () => {
    const o = defteriOku([satir(25, true), satir(75, false), satir(50, false), satir(50, true)]);
    expect({ deneme: o.deneme, karsilik: o.karsilik, gosterilen: o.gosterilen, senin: o.senin })
      .toEqual({ deneme: 4, karsilik: 2, gosterilen: 50, senin: 50 });
  });

  it('açılış tarihi EN ESKİ satırdır — defter oradan başlar', () => {
    const o = defteriOku([satir(25, true, 5), satir(25, false, 0), satir(25, true, 9)]);
    expect(o.acilisTarihi).toEqual(new Date(Date.UTC(2026, 8, 12, 12, 0, 0)));
  });
});

describe('sınanma defteri — yazıcı', () => {
  it('🔴 Y4+Y5 YAZICI CANLI: dövme bir satır doğurur ve sayı GÖSTERİLENDİR', async () => {
    const def = await prisma.item.findUnique({ where: { itemCode: 'ULTIMATE_MASTER' } });
    const hedef = await prisma.userItem.findFirst({
      where: { userId: USER_1_ID, itemId: def!.id },
      orderBy: { level: 'asc' },
    });
    expect(hedef).not.toBeNull();

    const once = await prisma.userReforgeAttempt.count({ where: { userId: USER_1_ID } });
    // Copy Scroll yolu: kurban gerektirmez (`forge-equipment-loss` fikstürü
    // aynı kapıdan geçiyor). Amaç dövmenin KENDİSİ değil, defterin yazması.
    const res = await refineItem(USER_1_ID, {
      userItemId: hedef!.id,
      useCopyScroll: true,
    } as never);
    const sonra = await prisma.userReforgeAttempt.count({ where: { userId: USER_1_ID } });

    // Y4 — satır DOĞDU.
    expect({ once, sonra }).toEqual({ once, sonra: once + 1 });

    const yazilan = await prisma.userReforgeAttempt.findFirst({
      where: { userId: USER_1_ID },
      orderBy: { createdAt: 'desc' },
    });
    // Y5 — yazılan sayı, oyuncuya DÖNEN sayının ta kendisi.
    expect({
      oran: Number(yazilan!.effectiveChance),
      sonuc: yazilan!.success,
    }).toEqual({ oran: res.effectiveChance, sonuc: res.success });
  }, 60000);

  it('🔴 Y5b ONDALIKLI ORAN YUVARLANMAZ: 98,9252 aynen yazılır', async () => {
    // 🔴 NİYE AYRI BİR İDDİA: Y5 fikstürü Standard seviyede koşuyor ve orada
    //   `calcBaseChance` TAM 100 döndürüyor. Tam sayıda yuvarlama GÖRÜNMEZ —
    //   yani yazıcıya `Math.round` eklense bile Y5 yeşil kalırdı (ölçüldü:
    //   mutasyon M1 tam bu yüzden kaçtı). Yasa ancak ONDALIK ÜRETEN bir yolda
    //   gerçekten korunur ([[feedback_mutasyon_yesil_kalirsa]]: iddia yanlış
    //   bloğu eşleştiriyorsa mutasyon yeşil kalır).
    //
    // Kurulum: Paragon hedefi +12, kurban tier tabanında (+10). Kurban
    // seviyesi hedefinkinden FARKLI olduğu için eşit-seviye bonusu YOK ve
    // scroll da kullanılmıyor ⇒ oran ham `calcBaseChance(12)` = 98,9252.
    const def = await prisma.item.findUnique({ where: { itemCode: 'ULTIMATE_MASTER' } });
    const paragon = await prisma.userItem.findFirst({
      where: { userId: USER_1_ID, itemId: def!.id, level: 10 },
    });
    expect(paragon).not.toBeNull();

    // İki kopyadan biri hedefe yükselir (+12), biri kurban olarak +10 kalır.
    await prisma.userItem.update({
      where: { id: paragon!.id },
      data: { quantity: 1 },
    });
    const hedef = await prisma.userItem.create({
      data: { userId: USER_1_ID, itemId: def!.id, level: 12, quantity: 1 },
    });

    const res = await refineItem(USER_1_ID, {
      userItemId: hedef.id,
      sacrificeUserItemId: paragon!.id,
    } as never);

    expect(res.effectiveChance).toBe(98.9252);
    const yazilan = await prisma.userReforgeAttempt.findFirst({
      where: { userId: USER_1_ID, level: 12 },
      orderBy: { createdAt: 'desc' },
    });
    expect(Number(yazilan!.effectiveChance)).toBe(98.9252);
  }, 60000);

  it('🔴 Y3 ORAN OLDUĞU GİBİ YAZILIR: 0,0748 adımı DB\'den kayıpsız döner', async () => {
    // `calcBaseChance` 99'dan 0,0748'lik adımlarla iner. Tamsayıya yuvarlayan
    // bir kolon, defterin TEK işini (sayıyı değiştirmeden saklamak) bozar.
    const kayit = await prisma.userReforgeAttempt.create({
      data: {
        userId: USER_1_ID,
        itemCode: 'OLCUM_PARCASI',
        level: 4321,
        effectiveChance: 76.5252,
        boostItemsUsed: 0,
        equalLevelBonus: false,
        success: false,
      },
    });
    const geri = await prisma.userReforgeAttempt.findUniqueOrThrow({ where: { id: kayit.id } });
    expect(Number(geri.effectiveChance)).toBe(76.5252);
    await prisma.userReforgeAttempt.delete({ where: { id: kayit.id } });
  }, 60000);

  it('🔴 Y8 DEFTER KİŞİSELDİR: başkasının satırı okumaya karışmaz', async () => {
    const yabanci = `proving-${Date.now()}`;
    await prisma.user.create({
      data: {
        id: yabanci,
        email: `${yabanci}@t.local`,
        username: yabanci.slice(0, 20),
        identities: {},
        provider: 'password',
        platform: 'ios',
        status: 'ACTIVE',
      } as never,
    });
    await prisma.userReforgeAttempt.createMany({
      data: [1, 2, 3].map(() => ({
        userId: yabanci,
        itemCode: 'YABANCI',
        level: 0,
        effectiveChance: 99,
        boostItemsUsed: 0,
        equalLevelBonus: false,
        success: true,
      })),
    });

    // Kendi defterime TEK satır — yabancının üçüyle karışmadığı buradan görülür.
    // ⚠ Bu iddia BAŞKA bir testin yan etkisine yaslanmaz: yaslansaydı sıra
    //   değişince sessizce anlamsızlaşırdı ([[feedback_flaky_test_is_signal]]).
    const oncekiler = await getProvingLedger(USER_1_ID);
    await prisma.userReforgeAttempt.create({
      data: {
        userId: USER_1_ID,
        itemCode: 'BENIM',
        level: 0,
        effectiveChance: 25,
        boostItemsUsed: 0,
        equalLevelBonus: false,
        success: false,
      },
    });

    const benim = await getProvingLedger(USER_1_ID);
    const onunki = await getProvingLedger(yabanci);
    expect({ onunki: onunki.deneme, benim: benim.deneme })
      .toEqual({ onunki: 3, benim: oncekiler.deneme + 1 });

    await prisma.user.delete({ where: { id: yabanci } });
  }, 60000);

  it('🔴 Y9 GERİYE DÖNÜK YAZIM YOK: bildirim kapalı ve kodda üretici yolu yok', () => {
    expect(GECMIS_KURALI.geriyeDonukYazim).toBe(false);
    expect(GECMIS_KURALI.sebep.trim().length).toBeGreaterThan(60);

    // `userReforgeAttempt` satırı YAZAN tek yer dövme akışıdır. `create`/
    // `createMany` çağrılarını say: kaynak ağacında BİR tane olmalı.
    const say = (dizin: string): number => {
      let n = 0;
      for (const ad of fs.readdirSync(path.join(KOK, dizin), { withFileTypes: true })) {
        const tam = path.join(dizin, ad.name);
        if (ad.isDirectory()) n += say(tam);
        else if (ad.name.endsWith('.ts')) {
          const metin = fs
            .readFileSync(path.join(KOK, tam), 'utf8')
            .replace(/\/\*[\s\S]*?\*\//g, '')
            .replace(/^\s*\/\/.*$/gm, '');
          n += (metin.match(/userReforgeAttempt\.create(Many)?\(/g) ?? []).length;
        }
      }
      return n;
    };
    // VAKUM: sayaç sıfır dönerse "yol yok" değil "arama kör" demektir.
    const yazanlar = say('src');
    expect({ yazan: yazanlar }).toEqual({ yazan: 1 });
  });
});
