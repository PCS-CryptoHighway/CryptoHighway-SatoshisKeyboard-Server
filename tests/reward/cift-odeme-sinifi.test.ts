/**
 * "OKU → KOŞULSUZ YAZ → ÖDE" SINIFI (2026-08-22)
 *
 * ═══ SINIF ═══════════════════════════════════════════════════════════════
 * Bir transaction bir bayrağı OKUR (`findUnique`/`findFirst`), boş görürse
 * `update({ where: { id } })` ile KOŞULSUZ yazar ve para öder. Okuma kilit
 * ALMAZ: PostgreSQL READ COMMITTED'da iki eşzamanlı transaction ikisi de
 * bayrağı boş görür, ikisi de yazar, ikisi de öder.
 *
 * **Taze okuma bir kilit değil, bir temennidir.**
 *
 * ═══ AYNI TURDA ÜÇ ÖRNEĞİ BULUNDU VE KAPANDI ═════════════════════════════
 *   1. `processBulkClose`      — teminat iki kez iade
 *   2. `harvestOpenProfits`    — aynı kâr iki kez ödendi
 *   3. `processRewardTask`     — aynı ödül iki kez ödendi  ← bu dosyanın konusu
 *
 * Üçünün de düzeltmesi aynı: yüklemi YAZIMIN İÇİNE koy (`updateMany` +
 * koşul), `count === 0` ise ödeme yapma. `updateMany` atomiktir — satır
 * kilidi ve koşul tek işlemde uygulanır.
 *
 * ⚠ (3) İÇİN YOL CANLI: `handleRewardEvent` → `workers/reward.worker.ts` ve
 * o worker **`concurrency: 10`** ile koşuyor. Teorik değil.
 *
 * ═══ NÖBETİN İŞİ ═════════════════════════════════════════════════════════
 * Sınıfı DONDURUR: para ödeyen servislerde bu desen bir daha doğarsa kırılır.
 * Bilinen istisnalar `LFA_ONLY_LAUNCH` gate'i arkasındaki photon mini-oyunları
 * (GEREK-0065: ulaşılamayan yoldaki kusur canlı ihlal değildir) — ve o gate
 * açılırsa bu nöbet onları BULGU olarak geri getirir.
 */
import fs from 'fs';
import path from 'path';

const FEATURES = path.join(process.cwd(), 'src/features');

/**
 * BELGELİ İSTİSNA — photon mini-oyunları `app.ts`te `if (!LFA_ONLY_LAUNCH)`
 * ile mount ediliyor ve mount satırının kendi yorumu kusuru zaten mühürlüyor
 * ("client-trusted … sınırsız P1X mint … LFA-only launch'ta gate edilir").
 * Gate açılırsa bu satırlar önce düzeltilmelidir.
 */
const GATE_ARKASI = ['photon/'];

const kodu_ayikla = (src: string): string =>
  src
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .split('\n')
    .map(l => {
      const i = l.indexOf('//');
      if (i < 0) return l;
      const once = l.slice(0, i);
      return (once.match(/"/g)?.length ?? 0) % 2 === 1 ? l : once;
    })
    .join('\n');

/** `$transaction(async tx => { … })` gövdeleri — parantez dengesiyle. */
function transactionGovdeleri(kod: string): Array<{ govde: string; satir: number }> {
  const cikti: Array<{ govde: string; satir: number }> = [];
  for (const m of kod.matchAll(/\$transaction\(async tx =>/g)) {
    const a = kod.indexOf('{', m.index! + m[0].length - 1);
    if (a < 0) continue;
    let d = 0;
    let j = a;
    for (; j < kod.length; j++) {
      if (kod[j] === '{') d++;
      else if (kod[j] === '}') {
        d--;
        if (d === 0) break;
      }
    }
    cikti.push({ govde: kod.slice(a, j + 1), satir: kod.slice(0, a).split('\n').length });
  }
  return cikti;
}

function paraServisleri(): string[] {
  const bulunan: string[] = [];
  const yigin = [FEATURES];
  while (yigin.length) {
    const d = yigin.pop()!;
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const tam = path.join(d, e.name);
      if (e.isDirectory()) {
        yigin.push(tam);
        continue;
      }
      if (!e.name.endsWith('.service.ts')) continue;
      const kod = kodu_ayikla(fs.readFileSync(tam, 'utf-8'));
      if (kod.includes('depositFunds') || kod.includes('addUserItemByCode')) {
        bulunan.push(path.relative(FEATURES, tam));
      }
    }
  }
  return bulunan;
}

describe('Çift ödeme sınıfı — taze okuma bir kilit değildir', () => {
  const servisler = paraServisleri();

  it('🔴 VAKUM KORUMASI: para servisleri gerçekten bulundu', () => {
    expect(servisler.length).toBeGreaterThanOrEqual(10);
    // Bu turda düzeltilen üç dosyanın ikisi para servisi olarak görünmeli.
    expect(servisler.some(s => s.includes('reward.service'))).toBe(true);
    expect(kodu_ayikla('// depositFunds').trim()).toBe('');
  });

  it('🔴 PARA ÖDEYEN TRANSACTION\'DA "oku → koşulsuz yaz" DESENİ YOK', () => {
    const ihlaller: string[] = [];
    for (const rel of servisler) {
      if (GATE_ARKASI.some(g => rel.startsWith(g))) continue;
      const kod = kodu_ayikla(fs.readFileSync(path.join(FEATURES, rel), 'utf-8'));
      for (const { govde, satir } of transactionGovdeleri(kod)) {
        const okur = /\.(findUnique|findFirst)\(/.test(govde);
        const kosulsuzYazar = /\.update\(\s*\{\s*where:\s*\{\s*id/.test(govde);
        const oder = /depositFunds|addUserItemByCode/.test(govde);
        if (okur && kosulsuzYazar && oder) ihlaller.push(`${rel}:${satir}`);
      }
    }
    expect(
      ihlaller.length === 0
        ? 'ihlal=yok'
        : `ihlal=${ihlaller.join(' · ')} — transaction içinde bayrak OKUNUP ` +
          `koşulsuz \`update({where:{id}})\` ile yazılıyor ve para ödeniyor. ` +
          `Okuma kilit ALMAZ; yüklem YAZIMIN İÇİNE konmalı (updateMany + count===0).`,
    ).toBe('ihlal=yok');
  });

  it('🔴 `processRewardTask` YÜKLEMİ YAZIMIN İÇİNDE TAŞIYOR', () => {
    const kod = kodu_ayikla(
      fs.readFileSync(path.join(FEATURES, 'reward/reward.service.ts'), 'utf-8'),
    );
    const govdeler = transactionGovdeleri(kod);
    // Ödeme yapan gövdeyi bul.
    const odeyen = govdeler.find(g => /depositFunds/.test(g.govde));
    expect(odeyen).toBeDefined();
    const g = odeyen!.govde;

    // 🔴 VAKUM: gövde gerçekten bulundu (boş gövde her kuralı geçirir).
    expect(g.length).toBeGreaterThan(200);

    expect(g).toMatch(/userRewardProgress\.updateMany\(/);
    expect(g).toMatch(/claimedAt:\s*null/);
    expect(g).toMatch(/count === 0/);
    expect(g).not.toMatch(/userRewardProgress\.update\(/);
    // Atlama sessiz değil.
    expect(g).toMatch(/reward\.process\.alreadyClaimed/);
  });

  it('GATE ARKASI İSTİSNALAR HÂLÂ GATE ARKASINDA — açılırsa nöbet onları geri getirir', () => {
    // 🔴 ÖLÇTÜĞÜ UÇ DEĞİŞTİ (2026-08-27) — ve sebebi bir KARAR, bir gevşetme
    // değil. Bu test `/photon`u ölçüyordu; `/photon` artık `LFA_ONLY_LAUNCH`
    // yerine KENDİ bayrağıyla kapılı (`PHOTON_ENABLED`, kapalı doğar ⇒ 404).
    // Gerekçe: `LFA_ONLY_LAUNCH`ın varlık sebebi P2P ban riski
    // (`/offers`+`/trades` ONCHAIN_IN); mini-oyun o riskin parçası değil ve
    // ikisi tek düğmedeyken mini-oyunu açmak gerçek-kripto yolunu da açardı.
    //
    // ⚠ NÖBET ZAYIFLAMADI: ölçüm `/offers`a taşındı — o, gate'in KORUMASI
    // GEREKEN uçların ta kendisi. `/photon`un kendi kapısı ayrıca
    // `tests/app/lfa-only-mount.test.ts`te çivili.
    const app = kodu_ayikla(fs.readFileSync(path.join(process.cwd(), 'src/app.ts'), 'utf-8'));
    const mount = app.indexOf("app.use('/offers'");
    expect(mount).toBeGreaterThan(-1);

    // Mount'tan geriye: dengeyi bozan ilk açık `{`i bul (kendi bloğunun açılışı).
    let derinlik = 0;
    let blokAcilis = -1;
    for (let k = mount; k >= 0; k--) {
      if (app[k] === '}') derinlik++;
      else if (app[k] === '{') {
        if (derinlik === 0) {
          blokAcilis = k;
          break;
        }
        derinlik--;
      }
    }
    expect(blokAcilis).toBeGreaterThan(-1);

    // O açılışın hemen öncesindeki koşul `!LFA_ONLY_LAUNCH` olmalı.
    const kosul = app.slice(Math.max(0, blokAcilis - 60), blokAcilis);
    expect(kosul).toMatch(/if \(!LFA_ONLY_LAUNCH\)\s*$/);
  });

  // ─── GEREK-1253 (2026-08-23) ────────────────────────────────────────────
  //
  // `anayasa.json`: *"Para yüzeyi olan her backend feature test taşımalı."*
  // İhlali: *"Makbuz doğrulama ya da iade yolu sessizce bozulur; para alınır,
  // ürün verilmez ve CI hiçbir şey demez."*
  //
  // Kural KAPISIZDI. Buraya bağlandı çünkü para servisi KEŞFİ zaten burada
  // (`paraServisleri()`): ikinci bir keşif mantığı yazmak, sessizce ayrışacak
  // iki liste üretirdi — bu deponun kayıtlı kusuru ([[feedback-ikiz-ekran]]).
  //
  // Ölçüldü: 15 para servisinin 12'si testli; testsiz olan 3'ü de `photon/`
  // altında ve `LFA_ONLY_LAUNCH` gate'i arkasında (yukarıdaki test onu
  // ayrıca çiviliyor). Yani ERİŞİLEBİLİR her para servisinin testi VAR.
  // Bu assertion o durumu kilitler: yeni bir para servisi gate DIŞINDA
  // doğar da testi yazılmazsa süit kırılır.
  it('🔴 GATE DIŞINDAKİ HER PARA SERVİSİNİN TESTİ VAR (GEREK-1253)', () => {
    const testDosyalari: string[] = [];
    const yigin = [path.join(process.cwd(), 'tests')];
    while (yigin.length) {
      const d = yigin.pop()!;
      for (const e of fs.readdirSync(d, { withFileTypes: true })) {
        const tam = path.join(d, e.name);
        if (e.isDirectory()) yigin.push(tam);
        else if (e.name.endsWith('.test.ts')) testDosyalari.push(tam);
      }
    }
    // 🔴 VAKUM: test dosyası bulunamazsa HER servis "testsiz" görünür ve
    // kapı gürültüyle kırılır; ya da tersi bir mantıkta hepsi sessizce
    // "testli" sayılırdı. Küme dolu olmadan hüküm verilmez.
    expect(testDosyalari.length).toBeGreaterThan(50);

    const govdeler = testDosyalari.map(t => fs.readFileSync(t, 'utf-8'));
    const testsiz = servisler
      .filter(rel => !GATE_ARKASI.some(g => rel.startsWith(g)))
      .filter(rel => {
        const ad = path.basename(rel).replace('.service.ts', '');
        const yol = rel.replace(/\.ts$/, '');
        // Servis ya dosya adıyla ya import yoluyla anılmalı. Ad araması
        // `service` kelimesiyle daraltılır: "reward" tek başına çok geniştir
        // ve alakasız bir testte geçen kelime kapıyı YALANCI yeşile boyardı.
        return !govdeler.some(g => (g.includes(ad) && g.includes('service')) || g.includes(yol));
      });

    expect(testsiz).toEqual([]);
  });
});
