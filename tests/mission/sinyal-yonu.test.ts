/**
 * SİNYAL YÖNÜ — her emir SHORT açılıyordu (2026-08-21)
 *
 * ═══ KAPATILAN KUSUR ═════════════════════════════════════════════════════
 * `openSignalOrder` `side`ı SABİT `DeploymentSide.ATTACK` olarak açıyordu.
 * Matematik `sanitize-side.ts`te yazılı ve değişmez:
 *   ATTACK    → pnl = (giriş − güncel) × size ⇒ fiyat DÜŞERSE kazanır = SHORT
 *   REINFORCE → pnl = (güncel − giriş) × size ⇒ fiyat YÜKSELİRSE kazanır = LONG
 * Yani sinyalin yönü ne olursa olsun, açılan pozisyon SHORT'tu.
 * PROD ÖLÇÜMÜ: 39 MISSION emrinin 39'u ATTACK.
 *
 * ⚠ BU BİR PnL HATASI OLMADAN ÖNCE BİR ÖĞRETİ HATASIDIR.
 * `Doctrine/LONG_SHORT_INVERSION.md` bulgu F: *"the product's 'correct answer'
 * in an uptrend is the position that profits from a fall."* Prod'daki tek
 * sinyal `BULLISH` + `UPTREND` iken `truePositionLabel: 'ATTACK'` taşıyordu —
 * oyun, piyasa yükselirken düşüşten kazanan pozisyonu doğru cevap diye
 * öğretiyordu.
 *
 * ═══ ÇİVİLENEN SÖZLEŞME ══════════════════════════════════════════════════
 * 1. 🔴 LONG → REINFORCE, SHORT → ATTACK (matematiğin kendisi).
 * 2. Ham enum toleransı KORUNUR — bugünkü içerik `'ATTACK'` yazıyor ve bu
 *    değer kabul edilmeseydi deploy sinyal yolunu ANINDA durdururdu.
 * 3. 🔴 BİLİNMEYEN DEĞERDE EMİR AÇILMAZ — fırlatır. Yönü bilinmeyen bir
 *    pozisyon açmak, yanlış yönde açmakla aynı sınıftır.
 * 4. Sabit `side: DeploymentSide.ATTACK` bir daha KODA GİRMEZ (yapısal).
 */
import { DeploymentSide } from '@prisma/client';
import { sinyalYonunuTuret } from '../../src/features/mission/mission.service';
import { HttpError } from '../../src/core/types/error';
import prisma from '../../src/core/config/db';
import fs from 'fs';
import path from 'path';

afterAll(async () => {
  await prisma.$disconnect();
});

const KAYNAK = path.join(process.cwd(), 'src/features/mission/mission.service.ts');
const ham = fs.readFileSync(KAYNAK, 'utf-8');
const kod = ham
  .replace(/\/\*[\s\S]*?\*\//g, '')
  .split('\n')
  .map(l => {
    const i = l.indexOf('//');
    return i < 0 ? l : l.slice(0, i);
  })
  .join('\n');

describe('Sinyal yönü — etiketten türetilir, uydurulmaz', () => {
  it('🔴 VAKUM KORUMASI: fonksiyon GERÇEKTEN çağrılabiliyor', () => {
    // Pozitif yol çalışmıyorsa aşağıdaki "fırlatır" iddiaları boş kalır.
    expect(sinyalYonunuTuret('LONG')).toBe(DeploymentSide.REINFORCE);
  });

  it('🔴 LONG → REINFORCE (fiyat yükselirse kazanır) — matematiğin kendisi', () => {
    expect(sinyalYonunuTuret('LONG')).toBe(DeploymentSide.REINFORCE);
    expect(sinyalYonunuTuret('long')).toBe(DeploymentSide.REINFORCE);
    expect(sinyalYonunuTuret('  Long  ')).toBe(DeploymentSide.REINFORCE);
  });

  it('🔴 SHORT → ATTACK (fiyat düşerse kazanır)', () => {
    expect(sinyalYonunuTuret('SHORT')).toBe(DeploymentSide.ATTACK);
    expect(sinyalYonunuTuret('short')).toBe(DeploymentSide.ATTACK);
  });

  it('HAM ENUM TOLERANSI korunur — bugünkü içeriğin dağarcığı', () => {
    // Bu satır olmasaydı deploy sinyal yolunu ANINDA durdururdu: prod'daki
    // tek sinyal `truePositionLabel: 'ATTACK'` taşıyor.
    expect(sinyalYonunuTuret('ATTACK')).toBe(DeploymentSide.ATTACK);
    expect(sinyalYonunuTuret('REINFORCE')).toBe(DeploymentSide.REINFORCE);
  });

  it('🔴 BİLİNMEYEN DEĞERDE EMİR AÇILMAZ — tahmin edilmez, FIRLATIR', () => {
    for (const kotu of ['', '   ', 'BUY', 'YUKARI', 'null', 'undefined', 'ATTACKK']) {
      expect(() => sinyalYonunuTuret(kotu)).toThrow(HttpError);
    }
    expect(() => sinyalYonunuTuret(null)).toThrow(HttpError);
    expect(() => sinyalYonunuTuret(undefined)).toThrow(HttpError);
  });

  it('HATA KODU aranabilir ve etiketi TAŞIR — teşhis edilebilir olmalı', () => {
    try {
      sinyalYonunuTuret('BUY');
      throw new Error('fırlatmalıydı');
    } catch (e) {
      expect(e).toBeInstanceOf(HttpError);
      const h = e as HttpError;
      expect(h.statusCode).toBe(422);
      expect(JSON.stringify(h)).toContain('BUY');
    }
  });
});

describe('🔴 YAPISAL: sabit yön koda bir daha girmez', () => {
  it('VAKUM KORUMASI: kaynak okundu, yorum sökücü kör değil', () => {
    expect(ham.length).toBeGreaterThan(5000);
    expect(kod).toMatch(/openSignalOrder/);
    expect(kod).not.toMatch(/KAPATILAN KUSUR/); // yorum blokları söküldü
  });

  it('🔴 `side: DeploymentSide.ATTACK` SABİTİ KODDA YOK', () => {
    // Eski hâlin birebir imzası. Geri gelirse bu kırılır.
    expect(kod).not.toMatch(/side:\s*DeploymentSide\.ATTACK/);
    // Ve yön parametreden geliyor:
    expect(kod).toMatch(/side:\s*params\.side/);
  });

  it('YÖN ZİNCİRİN BAŞINDAN TAŞINIR — ara katmanda türetilmez', () => {
    // `reconcileSignalPositions` kendi başına türetirse, sinyali görmeyen
    // başka bir çağıran yanlış yön geçirebilir ve kimse fark etmez.
    expect(kod).toMatch(/side:\s*sinyalYonunuTuret\(signal\.truePositionLabel\)/);
    // ⚠ KESİT SINIRI ÖLÇÜLDÜ, TAHMİN EDİLMEDİ: `increaseMissionEnergy` (satır
    // ~148) `reconcileSignalPositions`tan (~203) ÖNCE geliyor. İlk yazımda
    // sınırları ters vermiştim ve kesit BOŞ çıktı — vakum kontrolü kendi
    // testimin deliğini yakaladı. Doğru üst sınır: fonksiyonun kendi sonu.
    const recBas = kod.indexOf('const reconcileSignalPositions');
    expect(recBas).toBeGreaterThan(-1);
    const rec = kod.slice(recBas, recBas + 3000);
    expect(rec.length).toBeGreaterThan(100); // vakum
    expect(rec).toMatch(/openSignalOrder\(\{/); // doğru kesitteyiz
    expect(rec).not.toMatch(/sinyalYonunuTuret/);
  });
});
