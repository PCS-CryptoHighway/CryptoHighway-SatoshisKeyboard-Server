/**
 * SEZON EKONOMİSİ — TEK KAYNAK + BAŞLAMIŞ SEZON EZİLMEZ (2026-08-27)
 *
 * ═══ 🔴 İKİ KUSUR, TEK AİLE ════════════════════════════════════════════
 *
 * **(1) `xpPerTier` DÖRT YERDE, ÜÇÜ AYRIŞMIŞ.** `seed-season` 1000 ·
 * `seed-season-2` 1000 · `seed-season-3` **400** · DB varsayılanı 1000.
 * *"Tavan ulaşılamaz"* kusuru BİR KEZ ELLE düzeltildi ve dört ayrı yerden
 * yeniden doğabiliyordu — sonraki seeder 2/3 ihtimalle kusurluyu kopyalar
 * ([[feedback_hatirlamak_mekanizma_degil]]).
 *
 * **(2) SEEDER CANLI SÖZLEŞMEYİ EZİYORDU.** `update` dalı `xpPerTier` ·
 * `maxTier` · `startsAt` · `endsAt` alanlarını KOŞULSUZ yazıyordu. Yani
 * `npx tsx scripts/seed-season-2.ts` komutunu bugün koşan biri, ÖDEMELİ bir
 * premium müşterisi olan CANLI bir sezonun merdivenini ve penceresini
 * yeniden yazardı — ve hiçbir şey söylemezdi.
 *
 * ⚠ VE KARAR ZATEN KAYITLIYDI: `season-chain.service.ts` *"aktif sezonun
 * ekonomisi CANLI BİR SÖZLEŞMEDİR… kusur SCHEDULED sezonda kapatılır"*
 * diyor. Karar vardı, onu UYGULAYAN mekanizma yoktu — bu süit o mekanizma.
 */
import fs from 'fs';
import path from 'path';
import prisma from '../../src/core/config/db';
import {
  SEASON_XP_PER_TIER,
  sezonBaslamisMi,
  sezonGuncellemeAlanlari,
} from '../../src/features/season/season.config';

const KOK = path.resolve(__dirname, '../..');
const ALANLAR = {
  title: 'YENİ',
  startsAt: new Date('2027-01-01T00:00:00Z'),
  endsAt: new Date('2027-02-01T00:00:00Z'),
  xpPerTier: 999,
  maxTier: 77,
  premiumPackKey: 'yeni__premium_pass',
};

describe('sezon ekonomisi — tek kaynak', () => {
  it('🔴 VAKUM: sabit okunabiliyor ve makul', () => {
    expect(SEASON_XP_PER_TIER).toBeGreaterThan(0);
    expect(SEASON_XP_PER_TIER).toBeLessThan(1000);
  });

  it('🔴 ÜÇ SEEDER DE TEK KAYNAKTAN OKUR — kendi sayısını yazamaz', () => {
    // Ölçüm: seeder'da `const XP_PER_TIER = <rakam>;` KALMAMALI.
    const eksik: string[] = [];
    for (const ad of ['seed-season.ts', 'seed-season-2.ts', 'seed-season-3.ts']) {
      const metin = fs.readFileSync(path.join(KOK, 'scripts', ad), 'utf8');
      if (/const XP_PER_TIER\s*=\s*\d+\s*;/.test(metin)) eksik.push(`${ad}: kendi sayısı`);
      if (!metin.includes('SEASON_XP_PER_TIER')) eksik.push(`${ad}: tek kaynağı okumuyor`);
    }
    expect(eksik).toEqual([]);
  });

  it('🔴 DB VARSAYILANI SABİTLE HİZALI — yoksa yeni sezon kusurlu doğar', async () => {
    const r = await prisma.$queryRawUnsafe<Array<{ column_default: string | null }>>(
      `select column_default from information_schema.columns
       where table_name = 'SeasonDefinition' and column_name = 'xpPerTier'`,
    );
    // ⚠ Ölçemezse hüküm VERMEZ, patlar.
    expect(r.length).toBe(1);
    expect(Number(String(r[0].column_default).replace(/\D/g, ''))).toBe(SEASON_XP_PER_TIER);
  });
});

describe('sezon ekonomisi — başlamış sezon ezilmez', () => {
  it('🔴 YENİ SEZON: her alan yazılır', () => {
    expect(sezonGuncellemeAlanlari(null, ALANLAR)).toEqual(ALANLAR);
  });

  it('🔴 HENÜZ BAŞLAMAMIŞ (SCHEDULED, pencere ileride): her alan yazılır', () => {
    const mevcut = { status: 'SCHEDULED', startsAt: new Date('2027-06-01T00:00:00Z') };
    const simdi = new Date('2027-01-01T00:00:00Z');
    expect(sezonGuncellemeAlanlari(mevcut, ALANLAR, simdi)).toEqual(ALANLAR);
  });

  it('🔴 AKTİF SEZON: EKONOMİ ALANLARI YAZILMAZ — canlı sözleşme', () => {
    const mevcut = { status: 'ACTIVE', startsAt: new Date('2026-08-19T00:00:00Z') };
    const c = sezonGuncellemeAlanlari(mevcut, ALANLAR, new Date('2026-08-27T00:00:00Z'));
    expect(c.xpPerTier).toBeUndefined();
    expect(c.maxTier).toBeUndefined();
    expect(c.startsAt).toBeUndefined();
    expect(c.endsAt).toBeUndefined();
    // Zararsız alanlar geçer.
    expect(c.title).toBe('YENİ');
  });

  it('🔴 PENCERESİ AÇILMIŞ AMA HÂLÂ SCHEDULED — yine BAŞLAMIŞ sayılır', () => {
    // Rollover cron'u aralıklarla koşar; arada bir boşluk VAR. Yalnız
    // `status`e bakan bir kapı o boşlukta canlı sezonu ezerdi.
    const mevcut = { status: 'SCHEDULED', startsAt: new Date('2026-08-01T00:00:00Z') };
    const simdi = new Date('2026-08-27T00:00:00Z');
    expect(sezonBaslamisMi(mevcut, simdi)).toBe(true);
    expect(sezonGuncellemeAlanlari(mevcut, ALANLAR, simdi).xpPerTier).toBeUndefined();
  });

  it('🔴 BİTMİŞ SEZON DA EZİLMEZ — tarih geriye yazılmaz', () => {
    const mevcut = { status: 'ENDED', startsAt: new Date('2026-07-01T00:00:00Z') };
    expect(sezonGuncellemeAlanlari(mevcut, ALANLAR).xpPerTier).toBeUndefined();
  });
});
