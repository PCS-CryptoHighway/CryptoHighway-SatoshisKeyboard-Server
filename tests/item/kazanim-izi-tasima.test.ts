import fs from 'fs';
import path from 'path';

import prisma from '../../src/core/config/db';
import { resetDatabase } from '../utils/resetDatabase';
import {
  KAZANIM_SIRASI,
  kazanilmisMi,
  kazanimGucu,
  type ItemAcquisition,
} from '../../src/features/user/item/kazanim';
import { KANAL_DEFTERI } from '../../src/features/user/item/kanal-haritasi';
import { applyMutationTx } from '../../src/features/memoryCore/economy.service';

/**
 * KAZANIM İZİ ÇAĞIRANDAN TAŞINIR — 21.24 (2026-09-12).
 *
 * `applyMutationTx` bir KAVŞAKTIR: IAP paketi de, etkinlik ödülü de, sezon
 * kademesi de oradan akıyor. Geçit kazanımın CİNSİNİ bilemediği için yıllarca
 * `UNKNOWN` yazdı — ve `UNKNOWN` ROZET BASMAZ. Sonuç: görev ve sezon ödülleri
 * KAZANILMIŞ olduğu hâlde kanıtsız doğuyordu. `kanal-haritasi.ts` bunu iki
 * kanalda birden `izKusuru` alanıyla ADIYLA itiraf ediyordu.
 *
 * Çözüm geçide TAHMİN ETTİRMEK değil, BİLENİN SÖYLEMESİ.
 *
 * ═══ SEKİZ YASA ════════════════════════════════════════════════════════════
 *  Y1 VAKUM — merdiven dolu, iki yeni basamak içinde, iki kanal izini yazıyor.
 *  Y2 GRUP SIRASI DOKUNULMAZ — her `EARNED_*`, her kazanılmamış izden GÜÇLÜ.
 *     (Grup İÇİ sıra tartışmaya açık; gruplar arası KAPALI.)
 *  Y3 SÖYLENMEYEN İZ `UNKNOWN` KALIR — fail-closed, örtük `EARNED_*` YOK.
 *  Y4 SÖYLENEN İZ YAZILIR — `acquisition` verildiğinde satıra o iz düşer.
 *  Y5 İZ YALNIZ YUKARI — zayıf iz güçlüyü EZMEZ (aynı parça ikinci kez
 *     daha zayıf bir yoldan gelirse rozet DÜŞMEZ).
 *  Y6 PARA BİRİMİ İZSİZ — GOLD satırı `UNKNOWN` kalır; rozet orada anlamsız.
 *  Y7 İKİ KANALIN İTİRAFI KAPANDI — `izKusuru` alanı DÜŞTÜ ve `izYazar`
 *     kazanılmış bir ize taşındı.
 *  Y8 KABLOLAMA CANLI — iki çağrı yeri gerçekten `acquisition` geçiyor.
 *  Y9 PREMIUM HAT ROZET ALMAZ — sezonun PARALI hattı `EARNED_*` yazamaz;
 *     kazanılmışlık satılamaz ("zorluk satılamaz" · pay-to-win yasağı).
 *  Y10 ETİKET DE TAŞINIR — `bugunkuEtiket` kaynakta YORUM değil DEĞER.
 *
 * ═══ MUTASYON HARİTASI ═════════════════════════════════════════════════════
 *  M1 `cmd.acquisition ?? 'UNKNOWN'` → `'UNKNOWN'` (geçit izi yutar)     ⇒ Y4
 *  M2 `cmd.acquisition ?? 'UNKNOWN'` → `cmd.acquisition!`                ⇒ Y3
 *  M3 `EARNED_QUEST` merdivende PURCHASED_GOLD'un ÜSTÜNDEN ALTINA       ⇒ Y2
 *  M4 season çağrısından `acquisition` satırı silinir                    ⇒ Y8
 *  M5 quest çağrısından `acquisition` satırı silinir                     ⇒ Y8
 */

const EK = `iz${Date.now()}`;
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

/** Ölçümün eşyası — izole kutuda katalog BOŞ doğar, fikstür kendi kurar. */
const ESYA = `${EK}_REL`;

async function esyaAc() {
  await prisma.item.create({
    data: {
      name: 'Iz Olcum Parcasi',
      imageUrl: 'https://example.invalid/i.png',
      itemCode: ESYA,
      consumable: false,
      description: 'kazanım izi ölçümü',
      status: 'ACTIVE',
    } as never,
  });
  // GOLD da bir `Item` satırıdır ve izole kutuda katalog boş doğar. Onsuz Y6
  // "eşya yok" diye düşerdi ve düşüşün SEBEBİ yasayla ilgisiz olurdu —
  // yanlış sebeple kırmızı, kanıt değildir.
  await prisma.item.create({
    data: {
      name: 'Gold',
      imageUrl: 'https://example.invalid/g.png',
      itemCode: 'GOLD',
      consumable: true,
      description: 'para birimi',
      status: 'ACTIVE',
    } as never,
  });
}

async function birEsyaKodu(): Promise<string> {
  return ESYA;
}

async function izOku(userId: string, itemCode: string): Promise<string | null> {
  const s = await prisma.userItem.findFirst({
    where: { userId, item: { itemCode } },
    select: { acquisition: true },
  });
  return s?.acquisition ?? null;
}

beforeAll(async () => {
  await resetDatabase();
  await kullaniciAc(UID);
  await esyaAc();
}, 120000);

afterAll(async () => {
  await prisma.$disconnect();
});

/** Kaynağı YORUMLARDAN ARINDIRILMIŞ okur — bir yorum kodu taklit edemesin. */
const oku = (d: string) =>
  fs
    .readFileSync(path.join(process.cwd(), d), 'utf-8')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/^\s*\/\/.*$/gm, '');

describe('kazanım izi — geçit tahmin etmez, BİLEN söyler', () => {
  it('🔴 Y1 VAKUM: merdiven dolu, iki yeni basamak içinde', () => {
    expect(KAZANIM_SIRASI.length).toBeGreaterThanOrEqual(9);
    expect(KAZANIM_SIRASI).toContain('EARNED_QUEST');
    expect(KAZANIM_SIRASI).toContain('EARNED_SEASON');
    expect(KANAL_DEFTERI.QUEST_REWARD.izYazar).toBe('EARNED_QUEST');
    expect(KANAL_DEFTERI.SEASON_TIER.izYazar).toBe('EARNED_SEASON');
  });

  it('🔴 Y2 GRUP SIRASI DOKUNULMAZ: her EARNED_*, her kazanılmamıştan güçlü', () => {
    const kazanilmislar = KAZANIM_SIRASI.filter(kazanilmisMi);
    const otekiler = KAZANIM_SIRASI.filter(a => !kazanilmisMi(a));
    expect(kazanilmislar.length).toBeGreaterThanOrEqual(5);
    expect(otekiler.length).toBeGreaterThanOrEqual(4);
    const enZayifKazanilmis = Math.min(...kazanilmislar.map(kazanimGucu));
    const enGucluOteki = Math.max(...otekiler.map(kazanimGucu));
    expect(enZayifKazanilmis).toBeGreaterThan(enGucluOteki);
  });

  it('🔴 Y3 SÖYLENMEYEN İZ `UNKNOWN` KALIR — örtük EARNED_* yok', async () => {
    const kod = await birEsyaKodu();
    await prisma.$transaction(tx =>
      applyMutationTx(tx, {
        userId: UID,
        kind: 'QUEST_REWARD',
        source: 'GAMEPLAY',
        items: [{ itemCode: kod, quantity: 1 }],
        idempotencyKey: `${EK}:sessiz`,
        description: 'iz söylenmedi',
      }),
    );
    expect(await izOku(UID, kod)).toBe('UNKNOWN');
  });

  it('🔴 Y4 SÖYLENEN İZ YAZILIR', async () => {
    const kod = await birEsyaKodu();
    await prisma.$transaction(tx =>
      applyMutationTx(tx, {
        userId: UID,
        kind: 'SEASON_REWARD',
        source: 'GAMEPLAY',
        items: [{ itemCode: kod, quantity: 1 }],
        acquisition: 'EARNED_SEASON',
        idempotencyKey: `${EK}:sezon`,
        description: 'iz söylendi',
      }),
    );
    expect(await izOku(UID, kod)).toBe('EARNED_SEASON');
  });

  it('🔴 Y5 İZ YALNIZ YUKARI: zayıf iz güçlüyü EZMEZ', async () => {
    const kod = await birEsyaKodu();
    // Aynı parça ikinci kez DAHA ZAYIF bir yoldan gelsin.
    await prisma.$transaction(tx =>
      applyMutationTx(tx, {
        userId: UID,
        kind: 'QUEST_REWARD',
        source: 'GAMEPLAY',
        items: [{ itemCode: kod, quantity: 1 }],
        acquisition: 'EARNED_QUEST',
        idempotencyKey: `${EK}:zayif`,
        description: 'daha zayıf iz',
      }),
    );
    // Rozet DÜŞMEZ — güçlü iz yerinde kalır.
    expect(await izOku(UID, kod)).toBe('EARNED_SEASON');
    expect(kazanimGucu('EARNED_QUEST')).toBeLessThan(kazanimGucu('EARNED_SEASON'));
  });

  it('🔴 Y6 PARA BİRİMİ İZSİZ: GOLD satırı UNKNOWN kalır', async () => {
    await prisma.$transaction(tx =>
      applyMutationTx(tx, {
        userId: UID,
        kind: 'SEASON_REWARD',
        source: 'GAMEPLAY',
        deltaGold: 50,
        acquisition: 'EARNED_SEASON',
        idempotencyKey: `${EK}:gold`,
        description: 'para birimi',
      }),
    );
    // Rozet fikri para biriminde ANLAMSIZDIR; `acquisition` verilse bile
    // GOLD satırı UNKNOWN doğar (geçit onu ayrı dalda yazıyor).
    expect(await izOku(UID, 'GOLD')).toBe('UNKNOWN');
  });

  it('🔴 Y7 İKİ KANALIN İTİRAFI KAPANDI', () => {
    expect(KANAL_DEFTERI.QUEST_REWARD.izKusuru).toBeUndefined();
    expect(KANAL_DEFTERI.SEASON_TIER.izKusuru).toBeUndefined();
    // Ve ikisi de artık KAZANILMIŞ bir iz yazıyor.
    expect(kazanilmisMi(KANAL_DEFTERI.QUEST_REWARD.izYazar)).toBe(true);
    expect(kazanilmisMi(KANAL_DEFTERI.SEASON_TIER.izYazar)).toBe(true);
  });

  it('🔴 Y8 KABLOLAMA CANLI: iki çağrı yeri gerçekten iz geçiyor', () => {
    // ⚠ NİYE ŞEKİL DEĞİL DESEN: ilk yazımda bu iddia `acquisition: 'EARNED_SEASON'`
    //   dizesini HARFİYEN arıyordu ve sezon çağrısı doğru sebeple koşullu hâle
    //   gelince (premium hat rozet almaz — Y9) KENDİ DOĞRU KODUNU kırmızı yaktı.
    //   Bir metin çivisi kablonun VARLIĞINI sınamalı, yazarın o gün seçtiği
    //   sözdizimini değil ([[feedback_satir_referansi_curur]]). Yakalaması
    //   gereken tek şey kablonun SESSİZCE KOPMASIDIR.
    const kablo = (iz: string) => new RegExp(`acquisition:[^,\n]*'${iz}'`);

    expect(oku('src/features/season/season.service.ts'))
      .toMatch(kablo('EARNED_SEASON'));
    expect(oku('src/features/quest/quest.service.ts'))
      .toMatch(kablo('EARNED_QUEST'));
    // Geçit izi ÇAĞIRANDAN alıyor ve yokluğu UNKNOWN'a düşürüyor.
    expect(oku('src/features/memoryCore/economy.service.ts'))
      .toContain("cmd.acquisition ?? 'UNKNOWN'");
  });

  it('🔴 Y9 PREMIUM HAT ROZET ALMAZ: kazanılmışlık satılamaz', () => {
    // Sezonun İKİ hattı var ve biri PARAYLA açılıyor. İkisine de `EARNED_SEASON`
    // yazmak, bu deponun para etiğinin tam merkezine dokunurdu: *"zorluk
    // satılamaz"* · *"pay-to-win yapısal olarak imkânsız"*. Tırmanışın kendisi
    // (HXP) iki hatta da AYNI — rozeti veren tırmanış DEĞİL, tırmanışın
    // ÖDEMESİZ karşılığıdır. Premium satırı izsiz doğar: eşya verilir, KANIT
    // verilmez.
    const kaynak = oku('src/features/season/season.service.ts');
    const satir = kaynak.split('\n').find(l => l.includes("'EARNED_SEASON'")) ?? '';
    expect({ satirVar: satir.length > 0 }).toEqual({ satirVar: true });
    // İz ÜCRETSİZ hatta KOŞULLU bağlı; koşul düzleşirse premium de rozet alır.
    expect({ kosullu: /TRACK_FREE/.test(satir) }).toEqual({ kosullu: true });
  });

  it('🔴 Y10 ETİKET DE ÇAĞIRANDAN TAŞINIR: yorum değil DEĞER', () => {
    // Mühür defteri her kanal için bir `bugunkuEtiket` vaat ediyor (oyuncunun
    // envanterde OKUDUĞU cümle). O etiket kaynakta yalnız bir YORUM olarak
    // geçseydi, vaat kâğıtta kalır ve satır `sourceLabel: null` doğardı —
    // rozet basılır ama neden basıldığı yazmazdı.
    expect(oku('src/features/quest/quest.service.ts'))
      .toMatch(/acquisitionLabel:[^,\n]*'Günlük Görevler'/);
    expect(oku('src/features/season/season.service.ts'))
      .toMatch(/acquisitionLabel:[^,\n]*'Sezon kademesi'/);
    // Ve geçit onu `addUserItemByCode`'un `sourceLabel`ine GERÇEKTEN taşıyor.
    expect(oku('src/features/memoryCore/economy.service.ts'))
      .toContain('cmd.acquisitionLabel ?? null');
  });
});
