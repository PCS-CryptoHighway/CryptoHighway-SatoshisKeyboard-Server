/**
 * `UserItem` KAPI SAYIMI — "kapı koydum" ile "TÜM kapıları kapattım" arasındaki
 * fark ölçülür.
 *
 * ═══ NEDEN VAR — AYNI GÜN İKİ KEZ ISIRDI ═══════════════════════════════════
 * 2026-09-07 sabahı `addUserItemByCode`in `origin` parametresi ZORUNLU yapıldı
 * ve "nakit→Gold aklama rayı kapandı" denildi. Öğleden sonra ölçüldü:
 * `UserItem` satırı üreten 16 yerin 15'i o fonksiyondan GEÇMİYOR. Bunlardan
 * biri `addItemToUser` idi ve `PurchaseType.ITEM` — yani GERÇEK PARAYLA alınan
 * nesne — oradan akıyordu: satır `EARNED` doğuyor ve `createStoreItem`in
 * `origin === 'PURCHASE'` kapısından SERBESTÇE geçiyordu. Ray AÇIKTI.
 *
 * ⇒ Ders [[feedback_arac_kapsami]]: bir aracın VARLIĞI kapsamı DEĞİLDİR.
 *   Bu nöbet o dersi sayıya çevirir — kapıları SAYAR ve sayının artmasını
 *   yasaklar. Yeni bir yazma yolu eklenirse mandal kırılır.
 */
import fs from 'fs';
import path from 'path';

const KOK = path.resolve(__dirname, '../..');
const TABAN_YOLU = path.join(KOK, 'tools/useritem-kapi-tabani.json');

/**
 * ⚠ KAPSAM AÇIKÇA YAZILIR — bu nöbetin BÜTÜN DERSİ budur. `src/` taramak
 * "hepsini denetliyorum" hissi verir; ölçüldü: `scripts/` altında da 9
 * doğrudan yazım var. Kapsam ilan edilmezse nöbetin kendisi
 * [[feedback_arac_kapsami]]'nin kurbanı olur.
 */
const TARANAN = ['src', 'scripts'];
/**
 * `scripts/_bayat/` = EMEKLİ aletler (adı bunu söylüyor). Muafiyet TEK
 * DİZİNDİR ve gerekçesi burada yazılıdır; genişletmek kimsenin vermediği bir
 * af olurdu ([[feedback_muhur_kapsami_tiptir]]).
 */
const MUAF_DIZIN = path.join('scripts', '_bayat');

/** `userItem.create(` / `userItem.upsert(` — satır üreten her çağrı. */
const CAGRI = /\buserItem\s*\.\s*(create|upsert)\s*\(/g;

type Kapi = { dosya: string; satir: number; tur: string; origin: boolean; acquisition: boolean };

/** `src/` altındaki tüm .ts dosyaları (node_modules ve dist hariç). */
function tsDosyalari(dizin: string, biriken: string[] = []): string[] {
  for (const ad of fs.readdirSync(dizin)) {
    const tam = path.join(dizin, ad);
    const st = fs.statSync(tam);
    if (st.isDirectory()) {
      if (ad === 'node_modules' || ad === 'dist' || ad === '.git') continue;
      if (path.relative(KOK, tam) === MUAF_DIZIN) continue;
      tsDosyalari(tam, biriken);
    } else if (ad.endsWith('.ts') && !ad.endsWith('.d.ts')) {
      biriken.push(tam);
    }
  }
  return biriken;
}

/**
 * Bir çağrının ARGÜMAN GÖVDESİNİ dengeli parantezle çıkarır.
 * ⚠ Sabit sayıda satır okumak YETMEZ: gövde 4 satır da olur 25 satır da, ve
 * kısa pencere `origin`i "yok" sanardı — dedektör kendi körlüğünü üretirdi.
 */
function govde(metin: string, acilisIndeksi: number): string {
  let derinlik = 0;
  for (let i = acilisIndeksi; i < metin.length; i++) {
    const c = metin[i];
    if (c === '(') derinlik++;
    else if (c === ')') {
      derinlik--;
      if (derinlik === 0) return metin.slice(acilisIndeksi, i + 1);
    }
  }
  return metin.slice(acilisIndeksi, acilisIndeksi + 2000);
}

/** Yorum satırlarını at — yorum kodu TAKLİT eder. */
function yorumsuz(s: string): string {
  return s
    .split('\n')
    .map(l => l.replace(/\/\/.*$/, ''))
    .join('\n')
    .replace(/\/\*[\s\S]*?\*\//g, '');
}

function kapilariTara(kokDizin: string): Kapi[] {
  const bulunan: Kapi[] = [];
  for (const dosya of tsDosyalari(kokDizin)) {
    const metin = fs.readFileSync(dosya, 'utf-8');
    CAGRI.lastIndex = 0;
    let m: RegExpExecArray | null;
    while ((m = CAGRI.exec(metin)) !== null) {
      const acilis = metin.indexOf('(', m.index + m[0].length - 1);
      const g = yorumsuz(govde(metin, acilis));
      bulunan.push({
        dosya: path.relative(KOK, dosya),
        satir: metin.slice(0, m.index).split('\n').length,
        tur: m[1],
        origin: /\borigin\s*[:,}]/.test(g),
        acquisition: /\bacquisition\s*[:,}]/.test(g),
      });
    }
  }
  return bulunan;
}

const KAPILAR = TARANAN.flatMap(d => kapilariTara(path.join(KOK, d)));
const EKSIK = KAPILAR.filter(k => !k.origin || !k.acquisition);

describe('`UserItem` yazma kapıları — kapsam SAYILIR', () => {
  it('🔴 VAKUM: tarayıcı gerçekten kapı buluyor', () => {
    // Tarama kırılırsa (yol değişir, regex bozulur) BOŞ liste döner ve
    // "hiç eksik yok" gibi görünür — başarının şekli budur.
    expect(KAPILAR.length).toBeGreaterThanOrEqual(10);
    expect(KAPILAR.some(k => k.dosya.includes('lfa.drop'))).toBe(true);
    expect(KAPILAR.some(k => k.dosya.includes('item.service'))).toBe(true);
    // Ve KAPSAM gerçekten iki kökü de görüyor — `src/` taramak "hepsi"
    // sanmaya yeter, ölçüm yetmediğini söyledi.
    expect(KAPILAR.some(k => k.dosya.startsWith('src/'))).toBe(true);
    expect(KAPILAR.some(k => k.dosya.startsWith('scripts/'))).toBe(true);
    // Muaf dizin GERÇEKTEN dışarıda (muafiyet çalışıyor mu, o da sınanır).
    expect(KAPILAR.some(k => k.dosya.includes('_bayat'))).toBe(false);
  });

  it('🔴 KONTROL NUMUNESİ: dedektör kötüyü YAKALAR, iyiyi RAHAT BIRAKIR', () => {
    const dizin = fs.mkdtempSync(path.join(require('os').tmpdir(), 'kapi-'));
    try {
      // KÖTÜ — köken yazmayan bir kapı.
      fs.writeFileSync(path.join(dizin, 'kotu.ts'),
        'await tx.userItem.upsert({ where: { id }, create: { userId, itemId, quantity: 1 } });');
      // İYİ — ikisini de yazan bir kapı.
      fs.writeFileSync(path.join(dizin, 'iyi.ts'),
        "await tx.userItem.create({ data: { userId, itemId, origin: 'EARNED', acquisition: 'EARNED_DROP' } });");
      // TUZAK — kökeni YALNIZ YORUMDA anan kapı; yorum kodu taklit eder.
      fs.writeFileSync(path.join(dizin, 'tuzak.ts'),
        '// origin: EARNED yazılmalı, acquisition: EARNED_DROP\n' +
        'await tx.userItem.create({ data: { userId, itemId } });');

      const bulunan = kapilariTara(dizin);
      expect(bulunan).toHaveLength(3);
      const bul = (ad: string) => bulunan.find(k => k.dosya.endsWith(ad))!;
      expect(bul('kotu.ts').origin).toBe(false);
      expect(bul('iyi.ts').origin).toBe(true);
      expect(bul('iyi.ts').acquisition).toBe(true);
      expect(bul('tuzak.ts').origin).toBe(false);
      expect(bul('tuzak.ts').acquisition).toBe(false);
    } finally {
      fs.rmSync(dizin, { recursive: true, force: true });
    }
  });

  it('🔴 PARA YOLU KAPALI — nakitle gelen her kapı `origin` YAZAR', () => {
    // Gold rayında satılabilirliği belirleyen tek alan `origin`. Bu üç kapı
    // gerçek parayla ya da oyunun asıl kazanım yoluyla satır üretiyor;
    // hiçbiri şema varsayılanına bırakılamaz.
    const zorunlu = ['item.service.ts', 'lfa.drop.ts', 'lfa-leaderboard-reward.worker.ts'];
    for (const ad of zorunlu) {
      const kapilar = KAPILAR.filter(k => k.dosya.endsWith(ad));
      expect(kapilar.length).toBeGreaterThan(0);
      for (const k of kapilar) {
        // Kırmızı çıkarsa HANGİ satır olduğu görünsün — yoksa "false !== true"
        // der ve dosyayı elle aramak gerekir.
        expect({ yer: `${k.dosya}:${k.satir}`, origin: k.origin })
          .toEqual({ yer: `${k.dosya}:${k.satir}`, origin: true });
      }
    }
  });

  it('🔴 MANDAL: köken yazmayan kapı sayısı ARTAMAZ', () => {
    const taban = JSON.parse(fs.readFileSync(TABAN_YOLU, 'utf-8')) as {
      eksik: number;
      toplam_en_az: number;
    };
    const rapor = EKSIK.map(k => `${k.dosya}:${k.satir} (${k.tur})`
      + `${k.origin ? '' : ' origin YOK'}${k.acquisition ? '' : ' acquisition YOK'}`).join('\n  ');

    expect(KAPILAR.length).toBeGreaterThanOrEqual(taban.toplam_en_az);
    if (EKSIK.length > taban.eksik) {
      throw new Error(
        `KAPI SAYISI ARTTI: ${EKSIK.length} > taban ${taban.eksik}\n  ${rapor}\n`
        + 'Yeni bir `UserItem` yazma yolu köken YAZMADAN eklendi.',
      );
    }
    if (EKSIK.length < taban.eksik) {
      throw new Error(
        `TABAN GEVŞEDİ: ${EKSIK.length} < ${taban.eksik} — kazanç KİLİTLENMEDİ. `
        + `\`tools/useritem-kapi-tabani.json\` AYNI COMMIT'te ${EKSIK.length} yapılmalı.`,
      );
    }
  });
});
