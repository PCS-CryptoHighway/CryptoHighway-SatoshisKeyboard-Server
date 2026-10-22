/**
 * Blok 387 · KARAR 120'nin Server dilimi — taban oran · teçhizat rolü (2026-10-22)
 * ══════════════════════════════════════════════════════════════════════════
 *
 * DERSLER KARAR 120 (`KARAR-NOTU-120-COPY-TECHIZAT-2026-10-22.md` §8.1 — Server
 * kaynak önce; iOS · RN · web aynası sonra):
 *   (c) base = taban: Sefer BASE RATE → TR «TABAN ORAN» (not §3 baytı).
 *   (b) equipment/gear/loadout rolünde TR «teçhizat»; bu rolde «DONANIM»,
 *       «kuşam», «Kuşanım» 0. ⓘ `ch.activity.loadout` başlığı «Teçhizat»
 *       (not §2 A3 baytı). Aynı rolde, notun taramasının görmediği
 *       `SEBEP_METNI.ORTA_UC_KIRILDI` (EN "Gear changed…") de «teçhizat» —
 *       orkestra baytı (notta bayt yok), onay 83 okur.
 *   (a) Copy/Boost Scroll ve (d) «upgrade»: Server'da oyuncu satırı 0 (ölçüldü;
 *       not §1 "Server / web 0", §4 "RN · web · Server 0").
 *
 *   S1 Sefer kırılım TR «TABAN ORAN», EN «BASE RATE» aynen
 *   S2 ⓘ `ch.activity.loadout` başlık TR «Teçhizat», EN «Loadout» aynen
 *   S3 yemin penceresi ORTA_UC_KIRILDI TR «teçhizat değişti», EN aynen
 *   S4 rol taraması: Server'ın TR oyuncu metninde (ⓘ TR · i18n TR · içerik
 *      modüllerinin `tr`/`trMetin`/`…Tr`/`…TR` dize alanları) «kuşanım»,
 *      «kuşam», «donanım» ve «TEMEL ORAN» 0. Kalanlar (rol dışı): `ne`/`rol`
 *      geliştirici tarifleri, `ISLEVSIZ_DONANIM` kod adı, hukuki metin —
 *      tarama onları zaten okumaz. 59 b fiili «kuşan-» («kuşanılıydın»,
 *      «Kuşanman») sayılmaz.
 *   S5 onay 83 (`DENETIM-TR-ONAY-83-SERVER-2026-10-22.md`, başka göz) 3/3 ONAY → ⓘ satırı defterde YOK, mühür =
 *      onaylı bayt «Teçhizat». Ters kural: satır deftere geri yazılırsa kırmızı (mutasyon M6).
 */
import { createHash } from 'crypto';
import fs from 'fs';
import path from 'path';
import { SEFER_METINLERI } from '../../src/features/sefer/sefer.icerik';
import { SEBEP_METNI } from '../../src/content/yemin-penceresi/yemin-penceresi.icerik';

const KOK = path.resolve(__dirname, '../..');
const SRC = path.join(KOK, 'src');
const json = (p: string) => JSON.parse(fs.readFileSync(path.join(KOK, p), 'utf8'));

/**
 * Bu rolde yasak TR sözleri (söz başı sınırıyla; «kuşan-» fiili ayrı). JS `/i` Türkçe I'yı «ı»ya katlamaz
 * («DONANIM» kaçardı — mutasyon M4 ölçtü) → değer önce `tr-TR` küçük harfe çevrilir, desen küçük harfle yazılır.
 */
const YASAK_DESEN = /(?<![\p{L}])(kuşanım|kuşam|donanım|temel oran)/u;
const yasak = (v: string) => YASAK_DESEN.test(v.toLocaleLowerCase('tr-TR'));

function* dizeler(o: unknown, yol = ''): Generator<[string, string]> {
  if (typeof o === 'string') yield [yol, o];
  else if (Array.isArray(o)) for (const [i, v] of o.entries()) yield* dizeler(v, `${yol}[${i}]`);
  else if (o && typeof o === 'object') for (const [k, v] of Object.entries(o)) yield* dizeler(v, yol ? `${yol}.${k}` : k);
}

function* dosyalar(kok: string, uzanti: string): Generator<string> {
  for (const g of fs.readdirSync(kok, { withFileTypes: true })) {
    const p = path.join(kok, g.name);
    if (g.isDirectory()) yield* dosyalar(p, uzanti);
    else if (g.name.endsWith(uzanti)) yield p;
  }
}

/** TS içerik dosyalarında TR dize alanları: `tr:` · `trMetin:` · `<ad>Tr:` · `<ad>TR:`. */
const TR_ALAN = /(?:^|[\s{,])(tr|trMetin|[A-Za-z_]\w*?(?:Tr|TR))\s*:\s*(['"`])((?:\\.|(?!\2)[^\\])*)\2/gmu;

describe('Blok 387 · KARAR 120 Server dilimi (taban oran · teçhizat)', () => {
  it('S1 Sefer kırılım TR «TABAN ORAN», EN «BASE RATE»', () => {
    expect(SEFER_METINLERI.kirilimTabanTr).toBe('TABAN ORAN');
    expect(SEFER_METINLERI.kirilimTabanEn).toBe('BASE RATE');
  });

  it('S2 ⓘ ch.activity.loadout başlık TR «Teçhizat», EN «Loadout»', () => {
    expect(json('src/content/sk/info-tr/ch.icerik.tr.json').sayfalar['ch.activity.loadout'].baslik).toBe('Teçhizat');
    expect(json('src/content/sk/info/ch.icerik.json').sayfalar['ch.activity.loadout'].baslik).toBe('Loadout');
  });

  it('S3 yemin penceresi ORTA_UC_KIRILDI TR «teçhizat değişti», EN aynen', () => {
    expect(SEBEP_METNI.ORTA_UC_KIRILDI.tr).toBe(
      'Pencerenin içinde teçhizat değişti. İki uç artık tek bir koşuyu anlatmıyor.',
    );
    expect(SEBEP_METNI.ORTA_UC_KIRILDI.en).toBe(
      'Gear changed inside the window. The two ends no longer describe one run.',
    );
  });

  it('S4 TR oyuncu metninde «kuşanım/kuşam/donanım/TEMEL ORAN» 0', () => {
    const isabet: string[] = [];
    for (const kok of ['content/sk/info-tr', 'content/sk/i18n/tr']) {
      for (const f of dosyalar(path.join(SRC, kok), '.json')) {
        for (const [y, v] of dizeler(JSON.parse(fs.readFileSync(f, 'utf8')))) {
          if (yasak(v)) isabet.push(`${path.relative(SRC, f)} · ${y}: ${v}`);
        }
      }
    }
    for (const f of dosyalar(SRC, '.ts')) {
      const metin = fs.readFileSync(f, 'utf8');
      for (const m of metin.matchAll(TR_ALAN)) {
        if (yasak(m[3])) isabet.push(`${path.relative(SRC, f)} · ${m[1]}: ${m[3]}`);
      }
    }
    expect(isabet).toEqual([]);
  });

  it('S5 onay 83 ONAY: ⓘ satırı defterde yok, mühür = onaylı «Teçhizat» (ters kural)', () => {
    const d = json('src/content/sk/info-tr-onay.json');
    expect(d.onaysiz.tr).not.toContain('ch:ch.activity.loadout.baslik');
    expect(d.muhur.tr['ch:ch.activity.loadout.baslik']).toBe(
      createHash('sha256').update('Teçhizat', 'utf8').digest('hex').slice(0, 12),
    );
  });
});
