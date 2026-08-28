import fs from 'fs';
import path from 'path';

/**
 * HER BAYRAĞIN BİR OKUYUCUSU OLMALI (2026-08-28).
 *
 * ═══ NEDEN VAR ═══════════════════════════════════════════════════════════
 * `ADS_ENABLED` prod'da **açıkça `false`** idi ve HİÇBİR yüzey ona
 * bakmıyordu: durum ucu ray kartlarını döndürüyor, public SSV callback
 * **Gold veriyordu**. Yani anahtar hiçbir şeyi kapatmıyordu ve kimse fark
 * etmiyordu — çünkü kapalı SANILIYORDU.
 *
 * Bu, deponun en pahalı kusur ailesinin bir üyesi: **alan/anahtar VAR, kimse
 * OKUMUYOR** (`ApiKey.rateLimitPerMin` · `Participant.lastMinedAt` ·
 * `Room.tier` · `Purchase.isTest` · ve şimdi `ADS_ENABLED`).
 *
 * Ve deponun kuralı: *açılmamış sistem yüzey olamaz.* Okunmayan bir bayrak
 * o kuralı **sessizce** çiğner: Reader "kapalı" der, sistem çalışır.
 *
 * ⇒ Bu nöbet sınıfı KAPATIR: yeni bir `*_ENABLED` bayrağı doğar ve hiçbir
 *   yüzey onu okumazsa build KIRMIZI yanar.
 *
 * ═══ ⚠ NE ÖLÇMEZ ═════════════════════════════════════════════════════════
 * Bayrağın DOĞRU yerde okunduğunu ölçmez — yalnız **bir yerde** okunduğunu.
 * Yanlış yüzeyde okunan bir bayrak yine yanlıştır; o, kapının kendi
 * testinin işidir ([[feedback_var_olmak_anlamli_degil]]).
 *
 * MUTASYON: `ADS_ENABLED`in tek okuyucusu (`adsEnabled`) sökülürse ⇒ KIRMIZI.
 */

const KOK = path.resolve(__dirname, '..', '..');

/** Bugün tanımlı bayrak sayısı. VAKUM tabanı: desen bozulursa 0 bulur ve
 *  nöbet sessizce yeşil kalırdı. */
const BAYRAK_TABANI = 16;

const TANIM = 'feature-flag.service.ts';

function kodu_ayikla(src: string): string {
  const bloksuz = src.replace(/\/\*[\s\S]*?\*\//g, m => m.replace(/[^\n]/g, ' '));
  return bloksuz
    .split('\n')
    .map(satir => {
      const i = satir.indexOf('//');
      if (i < 0) return satir;
      const once = satir.slice(0, i);
      return (once.match(/'/g) || []).length % 2 === 1 ? satir : once;
    })
    .join('\n');
}

function tsDosyalari(dir: string, out: string[] = []): string[] {
  for (const ad of fs.readdirSync(dir)) {
    const tam = path.join(dir, ad);
    const st = fs.statSync(tam);
    if (st.isDirectory()) tsDosyalari(tam, out);
    else if (ad.endsWith('.ts')) out.push(tam);
  }
  return out;
}

describe('feature flag — her bayrağın bir okuyucusu var', () => {
  const dosyalar = tsDosyalari(path.join(KOK, 'src'));
  const icerik = new Map(dosyalar.map(f => [f, kodu_ayikla(fs.readFileSync(f, 'utf-8'))]));

  const bayraklar = new Set<string>();
  for (const k of icerik.values()) {
    for (const m of k.matchAll(/['"]([A-Z][A-Z0-9_]*_ENABLED)['"]/g)) bayraklar.add(m[1]);
  }

  it('🔴 VAKUM: bayrak defteri DOLU (boş küme her kuralı geçer)', () => {
    // Desen bozulursa 0 bayrak bulunur ve aşağıdaki test sessizce yeşil kalır.
    expect(bayraklar.size).toBeGreaterThanOrEqual(BAYRAK_TABANI);
  });

  it('🔴 HER `*_ENABLED` bayrağını EN AZ BİR yüzey okur', () => {
    const okunmayan: string[] = [];
    for (const f of bayraklar) {
      const okuyan = [...icerik.entries()].filter(
        ([yol, k]) =>
          !yol.includes(`${path.sep}seed${path.sep}`) &&
          !yol.endsWith(TANIM) &&
          new RegExp(`\\b${f}\\b`).test(k),
      );
      if (okuyan.length === 0) okunmayan.push(f);
    }
    // Okunmayan bayrak = "kapalı sanılan ama çalışan sistem".
    expect(okunmayan).toEqual([]);
  });
});
