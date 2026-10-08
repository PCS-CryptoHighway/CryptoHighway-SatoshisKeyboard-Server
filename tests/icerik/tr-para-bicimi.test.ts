import fs from 'fs';
import path from 'path';
import { zilMetni } from '../../src/features/sk-train/zil.metni';
import { NOTIFICATION_TEMPLATES } from '../../src/seed/notification-templates.data';

/**
 * EL YAZISI PARA BİÇİMİ — her dil kendi kuralıyla (KARAR 52 · 2026-10-02).
 *
 * ═══ NİYE VAR ════════════════════════════════════════════════════════════
 * Kodun kurduğu tutar `sanalDolarMetni(p1x, dil)`den geçer (vektörler
 * `sanal-dolar-bicimi.test.ts`). Elle yazılmış metin (ⓘ, i18n, kaynak izi
 * balonu, TS içerik alanları) o fonksiyondan geçmez; bağımsız TR denetimi
 * TR gövdelerde en-US kalıntı buldu (`overlay` `$10,000`, `terminal`
 * `$2,5M`) ve bu dilim beş tane daha ölçtü. TR'de virgül ondalıktır:
 * `$10,000` TR okura "on dolar" der (not §1c). Tasarım değişince eski
 * biçimin sızıntıları kalır; hepsi taranır (not §2 D9).
 *
 * ═══ YASA ════════════════════════════════════════════════════════════════
 * T1 · TR metinde en-US grubu (`$10,000`), en-US ondalığı (`$0.10`), EN kısa
 *      harfi (`$2,5M` · `$150K` — TR `$2,5 Mn` · `$150 B`), sonda `$`
 *      (`1.000 $` — `$` önde, KARAR 52 c), sayı önünde sonda rol terimi
 *      (`1.000 VIRTUAL $` — `VIRTUAL $1.000`; çıplak `(VIRTUAL $)` serbest) ve
 *      çift birim (`$10.000 sanal dolar` — TR "sanal $10.000", KARAR 52 g) YOK.
 * T1c · (10-08) TR metinde para biriminin İngilizce adı (`VIRTUAL $`,
 *      `virtual dollars`) YOK: TR adı rozetle aynı, SANAL $ / sanal $ (KARAR 57
 *      bir rol her TR yüzeyde tek kelime). iOS kare turu Train ekranında
 *      künyede VIRTUAL $, rozette SANAL $ gördü; Train ailesi (ders, ⓘ, i18n,
 *      kaynak izi balonu, zil) 55 değerde İngilizce kalmıştı. Kurulan TR metin
 *      (Train zili, `tr-TR` bildirim şablonları) da taranır. EN'e dokunulmaz.
 * T1d · (10-08, KARAR 58 a) TR metin canlı rozeti ekranda göründüğü sözle
 *      anar: CANLI · ÇEVRİMDIŞI · BAĞLANIYOR (iOS `sk.rozet.*` TR + Server
 *      `i18n/tr/rozet.json`). EN adı (`LIVE`, `OFFLINE`, `CONNECTING`) TR
 *      metinde yok; 17 ⓘ/balon değeri EN adla kalmıştı. İstisna: ilk açılış
 *      uyarısı (`disclaimer.config.ts` TR) hukuki metin ailesinde, Reader'da;
 *      `tr:` literali olmadığı için bu kökte zaten taranmaz.
 * T2 · EN metinde TR grubu (`$1.000`), TR ondalığı (`$0,10`), TR kısa harfi,
 *      sonda `$` ve sonda `VIRTUAL $` (`10,000 VIRTUAL $`) YOK.
 * T1b/T2b · (ikinci dilim, KARAR 52 i) birimli sayı — gold/KEYS/H2O/coin —
 *      karşı dilin grubu ya da ondalığıyla yazılmaz (yalnız belirsiz olmayan
 *      şekiller; `1.250 KEYS` TR binlik ile EN `1.25` ayrımı 3 haneden).
 * T3 · Kaynaklar: ⓘ JSON (`info-tr` · `info`), i18n JSON (`i18n/tr` ·
 *      `i18n/en`), kaynak izi balonu (`balon.*.tr|en`), TS içerik alanları
 *      (`tr:` · `…TR:` · `…Tr:` / `en:` · `…EN:` · `…En:` literalleri),
 *      Train JSON'u (`train`: dersler + index; iki dil tek dosyada; yolunda `tr`
 *      ya da `…Tr`/`…TR` anahtarı olan değer TR, `en`/`…En`/`…EN` EN). Ders
 *      TR'sindeki `$1,000` elle bulundu (56bd9b7e); bu kök o açığı kapatır.
 * T4 · VAKUM — her kaynakta en az `EN_AZ` değer görülmeden yeşil denmez
 *      (10-02 ölçümü: TR JSON 2685 · EN JSON 3393 · balon 2×~170 · TS 383/410;
 *      10-03: Train ders TR 487 · EN 476).
 * T5 · ÖZ-SINAV — her desen kendi örneğini yakalar, doğru biçimi geçer.
 *
 * Kapsam: sanal $ ve aynı işaretle yazılan $ tutarları. Gold/KEYS/adet ve
 * piyasa fiyatı ikinci dilim (KARAR 52 i). Kod adı ve iç alan bu nöbetin
 * konusu değil (kaynak izinde yalnız `balon` oyuncuya gider).
 */

const KOK = path.resolve(__dirname, '../..');
const SRC = path.join(KOK, 'src');

type Desen = Readonly<Record<string, RegExp>>;

/** Birimli sayının birimi (oyun içi para ve coin; sözcük sınırıyla). */
const BIRIM = '(?:gold|Gold|GOLD|KEYS|H2O|SOL|ETH|BTC|JUP|token)\\b';

export const TR_YASAK: Desen = {
  enGrup: /\$\d{1,3}(?:,\d{3})+/,
  enOndalik: /\$\d+\.\d{1,2}(?!\d)/,
  enKisa: /\$\d+(?:[.,]\d+)?[KMB]\b/,
  sondaDolar: /\d \$(?![\w{])/,
  // KARAR 52 (c) · sayı önde, rol terimi sonda (`1.000 sanal $`): `$` tutarın
  // önüne gelir (`sanal $1.000`). Çıplak `(sanal $)` rol terimi serbest.
  // Train-2 (10-03) kaynak izi balonunda 9 satırı elle buldu; `sondaDolar`
  // `\d \$` istediği için görmemişti (kök zaten kapsamdaydı, desen eksikti).
  sondaSanal: /\d\s+(?:VIRTUAL|SANAL|[Ss]anal) \$(?![\d{])/,
  // T1c · TR'de para biriminin adı TR (rozet SANAL $); İngilizce ad yok.
  enRolAdi: /\bvirtual\b/i,
  // T1d · TR'de canlı rozetin EN adı yok (KARAR 58 a: CANLI · ÇEVRİMDIŞI · BAĞLANIYOR).
  enRozetAdi: /\b(?:LIVE|OFFLINE|CONNECTING)\b/,
  ciftBirim: /\$\d[\d.,]*\s+sanal\s+(?:dolar|\$)|sanal \$ olarak \$/i,
  // KARAR 52 (i) · ikinci dilim: birimli sayı (gold/KEYS/H2O/coin). Yalnız
  // belirsiz olmayan şekiller: grup 1–9 ile başlar (`0,002 SOL` TR ondalık),
  // ondalık 1–2 hane (`1.250 KEYS` TR binlik). Komut örneği (`swap 0.5 SOL`)
  // ve sürüm adı (`CryptoHighway 1.3`) sayı değil, ayrık.
  enGrupBirim: new RegExp(`(?<![\\d.,])[1-9]\\d{0,2}(?:,\\d{3})+(?:\\.\\d+)?\\s?${BIRIM}`),
  enOndalikBirim: new RegExp(`(?<![\\d.,]|swap |CryptoHighway )\\d+\\.\\d{1,2}(?!\\d)\\s?${BIRIM}`),
  // KARAR 52 (i) · yüzde TR'de önde (`%85`, CLDR tr). Sonda `85%` EN biçimidir
  // (10-08: ⓘ `overlay.crate` "SELL BACK 85%" — TR düğme `%85 GERİ SAT`).
  // Ajan komut örneği (`trail 1%`) sayı değil etiket, ayrık (KARAR 52 i).
  sondaYuzde: /(?<![%\w]|trail )\d+(?:[.,]\d+)?\s?%(?![\w{])/,
};

export const EN_YASAK: Desen = {
  trGrup: /\$\d{1,3}(?:\.\d{3})+(?!\d)/,
  trOndalik: /\$\d+,\d{1,2}(?!\d)/,
  trKisa: /\$\d+(?:[.,]\d+)?[\s ](?:B|Mn|Mr|Tn)\b/,
  sondaDolar: /\d \$(?![\w{])/,
  sondaSanal: /\d\s+VIRTUAL \$(?![\d{])/,
  trGrupBirim: new RegExp(`(?<![\\d.,])[1-9]\\d{0,2}(?:\\.\\d{3})+(?:,\\d+)?\\s?${BIRIM}`),
  trOndalikBirim: new RegExp(`(?<![\\d.,])\\d+,\\d{1,2}(?!\\d)\\s?${BIRIM}`),
};

function dosyalar(d: string): string[] {
  return fs.readdirSync(d, { withFileTypes: true }).flatMap(e =>
    e.isDirectory() ? dosyalar(path.join(d, e.name)) : [path.join(d, e.name)],
  );
}

function* jsonDegerleri(o: unknown, yol = ''): Generator<[string, string]> {
  if (typeof o === 'string') yield [yol, o];
  else if (o && typeof o === 'object') for (const [k, v] of Object.entries(o)) yield* jsonDegerleri(v, `${yol}.${k}`);
}

function jsonKokleri(kokler: string[]): Array<[string, string]> {
  const out: Array<[string, string]> = [];
  for (const kok of kokler) {
    for (const f of dosyalar(path.join(SRC, kok)).filter(f => f.endsWith('.json'))) {
      for (const [y, v] of jsonDegerleri(JSON.parse(fs.readFileSync(f, 'utf-8')))) {
        out.push([`${path.relative(KOK, f)}${y}`, v]);
      }
    }
  }
  return out;
}

/** Tek dosyada iki dil: değerin dili yolundaki ilk dil anahtarından okunur. */
function dilliJson(kok: string, dil: 'tr' | 'en'): Array<[string, string]> {
  const dilAnahtari = (k: string): 'tr' | 'en' | null =>
    k === 'tr' || /[a-z](?:Tr|TR)$/.test(k) ? 'tr' : k === 'en' || /[a-z](?:En|EN)$/.test(k) ? 'en' : null;
  return jsonKokleri([kok]).filter(([y]) => {
    const ilk = y.split('.').map(dilAnahtari).find(d => d !== null);
    return ilk === dil;
  });
}

function balonlar(dil: 'tr' | 'en'): Array<[string, string]> {
  const kayit = JSON.parse(fs.readFileSync(path.join(SRC, 'content/sk/kaynak-izi/kayit.json'), 'utf-8'));
  return [...jsonDegerleri(kayit)].filter(([y]) => y.includes('.balon.') && y.endsWith(`.${dil}`));
}

function tsLiteralleri(dil: 'tr' | 'en'): Array<[string, string]> {
  const ad = dil === 'tr' ? '(?:tr|[a-zA-Z]+TR|[a-zA-Z]+Tr)' : '(?:en|[a-zA-Z]+EN|[a-zA-Z]+En)';
  const re = new RegExp(`\\b${ad}\\s*:\\s*('(?:[^'\\\\\\n]|\\\\.)*'|"(?:[^"\\\\\\n]|\\\\.)*"|\`(?:[^\`\\\\]|\\\\.)*\`)`, 'g');
  const out: Array<[string, string]> = [];
  for (const f of dosyalar(SRC).filter(f => f.endsWith('.ts'))) {
    const s = fs.readFileSync(f, 'utf-8');
    for (const m of s.matchAll(re)) out.push([path.relative(KOK, f), m[1]]);
  }
  return out;
}

function ihlaller(degerler: Array<[string, string]>, desen: Desen): string[] {
  const out: string[] = [];
  for (const [yer, v] of degerler) {
    for (const [ad, re] of Object.entries(desen)) {
      const m = v.match(re);
      if (m) out.push(`${ad} · ${yer}: «${m[0]}»`);
    }
  }
  return out;
}

const EN_AZ = { jsonTR: 2500, jsonEN: 3000, balon: 150, ts: 300, train: 450 };

describe('T1–T4 · TR metin TR kuralıyla', () => {
  it('ⓘ + i18n JSON', () => {
    const d = jsonKokleri(['content/sk/info-tr', 'content/sk/i18n/tr']);
    expect(d.length).toBeGreaterThanOrEqual(EN_AZ.jsonTR);
    expect(ihlaller(d, TR_YASAK)).toEqual([]);
  });
  it('Train ders JSON', () => {
    const d = dilliJson('content/sk/train', 'tr');
    expect(d.length).toBeGreaterThanOrEqual(EN_AZ.train);
    expect(ihlaller(d, TR_YASAK)).toEqual([]);
  });
  it('kaynak izi balonu', () => {
    const d = balonlar('tr');
    expect(d.length).toBeGreaterThanOrEqual(EN_AZ.balon);
    expect(ihlaller(d, TR_YASAK)).toEqual([]);
  });
  it('TS içerik alanları', () => {
    const d = tsLiteralleri('tr');
    expect(d.length).toBeGreaterThanOrEqual(EN_AZ.ts);
    expect(ihlaller(d, TR_YASAK)).toEqual([]);
  });
});

describe('T1c · kurulan TR metin (kodun yazdığı) TR adıyla', () => {
  it('Train zili TR gövdesi', () => {
    const tr = zilMetni({ sira: 3, netP1x: BigInt(-123_450) }, 'P02', 'KAPANDI').tr;
    expect(ihlaller([['zil.metni · tr', `${tr.baslik} ${tr.govde}`]], TR_YASAK)).toEqual([]);
    expect(tr.govde).toMatch(/sanal \$$/);
  });
  it('tr-TR bildirim şablonları', () => {
    const d: Array<[string, string]> = NOTIFICATION_TEMPLATES.flatMap(t =>
      t.variants.filter(v => v.locale === 'tr-TR').map(v => [`${t.key} · tr-TR`, `${v.title} ${v.body}`] as [string, string]),
    );
    expect(d.length).toBeGreaterThanOrEqual(30);
    expect(ihlaller(d, { enRolAdi: TR_YASAK.enRolAdi, enRozetAdi: TR_YASAK.enRozetAdi })).toEqual([]);
  });
});

describe('T2–T4 · EN metin EN kuralıyla', () => {
  it('ⓘ + i18n JSON', () => {
    const d = jsonKokleri(['content/sk/info', 'content/sk/i18n/en']);
    expect(d.length).toBeGreaterThanOrEqual(EN_AZ.jsonEN);
    expect(ihlaller(d, EN_YASAK)).toEqual([]);
  });
  it('Train ders JSON', () => {
    const d = dilliJson('content/sk/train', 'en');
    expect(d.length).toBeGreaterThanOrEqual(EN_AZ.train);
    expect(ihlaller(d, EN_YASAK)).toEqual([]);
  });
  it('kaynak izi balonu', () => {
    const d = balonlar('en');
    expect(d.length).toBeGreaterThanOrEqual(EN_AZ.balon);
    expect(ihlaller(d, EN_YASAK)).toEqual([]);
  });
  it('TS içerik alanları', () => {
    const d = tsLiteralleri('en');
    expect(d.length).toBeGreaterThanOrEqual(EN_AZ.ts);
    expect(ihlaller(d, EN_YASAK)).toEqual([]);
  });
});

describe('T5 · öz-sınav', () => {
  const yakalar = (desen: Desen, s: string) => Object.entries(desen).filter(([, re]) => re.test(s)).map(([ad]) => ad);

  it('TR: kalıntıyı yakalar, TR biçimini geçer', () => {
    expect(yakalar(TR_YASAK, 'yalnız $10,000 ve üstü')).toEqual(['enGrup']);
    expect(yakalar(TR_YASAK, 'her gün $0.70')).toEqual(['enOndalik']);
    expect(yakalar(TR_YASAK, 'her $2,5M büyüklük')).toEqual(['enKisa']);
    expect(yakalar(TR_YASAK, '$150K JUP')).toEqual(['enKisa']);
    expect(yakalar(TR_YASAK, '1.000 $ bakiye')).toEqual(['sondaDolar']);
    expect(yakalar(TR_YASAK, 'eşit 1.000 sanal $ bakiye')).toEqual(['sondaSanal']);
    expect(yakalar(TR_YASAK, '100 kredi = 1 SANAL $')).toEqual(['sondaSanal']);
    expect(yakalar(TR_YASAK, 'eşit 1.000 VIRTUAL $ bakiye')).toEqual(['sondaSanal', 'enRolAdi']);
    expect(yakalar(TR_YASAK, 'Eğitim · VIRTUAL $ · yatırım tavsiyesi değil')).toEqual(['enRolAdi']);
    expect(yakalar(TR_YASAK, 'Her dolum %0,1 ücret öder (VIRTUAL $).')).toEqual(['enRolAdi']);
    expect(yakalar(TR_YASAK, 'bakiyen virtual dollars')).toEqual(['enRolAdi']);
    expect(yakalar(TR_YASAK, 'Fiyat OFFLINE iken hiçbir şey denetlenmez.')).toEqual(['enRozetAdi']);
    expect(yakalar(TR_YASAK, 'LIVE ve ÇEVRİMDIŞI fiyatlar')).toEqual(['enRozetAdi']);
    expect(yakalar(TR_YASAK, 'CONNECTING ilk fiyat için bekler')).toEqual(['enRozetAdi']);
    expect(yakalar(TR_YASAK, 'bir kerelik $10.000 sanal dolar')).toEqual(['ciftBirim']);
    expect(yakalar(TR_YASAK, 'her gün sanal $ olarak $0,10')).toEqual(['ciftBirim']);
    expect(yakalar(TR_YASAK, 'şerit başına 1,250 KEYS')).toEqual(['enGrupBirim']);
    expect(yakalar(TR_YASAK, 'ikiye 12.5 gold')).toEqual(['enOndalikBirim']);
    expect(yakalar(TR_YASAK, "KEEP'in yanında SELL BACK 85% durur")).toEqual(['sondaYuzde']);
    expect(yakalar(TR_YASAK, 'ücret 0,1% öder')).toEqual(['sondaYuzde']);
    for (const iyi of ['$10.000', '$1.000.000', '$2,56', '$0,10', '$2,5 Mn', '$150 B', '$1,2 Mn', 'sanal $10.000', '+%{n} Sanal $ öder', 'Sanal $ burada satılmaz',
      '1.250 KEYS', '~0,002 SOL', '2.486 KEYS', '12,5 gold', '"swap 0.5 SOL to KEYS"', 'CryptoHighway 1.3 BTC Fall',
      'eşit sanal $1.000 bakiye', 'Her dolum %0,1 ücret öder (sanal $).', 'Teminat (sanal $): 50, 100 ya da 250.',
      'Eğitim · SANAL $ · yatırım tavsiyesi değil', 'Canlı veri · Sanal $.', 'Sanal $10.000 ile başlarsın.',
      'CANLI ve ÇEVRİMDIŞI fiyatlar', 'BAĞLANIYOR ilk fiyat için bekler', 'canlı fiyat', 'Canlı fiyatlar',
      "SAKLA'nın yanında %85 GERİ SAT durur", '+%{n} Gold', 'trail 1% · close', '%%85']) {
      expect(`${iyi}:${yakalar(TR_YASAK, iyi).join(',')}`).toBe(`${iyi}:`);
    }
  });

  it('EN: kalıntıyı yakalar, EN biçimini geçer', () => {
    expect(yakalar(EN_YASAK, 'start $10.000')).toEqual(['trGrup']);
    expect(yakalar(EN_YASAK, 'pays $2,56')).toEqual(['trOndalik']);
    expect(yakalar(EN_YASAK, '$1,2 Mn')).toEqual(['trOndalik', 'trKisa']);
    expect(yakalar(EN_YASAK, 'risk 100 $')).toEqual(['sondaDolar']);
    expect(yakalar(EN_YASAK, 'Sell 10,000 VIRTUAL $ in each')).toEqual(['sondaSanal']);
    expect(yakalar(EN_YASAK, 'per lane 1.250 KEYS')).toEqual(['trGrupBirim']);
    expect(yakalar(EN_YASAK, 'pays 12,5 gold')).toEqual(['trOndalikBirim']);
    for (const iyi of ['$10,000', '$2.56', '$0.10', '$2.5M', '$150K', '$3.4B', 'in virtual $', '1,250 KEYS', '~0.002 SOL', '12.5 gold',
      'Sell VIRTUAL $10,000 in each', 'Every fill pays a 0.1% fee in VIRTUAL $.']) {
      expect(`${iyi}:${yakalar(EN_YASAK, iyi).join(',')}`).toBe(`${iyi}:`);
    }
  });
});
