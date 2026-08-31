/**
 * BİLDİRİMİN VARIŞI OLMALI — CIRCIR (2026-08-27)
 *
 * ═══ 🔴 NASIL BULUNDU ══════════════════════════════════════════════════
 * DM bildirimini yazarken `data: { path: 'dm-inbox' }` geçtim — çünkü
 * emsal (`friend_request_received`) öyle yapıyordu. Sonra ölçtüm:
 * **`data.path` HİÇBİR YERE GİTMİYOR.** Derin bağlantı ŞABLONUN kendi
 * `deepLink` alanından geliyor, ve `friend_request_received`de o alan YOK.
 *
 * ⇒ Yani arkadaşlık bildirimleri bugüne dek uygulamayı **hiçbir yere**
 * açıyordu: oyuncu dokunuyor, uygulama açılıyor, hiçbir şey olmuyor. Ve
 * emsali kopyalasaydım DM de aynı olurdu. Kusur SESSİZ: bildirim gidiyor,
 * dokunuluyor, hiçbir hata çıkmıyor.
 *
 * ═══ NE ÇİVİLENİYOR ════════════════════════════════════════════════════
 * Varışsız şablon sayısı ARTAMAZ. Bazı şablonların varışı meşru biçimde
 * yoktur (saf bilgilendirme) — o yüzden bu bir YASAK değil bir CIRCIR.
 */
import fs from 'fs';
import path from 'path';

// 🪞 KAPSAM KAYDI BAYATLADI VE NÖBET KENDİ VAKUM TESTİYLE YAKALADI
// (2026-08-31): şablonlar `notification-template.seed.ts`ten SAF bir veri
// modülüne taşındı (o dosya `PrismaClient` açıyordu ve bir testi jest'i
// kilitlemişti). Bu nöbet eski yolu okuyordu ⇒ **0 şablon** buldu ve
// "≥20 beklenir" vakum iddiası KIRILDI.
//
// ⇒ Yol güncellendi. Ders: bir nöbet bir DOSYA YOLUNA çapalıysa, o dosya
// bölündüğünde nöbet SESSİZCE kör olabilirdi — burada olmadı, çünkü vakum
// koruması vardı ([[feedback_vakum_basari]]: her nöbetin İLK testi vakum).
const SEED = path.resolve(__dirname, '../../src/seed/notification-templates.data.ts');
/** Ölçülen taban — düştükçe burası da düşer, ARTAMAZ. */
const TABAN_VARISSIZ = 6;

function sablonlar(): Array<{ key: string; deepLink: boolean }> {
  const s = fs.readFileSync(SEED, 'utf8');
  const bloklar = [...s.matchAll(/\{\s*key: '([a-z_]+)',([\s\S]*?)\n {2}\},/g)];
  return bloklar.map(m => ({ key: m[1], deepLink: m[2].includes('deepLink') }));
}

describe('bildirimin varışı olmalı — cırcır', () => {
  it('🔴 VAKUM: şablonlar gerçekten okunuyor', () => {
    const t = sablonlar();
    expect(t.length).toBeGreaterThan(20);
    expect(t.some(x => x.deepLink)).toBe(true);
  });

  it('🔴 VARIŞSIZ ŞABLON SAYISI ARTAMAZ', () => {
    const varissiz = sablonlar().filter(t => !t.deepLink).map(t => t.key);
    expect(varissiz.length).toBeLessThanOrEqual(TABAN_VARISSIZ);
  });

  it('🔴 SOSYAL ŞABLONLARIN VARIŞI VAR — dokunulan bildirim bir YERE gider', () => {
    // Bu üçü bu turda kapatıldı; geri gitmemeli.
    const harita = new Map(sablonlar().map(t => [t.key, t.deepLink]));
    expect(harita.get('dm_received')).toBe(true);
    expect(harita.get('friend_request_received')).toBe(true);
    expect(harita.get('friend_request_accepted')).toBe(true);
  });

  it('🔴 VARIŞ İSTEMCİDE KARŞILIĞI OLAN BİR YOL OLMALI', () => {
    // ⚠ Sunucu bir yol gönderip istemci onu tanımıyorsa bildirim yine
    // hiçbir yere açar — sessizce. iOS `PushDeepLinkHost` bilinmeyen yolu
    // güvenli no-op yapıyor, yani hata da vermiyor.
    const iosHost = path.resolve(
      __dirname,
      '../../../../CryptoHighwayIOS/CryptoHighway/Components/MainTab/PushDeepLinkHost.swift',
    );
    if (!fs.existsSync(iosHost)) {
      // iOS deposu yoksa hüküm VERİLMEZ — ölçemediğini "geçti" saymak yasak.
      console.warn('[bildirim-varis-guard] iOS deposu bulunamadı; bu iddia ÖLÇÜLMEDİ.');
      return;
    }
    const swift = fs.readFileSync(iosHost, 'utf8');
    const s = fs.readFileSync(SEED, 'utf8');
    const linkler = [...s.matchAll(/deepLink: '([^']+)'/g)].map(m => m[1]);
    const tanimsiz = [...new Set(linkler)].filter(l => !swift.includes(`case "${l}"`));
    // ⚠ TABAN ÖLÇÜLDÜ, UYDURULMADI: bu turda 7 yolun 1'i (`/friends`)
    // tanınmıyordu ve o da kapatıldı ⇒ taban **0**. Sunucu tanınmayan bir
    // yol gönderirse bildirim yine hiçbir yere açar — sessizce.
    expect(tanimsiz).toEqual([]);
  });
});
