/**
 * BAYRAK SEED KAPSAMI — `src/`de kullanılan her bayrak SEED listesinde olmalı.
 *
 * ═══ 🔴 NEDEN VAR: KUSUR İKİ KEZ, İKİ YÖNDEN DOĞDU (2026-08-27) ═════════
 * · `FIGHTARENA_ENABLED` — seed'de VARDI, **prod'da YOKTU**: tam, test
 *   edilmiş, iOS'u bağlı bir dikey dilim EVRENSEL OLARAK karanlıktı.
 * · `QUESTS_ENABLED`     — **prod'da CANLIYDI**, seed'de yoktu: yeni bir
 *   ortam kurulsa quest sistemi karanlık doğar ve kimse sebebini bulamaz.
 *
 * İkisi de aynı aile: bayrak listesi ELLE tutuluyor ve koddan AYRIŞIYOR.
 * İlk çözüm bir YORUMDU; bu test onun MEKANİZMA hâli
 * ([[feedback_hatirlamak_mekanizma_degil]] — kusur ikinci kez olduysa ilk
 * çözüm yorumdu; kapsamı elle yazma, DESENDEN türet).
 *
 * ⚠ KAPSAM YÖNTEMİ YAZILI — İKİ BİÇİM birden taranır:
 *   (a) tırnaklı dize    `'QUESTS_ENABLED'`
 *   (b) property erişimi `flags.QUESTS_ENABLED?.enabled`
 * Yalnız (a)'yı arayan bir tarama QUESTS'i KAÇIRIR — ve bu varsayımsal
 * değil, bu testin DOĞUŞ SEBEBİ: ilk taramamda tam olarak o oldu
 * ([[feedback_yokluk_iddiasi]]: "YOK" demek KAPSAM + YÖNTEM kanıtı ister).
 */
import fs from 'fs';
import path from 'path';

const KOK = path.resolve(__dirname, '../..');
const SRC = path.join(KOK, 'src');
const SEED_DOSYA = path.join(SRC, 'features/configuration/feature-flag.service.ts');

/**
 * (a) tırnak/backtick  (b) nokta — ikisi de.
 *
 * 🔴 VE `process.env.` DIŞLANIR — ve bu bir MUAFİYET LİSTESİ DEĞİL, DESENDEN
 * TÜRETİLMİŞ bir ayrım. İlk yazımda yoktu ve nöbet iki env değişkenini
 * (`BINANCE_WS_ENABLED` · `GRID_STREAM_ENABLED`) bayrak sanıp YANLIŞ SUÇLADI.
 *
 * ⚠ Nöbet yanlış suçlarsa GEVŞETİLMEZ, DAHA DOĞRU yapılır: ayrım ERİŞİM
 * YOLUDUR — bayrak `flags.X` / `'X'` ile okunur, env `process.env.X` ile.
 * Elle bir "bunları sayma" listesi yazsaydım üçüncü env değişkeni doğduğu
 * gün nöbet yine yalan söylerdi.
 */
const DESEN = /(?<!process\.env)['"`.]([A-Z][A-Z0-9_]*_ENABLED)\b/g;

function tsDosyalari(dizin: string, birikim: string[] = []): string[] {
  for (const ad of fs.readdirSync(dizin)) {
    const tam = path.join(dizin, ad);
    const st = fs.statSync(tam);
    if (st.isDirectory()) tsDosyalari(tam, birikim);
    else if (ad.endsWith('.ts')) birikim.push(tam);
  }
  return birikim;
}

function seedAnahtarlari(): Set<string> {
  const metin = fs.readFileSync(SEED_DOSYA, 'utf8');
  const blok = /PHASE_FLAG_SEED[^=]*=\s*\[([\s\S]*?)\n\];/.exec(metin);
  // ⚠ Blok bulunamazsa test HÜKÜM VERMEZ, PATLAR: ölçemeyen bir kapı
  // "geçti" diyemez ([[feedback_vakum_basari]]).
  if (!blok) throw new Error('PHASE_FLAG_SEED bloğu bulunamadı — nöbet ölçemiyor');
  return new Set([...blok[1].matchAll(/key:\s*'([A-Z0-9_]+)'/g)].map(m => m[1]));
}

function kullanilanBayraklar(): Map<string, string> {
  const bulunan = new Map<string, string>();
  for (const dosya of tsDosyalari(SRC)) {
    if (dosya === SEED_DOSYA) continue;
    const satirlar = fs.readFileSync(dosya, 'utf8').split('\n');
    satirlar.forEach((satir, i) => {
      const t = satir.trimStart();
      // Yorumda geçen ad bir KULLANIM değildir (`ios_sozlesme_guard` M2 dersi).
      if (t.startsWith('//') || t.startsWith('*') || t.startsWith('/*')) return;
      for (const m of satir.matchAll(DESEN)) {
        if (!bulunan.has(m[1])) {
          bulunan.set(m[1], `${path.relative(KOK, dosya)}:${i + 1}`);
        }
      }
    });
  }
  return bulunan;
}

describe('bayrak seed kapsamı', () => {
  it('🔴 VAKUM: tarama gerçekten bayrak buluyor (boş küme hüküm veremez)', () => {
    const k = kullanilanBayraklar();
    expect(k.size).toBeGreaterThan(5);
    expect(seedAnahtarlari().size).toBeGreaterThan(5);
  });

  it('🔴 İKİ BİÇİM DE TARANIR — property erişimi kaçırılamaz', () => {
    // QUESTS yalnız `flags.QUESTS_ENABLED?.enabled` biçiminde geçiyor.
    // Tırnaklı-dize taraması onu KAÇIRIR; bu iddia yöntemi çivileyen şeydir.
    const k = kullanilanBayraklar();
    expect(k.has('QUESTS_ENABLED')).toBe(true);
  });

  it('🔴 ENV DEĞİŞKENİ BAYRAK SANILMAZ — ayrım ERİŞİM YOLUNDAN türer', () => {
    // `process.env.GRID_STREAM_ENABLED` bir FeatureFlag DEĞİL. Nöbet ilk
    // yazımda onu suçladı; ayrım desenden türetildi ve burada çivilendi.
    const k = kullanilanBayraklar();
    expect(k.has('GRID_STREAM_ENABLED')).toBe(false);
    expect(k.has('BINANCE_WS_ENABLED')).toBe(false);
  });

  it('🔴 src`de KULLANILAN HER BAYRAK SEED LİSTESİNDE — yoksa yeni ortamda KARANLIK doğar', () => {
    const seedler = seedAnahtarlari();
    const kullanilan = kullanilanBayraklar();
    const eksik = [...kullanilan.entries()].filter(([k]) => !seedler.has(k));
    expect(
      eksik.map(([k, yer]) => `${k} ← ${yer}`),
    ).toEqual([]);
  });
});
