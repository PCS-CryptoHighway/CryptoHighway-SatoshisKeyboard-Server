/**
 * ÖDÜL KAPISI ↔ OYUN ÖLÇÜTÜ NÖBETİ (DERSLER KARAR 53(c) + KARAR 54(d), 2026-10-02)
 * ══════════════════════════════════════════════════════════════════════════
 *
 * Ölçüt: değer yalnız kayıttan ve zamandan (ya da kapının kendisinden)
 * doğuyorsa ÖDÜL KAPISIDIR → Apple/Google bağlamasına bakar. Oyuncu bir şey
 * koyuyorsa — eylem, risk, kazanılmış varlığın kullanımından vazgeçmek —
 * OYUNDUR → kapısız kalır.
 *
 *   Ö1 ödül kapıları bağlama yüklemini (`sk-ilerleme/hesap.ts`) çağırır:
 *      pasif hasat · günlük meydan okuma · seri bonusu · görev · günlük dönüş ·
 *      sezon · defter
 *   Ö2 oyun yolları HİÇBİR hesap kapısı çağırmaz: LFA Ultimate (combo yakılır) ·
 *      işlem kâr/zararı (risk: kaldıraç, Classic SK_1, terminal, elle kapanış) ·
 *      Sefer (kazanılmış eşya konur, dönene dek kullanılamaz)
 *
 * Statik nöbet bilerek: "kapı yok" bir DAVRANIŞIN yokluğudur; her oyun yolunu
 * e-posta hesabıyla uçtan uca koşturmak yerine kapı sembolünün o dosyalarda
 * hiç geçmediği ölçülür. Ö2'ye yeni bir sembol eklenirse (ör. `bagliMi`) bu
 * nöbet kırmızıdır: o yolun kapılanması ayrı bir KARAR ister.
 */
import fs from 'fs';
import path from 'path';

const KOK = path.resolve(__dirname, '../..');
const oku = (rel: string) => {
  const tam = path.join(KOK, rel);
  if (!fs.existsSync(tam)) throw new Error(`ölçülemedi: ${rel} yok — nöbet temiz DEĞİL`);
  // Yorumlar sayılmaz: gerekçe metni sembolü anabilir, kod çağırmaz.
  return fs.readFileSync(tam, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
};

const KAPI_SEMBOLU = /\b(bagliMi|bagliSatir|classicOdulKapisi|classicOdulUygunMu|classicOdulUygun|pasifHasatUygunMu|hesapGerekli|assertLinkedAccount|isRewardEligible|isRewardEligibleUser)\b/;
const BAGLAMA_YUKLEMI = /\b(classicOdulKapisi|classicOdulUygunMu|classicOdulUygun|pasifHasatUygunMu)\b/;

const ODUL_KAPILARI = [
  'src/features/v3-tycoon/tycoon.service.ts',
  'src/features/daily-challenge/daily-challenge.service.ts',
  'src/features/mission/mission.progress.service.ts',
  'src/features/quest/quest.service.ts',
  'src/features/daily-return/daily-return.service.ts',
  'src/features/season/season.service.ts',
  'src/features/defter/defter.service.ts',
];

const OYUN_YOLLARI = [
  // LFA Ultimate — combo yakılır
  'src/features/lfa/lfa.redis.ts',
  'src/features/lfa/lfa.service.ts',
  'src/features/lfa/lfa.socket.ts',
  // işlem kâr/zararı — risk
  'src/features/leverage/deployment/deployment.service.ts',
  'src/features/leverage/activeMission/activeMission.service.ts',
  'src/features/sk-terminal/terminal.klasik.ts',
  'src/features/sk-terminal/terminal.service.ts',
  // Sefer — kazanılmış eşya konur
  'src/features/sefer/sefer.service.ts',
  'src/features/sefer/sefer.hesap.ts',
];

describe('Ö1 · ödül kapıları bağlama yüklemine bakar', () => {
  it.each(ODUL_KAPILARI)('%s', (rel) => {
    expect(oku(rel)).toMatch(BAGLAMA_YUKLEMI);
  });
});

describe('Ö2 · oyun yolları kapısız (eylem · risk · konan varlık)', () => {
  it.each(OYUN_YOLLARI)('%s', (rel) => {
    const isabet = oku(rel).match(KAPI_SEMBOLU);
    expect(isabet?.[0] ?? null).toBeNull();
  });
});
