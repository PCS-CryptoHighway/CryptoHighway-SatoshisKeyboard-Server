import fs from 'fs';
import path from 'path';
import prisma from '../../src/core/config/db';
import { resetDatabase } from '../utils/resetDatabase';
import {
  getAdPlacementStatuses,
  processAdReward,
} from '../../src/features/caravan/ad-reward/caravan.ad-reward.service';

/**
 * REKLAM RAYI — `ADS_ENABLED` KAPISI (2026-08-28).
 *
 * ═══ NASIL BULUNDU ═══════════════════════════════════════════════════════
 * Bayrak-okuma taraması: 16 bayrağın her biri için "kaç dosya okuyor" sayıldı.
 * `ADS_ENABLED`in TEK "okuyucusu" bayrakların TANIMLANDIĞI dosyaydı — yani
 * **hiçbir yüzey ona kapılanmıyordu.**
 *
 * Prod ölçümü: `ADS_ENABLED enabled=false rollout=100`. Bayrak AÇIKÇA kapalı
 * ve buna rağmen hem `GET /caravan/ad-reward/status` hem public SSV callback
 * çalışıyordu ⇒ **anahtar hiçbir şeyi kapatmıyordu.**
 *
 * Deponun kuralı: *açılmamış sistem yüzey olamaz.* Ve bir bayrağın var olup
 * okunmaması, olmamasından BETERDİR — çünkü kapalı SANILIR.
 *
 * ═══ İKİNCİ BULGU — KAÇIŞ KAPISININ PROD KORUMASI YOKTU ══════════════════
 * `shouldSkipSsvVerification()` YALNIZ `ALLOW_INSECURE_ADMOB_SSV`e bakıyordu;
 * `NODE_ENV` kontrolü YOKTU. Bu uç **public** ve Gold veriyor ⇒ o değişken
 * prod'a bir kez sızarsa uç **imzasız Gold basan** bir yüzeye dönerdi.
 * ⚠ Ölçüldü: prod'da değişken SET DEĞİL ve `NODE_ENV=production` ⇒ kaçış
 * bugün kapalıydı. Yani canlı kusur değil, **tek satırlık bir kazaya açık
 * kapı**; artık ortamla çivili.
 *
 * ═══ MUTASYON KANITI ═════════════════════════════════════════════════════
 *   MA durum ucu kapısı sökülür   ⇒ "kapalıyken boş liste" kırılır
 *   MB callback kapısı sökülür    ⇒ "kapalıyken ödül yok" kırılır
 *   MC NODE_ENV koruması sökülür  ⇒ "üretimde atlanamaz" kırılır
 */

const KOK = path.resolve(__dirname, '..', '..');
const U = 'adsflag-user';

async function kullanici(id: string) {
  await prisma.user.create({
    data: {
      id,
      username: id.replace(/[^a-zA-Z0-9]/g, '').slice(0, 20),
      email: `${id}@cryptohighway.test`,
      provider: 'password',
      platform: 'IOS',
      identities: {},
      status: 'ACTIVE',
    },
  });
}

async function bayrak(enabled: boolean) {
  await prisma.featureFlag.upsert({
    where: { key: 'ADS_ENABLED' },
    update: { enabled, rolloutPercent: 100 },
    create: { key: 'ADS_ENABLED', description: 'test', enabled, rolloutPercent: 100 },
  });
}

/** Grant yolunun bıraktığı iz — sayısı ödül verilip verilmediğini söyler. */
const odulSayisi = (userId: string) =>
  prisma.economyMutation.count({ where: { userId, source: 'AD_SSV' } });

beforeEach(async () => {
  await resetDatabase();
  await kullanici(U);
  // GOLD item'ı ZEMİNİN parçası: grant yolu Gold'u `UserItem` olarak yazıyor,
  // item satırı yoksa VAKUM testi ödülü hiç göremez ve "kapalıyken ödül yok"
  // iddiası boş kümeden çıkardı.
  await prisma.item.upsert({
    where: { itemCode: 'GOLD' },
    update: {},
    create: {
      id: 'adsflag-gold',
      itemCode: 'GOLD',
      name: 'Gold',
      imageUrl: '',
      description: 'g',
      status: 'ACTIVE',
      consumable: true,
    },
  });
});

describe('reklam rayı — ADS_ENABLED kapısı', () => {
  it('🔴 VAKUM: bayrak AÇIKKEN ray GERÇEKTEN çiziliyor ve ödül VERİLİYOR', async () => {
    // Bu yeşil değilse aşağıdaki "kapalıyken yok" iddiaları boş kümeden
    // çıkmış olur: zaten hiç çalışmıyor olabilirdi.
    await bayrak(true);

    const durum = await getAdPlacementStatuses(U);
    expect(durum.length).toBeGreaterThan(0);

    await processAdReward({
      transaction_id: 'tx-vakum-1',
      custom_data: `${U}:daily_wheel`,
    } as never);
    expect(await odulSayisi(U)).toBe(1);
  }, 60000);

  it('🔴 MA — bayrak KAPALIYKEN durum ucu BOŞ liste döner (ölü buton doğmaz)', async () => {
    await bayrak(false);
    const durum = await getAdPlacementStatuses(U);
    // Fırlatmaz: istemci "gösterilecek reklam yok" görür, ray hiç çizilmez.
    expect(durum).toEqual([]);
  }, 60000);

  it('🔴 MB — bayrak KAPALIYKEN SSV callback ÖDÜL VERMEZ (ama patlamaz)', async () => {
    await bayrak(false);

    // Fırlatmamalı: bu uç Google'ın çağırdığı bir callback; hata dönmek
    // AdMob'u sonsuz yeniden denemeye sokar.
    await expect(
      processAdReward({
        transaction_id: 'tx-kapali-1',
        custom_data: `${U}:daily_wheel`,
      } as never),
    ).resolves.toBeUndefined();

    // ASIL İDDİA: tek Gold düşmedi.
    expect(await odulSayisi(U)).toBe(0);
  }, 60000);

  it('🔴 MC — İMZA ATLAMA ÜRETİMDE YAPISAL OLARAK İMKÂNSIZ', () => {
    // Kaynak çivisi: env değişkeni prod'a sızsa bile `NODE_ENV` kapısı
    // önce gelir. Bu uç PUBLIC ve Gold veriyor — kaçış kapısının ortamla
    // çivilenmesi bir kolaylık değil, bir zorunluluktur.
    const src = fs.readFileSync(
      path.join(KOK, 'src/features/caravan/ad-reward/caravan.ad-reward.controller.ts'),
      'utf-8',
    );
    const gvd = src.slice(src.indexOf('function shouldSkipSsvVerification'));
    const prodKapisi = gvd.indexOf("process.env.NODE_ENV === 'production'");
    const envOkuma = gvd.indexOf('ALLOW_INSECURE_ADMOB_SSV');
    expect(prodKapisi).toBeGreaterThan(0);
    // Sıra önemli: prod kontrolü env okumasından ÖNCE dönmeli.
    expect(prodKapisi).toBeLessThan(envOkuma);
  });
});
