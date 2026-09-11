import fs from 'fs';
import path from 'path';

import prisma from '../../src/core/config/db';
import { resetDatabase } from '../utils/resetDatabase';
import {
  _tanikSayisi,
  _tanikliklariSifirla,
  ciplakMiKapandi,
  tanigiSil,
  zinciriTanikla,
} from '../../src/features/lfa/lfa.ciplak-zincir';
import {
  REKOR_ANAHTARLARI,
  SUNUCU_MUHURLU,
  rekorlariOku,
  sunucuMuhurluMu,
  yuksekSuIsaretiYaz,
} from '../../src/features/user/user-record.service';

/**
 * ÇIPLAK ZİNCİR (BARE CHAIN) — 21.17 (2026-09-12).
 *
 * Yemin: Omegatsu eşiğine HİÇBİR ŞEY KUŞANMADAN ulaşmak. Kuşandığın her şey
 * döngünün ortasını kısaltır; çıplak zincir kısaltmayı kaldırır. Geri gelen
 * şey bir ödül değil, kimin yaptığının KAYDIDIR.
 *
 * ═══ SEKİZ YASA ════════════════════════════════════════════════════════════
 *  Y1 ÇIPLAK AÇILIP ÇIPLAK KAPANAN zincir çentiği HAK EDER.
 *  Y2 KUŞANILI AÇILAN zincir, sonradan çıplak kalsa bile ETMEZ — yemin
 *     zincirin TAMAMI içindir; yoksa "ortayı kuşanılı geç, sonunda çıkar"
 *     tam da kaldırdığını iddia ettiği kısaltmayı ödüllendirirdi.
 *  Y3 ORTADA BİR KEZ kuşanan zincir ETMEZ — kirlenen temizlenmez.
 *  Y4 COMBO DÜŞÜNCE yeni zincir başlar ve yemin SIFIRDAN kurulur: kirli bir
 *     zincirin ardından çıplak açılan zincir hak EDER.
 * Y4b COMBO YERİNDE DURUNCA zincir SÜRER — kir silinmez. Bu yasa bir
 *     mutasyonun çürüttüğü iddiadan doğdu: ilk yazım eşitliği de "yeni
 *     zincir" sayıyordu ve duraksayan bir combo kirli koşuyu TEMİZLİYORDU.
 *  Y5 TANIKLIK YOKSA ÇENTİK YOK — "bilmiyorum" ile "evet" aynı cevap değil
 *     (süreç yeniden başlarsa kapı KAPALI tarafa düşer).
 *  Y6 OKUNAMAYAN COMBO tanıklığı DÜŞÜRÜR, uydurmaz.
 *  Y7 ÇENTİK KAPALI KÜMEDE ve 0→1'dir; ikinci kez yazım defteri BÜYÜTMEZ.
 *  Y8 KABLOLAMA CANLI — tanık tap yolunda çağrılıyor, çentik TEMİZ KOŞU
 *     kolunda yazılıyor (bayraklı koşu yemine de yazamaz) ve kuşanım
 *     gerçeği efektlerden DEĞİL sorgunun kendisinden doğuyor.
 *  Y9 YEMİN BEYAN EDİLEMEZ — çentik SUNUCU MÜHÜRLÜDÜR; `source='client'`
 *     yazımı reddedilir. Defterin `seed` ucu 20.46'da bilerek istemciye
 *     açılmıştı ve o gerekçe ÖLÇÜLEN rekorlar içindi; bir yemin ölçüm değil.
 *     Açık kalsaydı çentik bir `UserDefaults` satırıyla alınabilirdi.
 * Y10 KAPI YAZIM FONKSİYONUNDA — uçta değil. Uca konsaydı ikinci bir çağrı
 *     yeri açıldığı gün sessizce delinirdi.
 *
 * ═══ MUTASYON HARİTASI ═════════════════════════════════════════════════════
 *  M1 `temiz: ciplak` → `temiz: true` (yeni zincir daima temiz)        ⇒ Y2
 *  M2 `onceki.temiz && ciplak` → `onceki.temiz` (kirlenme yutulur)     ⇒ Y3
 *  M3 `combo < onceki.sonCombo` → `combo <= …` (gevşetme)          ⇒ Y4b
 *  M4 `?.temiz === true` → `?.temiz !== false` (yokluk evet sayılır)   ⇒ Y5
 *  M5 `effects.ciplak = equipped.length === 0 && !badge…` → `true`     ⇒ Y8
 *  M8 `SUNUCU_MUHURLU = ['vow.bareChain']` → `[]` (mühür kalkar)     ⇒ Y9
 */

const EK = `cz${Date.now()}`;
const UID = `${EK}-u`;
const VOW = 'vow.bareChain';

beforeAll(async () => {
  await resetDatabase();
  await prisma.user.create({
    data: {
      id: UID,
      email: `${UID}@t.local`,
      username: UID.slice(0, 20),
      identities: {},
      provider: 'password',
      platform: 'ios',
      status: 'ACTIVE',
    } as never,
  });
}, 120000);

afterAll(async () => {
  await prisma.$disconnect();
});

beforeEach(() => {
  _tanikliklariSifirla();
});

describe('çıplak zincir — yemin zincirin TAMAMI için verilir', () => {
  it('🔴 VAKUM: anahtar kapalı kümede ve defter boş başlıyor', async () => {
    expect(REKOR_ANAHTARLARI).toContain(VOW);
    expect(await rekorlariOku(UID)).not.toHaveProperty(VOW);
    expect(_tanikSayisi()).toBe(0);
  });

  it('🔴 Y1 ÇIPLAK açılıp ÇIPLAK kapanan zincir çentiği HAK EDER', () => {
    zinciriTanikla(UID, '1', true);
    zinciriTanikla(UID, '2', true);
    zinciriTanikla(UID, '3', true);
    expect(ciplakMiKapandi(UID)).toBe(true);
  });

  it('🔴 Y2 KUŞANILI açılan zincir, sonunda çıplak kalsa bile ETMEZ', () => {
    zinciriTanikla(UID, '1', false); // açılış kuşanılı
    zinciriTanikla(UID, '2', true);
    zinciriTanikla(UID, '3', true);
    expect(ciplakMiKapandi(UID)).toBe(false);
  });

  it('🔴 Y3 ORTADA bir kez kuşanan zincir ETMEZ — kirlenen temizlenmez', () => {
    zinciriTanikla(UID, '1', true);
    zinciriTanikla(UID, '2', false); // tek bir kuşanılı an yeter
    zinciriTanikla(UID, '3', true);
    expect(ciplakMiKapandi(UID)).toBe(false);
  });

  it('🔴 Y4 COMBO DÜŞÜNCE yemin SIFIRDAN kurulur', () => {
    zinciriTanikla(UID, '1', false);
    zinciriTanikla(UID, '2', false);
    expect(ciplakMiKapandi(UID)).toBe(false);
    // Zincir koptu (combo GERİLEDİ) → YENİ zincir, çıplak açılıyor.
    zinciriTanikla(UID, '1', true);
    zinciriTanikla(UID, '2', true);
    expect(ciplakMiKapandi(UID)).toBe(true);
  });

  it('🔴 Y4b COMBO YERİNDE DURUNCA zincir SÜRER — kir silinmez', () => {
    // 🔴 Bu yasa bir mutasyonun ÇÜRÜTTÜĞÜ iddiadan doğdu (M3, 2026-09-12).
    //    İlk yazım eşitliği de "yeni zincir" sayıyordu; combo bir kez
    //    duraksadığında (Omegatsu tüketimi, aynı değerin yeniden bildirimi)
    //    KİRLİ bir zincir o anda TEMİZ damgası alıyordu.
    zinciriTanikla(UID, '5', false); // kirli açılış
    zinciriTanikla(UID, '6', false);
    // Combo yerinde duruyor VE kuşanım o an boş — zincir yine de KİRLİ.
    zinciriTanikla(UID, '6', true);
    expect(ciplakMiKapandi(UID)).toBe(false);
    zinciriTanikla(UID, '7', true);
    expect(ciplakMiKapandi(UID)).toBe(false);
  });

  it('🔴 Y5 TANIKLIK YOKSA çentik YOK — bilmiyorum ≠ evet', () => {
    expect(ciplakMiKapandi(`${UID}-hic-taplamadi`)).toBe(false);
    zinciriTanikla(UID, '1', true);
    expect(ciplakMiKapandi(UID)).toBe(true);
    tanigiSil(UID); // zincir kapandı / süreç yeniden başladı
    expect(ciplakMiKapandi(UID)).toBe(false);
  });

  it('🔴 Y6 OKUNAMAYAN combo tanıklığı DÜŞÜRÜR, uydurmaz', () => {
    zinciriTanikla(UID, '1', true);
    zinciriTanikla(UID, 'NaN', true);
    expect(ciplakMiKapandi(UID)).toBe(false);
    expect(_tanikSayisi()).toBe(0);
  });

  it('🔴 Y7 ÇENTİK 0→1 ve ikinci yazım defteri ne BÜYÜTÜR ne ÇOĞALTIR', async () => {
    expect(await yuksekSuIsaretiYaz(UID, VOW, '1', 'server')).toBe('1');
    // İkinci çentik: `GREATEST(1,1) = 1` → değer YÜKSELMEZ ve satır ÇOĞALMAZ.
    // ⚠ Dönüşün `null` olmasını BEKLEMİYORUZ ve bu bilerek: fonksiyon "yazıldı
    //   mı"yı değil "defterdeki değer benimkine eşit mi"yi döndürüyor, eşit
    //   yazımda da dolu dönüyor. Ölçülen şey DEFTERİN KENDİSİ — bir iddiayı
    //   fonksiyonun dönüşüyle değil, kalıcı hâliyle sınamak gerekir.
    await yuksekSuIsaretiYaz(UID, VOW, '1', 'server');
    expect((await rekorlariOku(UID))[VOW]).toBe('1');
    expect(await prisma.userRecord.count({ where: { userId: UID, key: VOW } })).toBe(1);
    // Çentik bir SAYAÇ değil: '2' yazımı kabul edilse defter yalan söylerdi —
    // ama yasa 0→1'dir ve kapı kümede yalnız anahtarı tutar, değeri değil.
    // Bu yüzden çağrı yeri TEK bir '1' yazar (Y8 bunu metinle çiviler).
  });

  it('🔴 Y9 YEMİN BEYAN EDİLEMEZ: `client` yazımı REDDEDİLİR', async () => {
    expect(SUNUCU_MUHURLU).toContain(VOW);
    expect(sunucuMuhurluMu(VOW)).toBe(true);
    // İstemci damgasıyla yazım ATILIR — sessizce yutulmaz.
    await expect(yuksekSuIsaretiYaz(UID, VOW, '1', 'client')).rejects.toThrow(
      /SUNUCU_MUHURLU/,
    );
    // VAKUM: ret gerçekten yazımı engelledi mi — defter hâlâ boş olmalı.
    expect(await rekorlariOku(UID)).not.toHaveProperty(VOW);
    // Ölçülen rekorlar MÜHÜRLÜ DEĞİL: 20.46 taşıma yolu açık kalır.
    expect(sunucuMuhurluMu('lfa.peakCombo')).toBe(false);
    expect(await yuksekSuIsaretiYaz(UID, 'lfa.peakCombo', '7', 'client')).toBe('7');
  });

  it('🔴 Y10 KAPI YAZIM FONKSİYONUNDA, uçta DEĞİL', () => {
    const kok = process.cwd();
    const oku = (d: string) =>
      fs
        .readFileSync(path.join(kok, d), 'utf-8')
        .replace(/\/\*[\s\S]*?\*\//g, '')
        .replace(/^\s*\/\/.*$/gm, '');

    // Mühür kontrolü `yuksekSuIsaretiYaz`ın GÖVDESİNDE — her çağrı yeri korunur.
    const servis = oku('src/features/user/user-record.service.ts');
    const yazimIx = servis.indexOf('export async function yuksekSuIsaretiYaz');
    const muhurIx = servis.indexOf('REKOR_ANAHTARI_SUNUCU_MUHURLU');
    expect(yazimIx).toBeGreaterThan(0);
    expect(muhurIx).toBeGreaterThan(yazimIx);

    // Uç de eler (meşru rekorlar tek bir yemin denemesiyle düşmesin) ve
    // denemeyi SESSİZ bırakmaz — reddedilenler cevapta adıyla döner.
    const uc = oku('src/features/user/user.controller.ts');
    expect(uc).toContain('sunucuMuhurluMu(anahtar)');
    expect(uc).toContain('reddedilen');
  });

  it('🔴 Y8 KABLOLAMA CANLI: tanık tap yolunda, çentik TEMİZ KOŞU kolunda', () => {
    const kok = process.cwd();
    const yorumsuz = (dosya: string) =>
      fs
        .readFileSync(path.join(kok, dosya), 'utf-8')
        .replace(/\/\*[\s\S]*?\*\//g, '')
        .replace(/^\s*\/\/.*$/gm, '');

    const soket = yorumsuz('src/features/lfa/lfa.socket.ts');
    // Tanık HER TAP'te çağrılıyor — yemin zincirin tamamı için verilir.
    expect(soket).toContain('zinciriTanikla(userId, response.rawCombo');
    // Çentik yazımı gerçekten var ve rekor defterine gidiyor.
    expect(soket).toContain("yuksekSuIsaretiYaz(userId, 'vow.bareChain', '1', 'server')");
    // 🔴 TEMİZ KOŞU KOLU: çentik `isFlagged` dalının DIŞINDA — bayraklı koşu
    //    sıralamaya yazamadığı gibi yemine de yazamaz. Sıra ile ölçülür:
    //    çentik, sıralama kuyruğundan SONRA ve o dalın içinde.
    const kuyrukIx = soket.indexOf("leaderboardQueue.add('lfa-score'");
    const centikIx = soket.indexOf("yuksekSuIsaretiYaz(userId, 'vow.bareChain'");
    const bayrakIx = soket.indexOf('lfa.leaderboard.skipped.nonBiological');
    expect(kuyrukIx).toBeGreaterThan(0);
    expect(bayrakIx).toBeGreaterThan(0);
    expect(centikIx).toBeGreaterThan(kuyrukIx);
    expect(centikIx).toBeGreaterThan(bayrakIx);

    // 🔴 KUŞANIM GERÇEĞİ EFEKTLERDEN DEĞİL SORGUDAN doğuyor: sıfır efektli bir
    //    kuşanım (level 0 item) bütün çarpanları 0 bırakır ama kuşanım BOŞ
    //    DEĞİLDİR. Efekt sayılarına bakan bir kapı orada yalan söylerdi.
    const servis = yorumsuz('src/features/lfa/lfa.service.ts');
    expect(servis).toContain('effects.ciplak = equipped.length === 0 && !badge?.selectedPassive');
    expect(servis).toContain('export async function kusanimCiplakMi');
  });
});
