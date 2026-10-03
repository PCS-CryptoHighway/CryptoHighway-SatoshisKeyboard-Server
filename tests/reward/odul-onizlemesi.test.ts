/**
 * 🥇 ÖDÜL ÖNİZLEMESİ — "ne kazanacağımı bilmiyorum" (2026-08-31).
 *
 * ═══ NEDEN VAR — CANLI ŞİKÂYET ════════════════════════════════════════════
 * The Reader: *"ödülleri de gelmiyor, **ne ödül alacaklarını bile
 * bilmiyorlar**."*
 *
 * 🔬 ÖLÇÜM: ödül tablosunu okuyan TEK uç
 * `requirePermission('leaderboard/READ', ['ADMIN'])` arkasındaydı ve iOS onu
 * **hiç çağırmıyordu** (repo taraması: 0 isabet). Oyuncu, yarıştığı şeyin
 * karşılığını hiçbir yerde göremiyordu.
 *
 * 🪞 KAYITLI BİR AİLENİN İKİZİ: Rewards ekranı da bir kez ADMIN kapılıydı,
 * oyuncu 403 alıyor ve ekran *"bugün içerik yok"* gibi görünüyordu
 * ([[feedback_ikiz_ekran]]).
 *
 * ═══ NE ÇİVİLER ═══════════════════════════════════════════════════════════
 * ① Uç OYUNCUYA AÇIK — `requirePermission` taşımaz.
 * ② Rota `/:title` catch-all'ından ÖNCE gelir. Sonra gelseydi Express
 *    `rewards` kelimesini bir tahta ADI sanardı ve önizlemeye **hiçbir istek
 *    ulaşmazdı** — 404 bile değil, YANLIŞ handler. Sessiz ölüm.
 * ③ Admin ucu HÂLÂ KAPILI — yeni uç bir gevşetme değil, dar bir kapı.
 * ④ İç kimlikler SIZMAZ (`configId`/`id`/zaman damgaları).
 * ⑤ Konfigürasyon yoksa 404 değil `active:false` + boş liste: *"ödül yok"*
 *    ile *"soru sorulamadı"* aynı şekle sahip olamaz ([[feedback_vakum_basari]]).
 */
import fs from 'fs';
import path from 'path';

const KOK = path.resolve(__dirname, '..', '..');
const oku = (rel: string) => fs.readFileSync(path.join(KOK, rel), 'utf-8');

function kodu_ayikla(src: string): string {
  return src
    .replace(/\/\*[\s\S]*?\*\//g, m => m.replace(/[^\n]/g, ' '))
    .split('\n')
    .map(l => {
      const i = l.indexOf('//');
      if (i < 0) return l;
      const once = l.slice(0, i);
      return (once.match(/'/g) ?? []).length % 2 === 1 ? l : once;
    })
    .join('\n');
}

const ROTA = kodu_ayikla(oku('src/features/leaderboard/leaderboard.route.ts'));
const CTRL = kodu_ayikla(oku('src/features/leaderboard/reward/leaderboard.reward.controller.ts'));

describe('ÖDÜL ÖNİZLEMESİ · oyuncu ne kazanacağını görebilir', () => {
  it('🔴 VAKUM: rota ve controller okundu', () => {
    expect(ROTA.length).toBeGreaterThan(2000);
    expect(CTRL.length).toBeGreaterThan(2000);
  });

  it('🔴 UÇ VAR ve OYUNCUYA AÇIK — `requirePermission` taşımaz', () => {
    const satir = ROTA.split('\n').find(l => l.includes("'/rewards/preview'"));
    expect(satir).toBeDefined();
    expect(satir!).not.toContain('requirePermission');
    expect(satir!).toContain('getRewardPreviewHandler');
  });

  /**
   * 🔴 ROTA SIRASI BİR ÜSLUP DEĞİL BİR DAVRANIŞTIR. `/rewards/preview`
   * `/:title`ten SONRA gelirse Express `rewards`i bir tahta adı sanar ve
   * önizleme handler'ına **hiçbir istek ulaşmaz** — sessiz ölüm.
   */
  it('🔴 ROTA `/:title` CATCH-ALL`INDAN ÖNCE — yoksa hiç eşleşmez', () => {
    const onizleme = ROTA.indexOf("'/rewards/preview'");
    const catchAll = ROTA.indexOf("router.get('/:title'");
    expect(onizleme).toBeGreaterThan(-1); // vakum
    expect(catchAll).toBeGreaterThan(-1); // vakum
    expect(onizleme).toBeLessThan(catchAll);
  });

  it('🔒 ADMIN UCU HÂLÂ KAPILI — bu bir gevşetme DEĞİL, dar bir kapı', () => {
    const satirlar = ROTA.split('\n');
    const i = satirlar.findIndex(l => l.includes("'/rewards/config'") && !l.includes('preview'));
    expect(i).toBeGreaterThan(-1); // vakum: admin ucu duruyor
    const blok = satirlar.slice(i, i + 3).join('\n');
    expect(blok).toContain('requirePermission');
  });

  it('🔒 İÇ KİMLİKLER SIZMAZ — yalnız sıra aralığı + ödül', () => {
    const bas = CTRL.indexOf('export async function getRewardPreviewHandler');
    expect(bas).toBeGreaterThan(-1); // vakum
    const govde = CTRL.slice(bas);
    // Yanıt açıkça alan alan kuruluyor; ham `config.tiers` spread EDİLMİYOR.
    expect(govde).toMatch(/minRank:\s*t\.minRank/);
    expect(govde).toMatch(/maxRank:\s*t\.maxRank/);
    expect(govde).not.toMatch(/\.\.\.t[,\s}]/);
    expect(govde).not.toContain('configId');
  });

  it('🔴 ÖDÜL OKUNUR — `odulOzeti` ile, AD HARİTASIYLA özetlenir (F25.14)', () => {
    const bas = CTRL.indexOf('export async function getRewardPreviewHandler');
    const govde = CTRL.slice(bas);
    // 09-04 ölçümü: önizleme "1 APS_MASTER" basıyordu — iç kod, ad değil.
    // Harita TEK sorguyla, TÜM kademeler için gelir (kademe başına sorgu değil).
    expect(govde).toMatch(/const adlar = await itemAdlari\(/);
    expect(govde).toMatch(/config\.tiers\.flatMap\(t => odulItemKodlari\(t\.rewards\)\)/);
    // KARAR 52 (h): özet oyuncunun dilinde (`req.locale`).
    expect(govde).toMatch(/summary:\s*odulOzeti\(t\.rewards,\s*req\.locale === 'tr' \? 'tr' : 'en',\s*adlar\)/);
    // Haritasız çağrı (ham kod yolu) GERİ GELMEZ.
    expect(govde).not.toMatch(/summary:\s*odulOzeti\(t\.rewards(,\s*[^,)]+)?\)/);
  });

  /**
   * 🔒 "ÖDÜL YOK" ile "SORU SORULAMADI" AYNI ŞEKLE SAHİP OLAMAZ. 404 dönseydi
   * istemci ikisini ayırt edemezdi ve ekran boş kalırdı — tam da düzelttiğimiz
   * kusur ([[feedback_vakum_basari]]).
   */
  it('🔒 KONFİGÜRASYON YOKSA 404 DEĞİL — `active:false` + BOŞ liste', () => {
    const bas = CTRL.indexOf('export async function getRewardPreviewHandler');
    const govde = CTRL.slice(bas);
    expect(govde).toMatch(/active:\s*false/);
    expect(govde).toMatch(/tiers:\s*\[\]/);
    // 404 yolu YOK.
    expect(govde).not.toContain('status(404)');
  });

  it('🔒 PASİF KONFİGÜRASYON DA ÖDÜL SAYILMAZ', () => {
    const bas = CTRL.indexOf('export async function getRewardPreviewHandler');
    const govde = CTRL.slice(bas);
    expect(govde).toMatch(/!config \|\| !config\.isActive/);
  });
});
