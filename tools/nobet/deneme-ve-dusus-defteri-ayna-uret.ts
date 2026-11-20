/**
 * THE PROVING — iOS AYNASI ÜRETİCİSİ.
 *
 * Ayna elle yazılırsa iki gerçek doğar ve biri sessizce bayatlar. Bu betik
 * aynayı SUNUCU BİLDİRİMİNDEN üretir; iOS'a özel alanlar (yüzey planı, çizim
 * disiplini) burada AÇIKÇA yazılır, bildirimden türetilmez.
 *
 * Koşum:  npx tsx tools/nobet/deneme-ve-dusus-defteri-ayna-uret.ts
 * Çıktı:  <iOS>/ContentPacks/deneme-ve-dusus-defteri/deneme-ve-dusus-defteri-icerik.json
 *         <iOS>/ContentPacks/deneme-ve-dusus-defteri/Proving.en.strings.pending
 *         <iOS>/ContentPacks/deneme-ve-dusus-defteri/Proving.tr.strings.pending
 */
import * as fs from 'fs';
import * as path from 'path';
import { iosKokunuBul } from '../../src/core/ios-koku';

import {
  KANALLAR,
  KULLANILAN_KANALLAR,
  KANAL_KANITI,
  KAZANIM_TOKENLARI,
  SATIN_ALIM_TOKENLARI,
  KAYIT_TOKENLARI,
  SATIR_TURLERI,
  KAPANIS_SEBEPLERI,
  ORAN_MERDIVENI,
  GARANTI_MERDIVENI,
  SAYIM_MERDIVENI,
  KUCUK_N_KANITI,
  GECMIS_KURALI,
  METINLER,
  HAREKET_ANLARI,
  RDL_MOTION_SOZLUGU,
  KUTLAMA_KURALI,
  LFA_ETKISI,
  UX,
  SATIS_KURALI,
  KOPYALANMAYANLAR,
  PARK_KALEMLERI,
  DURUM,
} from '../../src/content/deneme-ve-dusus-defteri/deneme-ve-dusus-defteri.icerik';

// #411: ortak sıra; bu araç iOS'a YAZAR → kök yoksa açık hata (yokta klasör doğurmaz).
const IOS = iosKokunuBul();
const DIZIN = path.join(IOS, 'ContentPacks/deneme-ve-dusus-defteri');
fs.mkdirSync(DIZIN, { recursive: true });

const ayna = {
  sistem: 'deneme-ve-dusus-defteri',
  ad_EN: 'THE PROVING',
  ad_TR_baslik: 'SINANMA DEFTERİ',
  ad_TR_govde: 'sınanma defteri',
  tur: 'yeni-sistem',
  surum: '1',
  tarih: '2026-09-11',
  hat: "21.6 — LFA'nın ETRAFINA kurulur, İÇİNE değil",
  sunucu_bildirimi:
    'src/content/deneme-ve-dusus-defteri/deneme-ve-dusus-defteri.icerik.ts · nöbet ' +
    'tests/icerik/deneme-ve-dusus-defteri-nobet.test.ts · mutasyon karnesi ' +
    'tools/nobet/deneme-ve-dusus-defteri-mutasyon-karnesi.txt',
  ayna_kurali:
    'Bu dosya sunucu bildiriminin iOS AYNASIDIR ve ELLE YAZILMAZ: ' +
    'npx tsx tools/nobet/deneme-ve-dusus-defteri-ayna-uret.ts ile üretilir. ' +
    'Ad · satır grameri · n merdiveni · eşikler · metinler SUNUCUDAN gelir; iOS ' +
    'yalnız ÇİZİM DİSİPLİNİ ekler (yeniden çizim ritmi, token çevirisi, VoiceOver, ' +
    'boş durum). İkisi ayrışırsa sunucu kazanır ve YASA-12 kırmızı yanar.',
  durum: DURUM,
  ilke:
    'Oran ödenmeden ÖNCE gösterildi; bu sayfa yalnız ikisinin tuttuğunu denetler. ' +
    'Her ıska ve her likidasyon bir SATIR yazar; satırı yazan şey RİSK ALMAKTIR.',

  kanallar: KANALLAR,
  kullanilan_kanallar: KULLANILAN_KANALLAR,
  kanal_kaniti: KANAL_KANITI,
  geriye_donuk_yazim: GECMIS_KURALI.geriyeDonukYazim,
  gecmis_kurali: GECMIS_KURALI,

  token_aynasi: {
    aciklama:
      'Sunucu token adları → iOS Color.swift token adları. Bu hatta SATIN ALINAN ' +
      'hiçbir parça YOKTUR; nötr küme yalnız KAYIT parçaları için referanstır.',
    kazanim: KAZANIM_TOKENLARI,
    satin_alim: SATIN_ALIM_TOKENLARI,
    kayit: KAYIT_TOKENLARI,
  },

  satir_turleri: SATIR_TURLERI,
  kapanis_sebepleri: KAPANIS_SEBEPLERI,
  oran_merdiveni: ORAN_MERDIVENI,
  garanti_merdiveni: GARANTI_MERDIVENI,
  sayim_merdiveni: SAYIM_MERDIVENI,
  kucuk_n_kaniti: KUCUK_N_KANITI,

  metinler: METINLER.map((m) => ({
    kimlik: m.kimlik,
    anahtar: m.anahtar,
    EN: m.enMetin,
    TR: m.trMetin,
    kanal: m.kanal,
    token: m.token,
    edinim: m.edinim,
    satis: m.satis,
    kilit: m.kilit,
    kazanim_tarifi_EN: m.kazanimTarifiEN ?? null,
  })),

  hareket: {
    perf_tabani:
      'karne/perf-taban-2026-08-22/OLCUM.md — build 360 · min 107 fps · hitch ORT ' +
      '14,5 ms/s: taban ALINDI ve KIRMIZI (kapı 110/5). Bu hattın SÜREKLİ maliyeti 0 ms.',
    rdl_motion_sozlugu: RDL_MOTION_SOZLUGU,
    anlar: HAREKET_ANLARI,
    kutlama: KUTLAMA_KURALI,
    lfa_etkisi: LFA_ETKISI,
  },

  ux: {
    ...UX,
    cizim_disiplini:
      'Sayfa STATİK açılır. Liste sayfalanır (ilk 50 satır), kaydırmada sayfa eklenir; ' +
      'canlı sayaç YOKTUR — alt toplam sayfa açılışında ve dosya kapanışında yeniden ' +
      'okunur, tap başına değil. LFAStore gözlemi × 30 APS yeniden çizim 5-sekme ' +
      'çöküşünün kök sınıfıdır ve bu sayfa o gözleme HİÇ abone olmaz.',
    yuzey_plani:
      'Uç gelene kadar ekran BAĞLANMAZ (ölü varış yasağı). Uç gelince: ProvingView ' +
      '(Profile altı) + satır → FileSheet. Reforge/Terminal altbilgi girişleri ' +
      'PARK-YUZEY-CAKISMA.',
  },

  kopyalanmayanlar: KOPYALANMAYANLAR,
  park: PARK_KALEMLERI,
  satis: SATIS_KURALI,
};

fs.writeFileSync(
  path.join(DIZIN, 'deneme-ve-dusus-defteri-icerik.json'),
  JSON.stringify(ayna, null, 2) + '\n',
  'utf8',
);

// ── dizeler ────────────────────────────────────────────────────────────────
const baslik = (dil: string) =>
  `/* THE PROVING — ${dil} · üretilmiş dosya, ELLE DÜZENLEME (kaynak: sunucu bildirimi)\n` +
  `   [K] satırları doktrin damgasıdır: TR'de AYNEN EN kalır. */\n\n`;

const enSatirlar = METINLER.map(
  (m) => `${m.trMetin === null ? '/* [K] */ ' : ''}"${m.anahtar}" = "${m.enMetin}";`,
);
const trSatirlar = METINLER.map(
  (m) => `${m.trMetin === null ? '/* [K] */ ' : ''}"${m.anahtar}" = "${m.trMetin ?? m.enMetin}";`,
);

// sayım kademeleri de oyuncuya görünür — ayrı anahtar uzayı
for (const s of SAYIM_MERDIVENI) {
  enSatirlar.push(`"proving.foot.${s.kimlik.replace('sayim.', '')}" = "${s.enMetin}";`);
  trSatirlar.push(`"proving.foot.${s.kimlik.replace('sayim.', '')}" = "${s.trMetin}";`);
}
for (const t of SATIR_TURLERI) {
  enSatirlar.push(`"proving.kind.${t.kimlik.replace('satir.', '')}" = "${t.adEN}";`);
  trSatirlar.push(`"proving.kind.${t.kimlik.replace('satir.', '')}" = "${t.adTR}";`);
}

fs.writeFileSync(
  path.join(DIZIN, 'Proving.en.strings.pending'),
  baslik('EN (kanonik)') + enSatirlar.join('\n') + '\n',
  'utf8',
);
fs.writeFileSync(
  path.join(DIZIN, 'Proving.tr.strings.pending'),
  baslik('TR') + trSatirlar.join('\n') + '\n',
  'utf8',
);

console.log(`ayna yazildi: ${DIZIN}`);
console.log(`  metin: ${METINLER.length} · dize: ${enSatirlar.length} (EN) / ${trSatirlar.length} (TR)`);
