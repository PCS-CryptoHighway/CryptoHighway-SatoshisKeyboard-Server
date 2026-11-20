/**
 * 🔴 KÖKEN SİCİLİ — SUNUCU ↔ iOS ETİKET SÖZLEŞMESİ (2026-09-10, indeks 21.6)
 *
 * ═══ SÖZLEŞMENİN İKİ UCU VARDI, YALNIZ BİRİ NÖBETLİYDİ ══════════════════
 * Sicil bandının ORIGIN hücresi (`CryptoHighway/Components/Inventory/
 * KokenKapisi.swift`) sunucunun `sourceLabel` cümlesini KAPALI bir ön ek
 * sözlüğüyle okur: `KokenKanali.etiketOnEki` → "LFA düşüşü" · "Sıralama" ·
 * "İlk 10.000 oyuncu", ayraç `KokenSozlugu.AYIRAC` (" · "), kuyruk
 * `jeton` süzgeci (izinli alfabe + 16 karakter tavanı). Tanınmayan cümle
 * ekrana ÇIKMAZ — bu doğru bir karar (ham sunucu metni basılmaz) ama bir
 * bedeli var: sunucu ön eki değiştirirse hücre SESSİZCE fakirleşir
 * ("LEADERBOARD · PRIMAL" → yalnız "LEADERBOARD"; "EVENT · FIRST 10,000" →
 * yalnız "EVENT"). Hiçbir kapı yanmaz; oyuncu kazandığı kanıtın yarısını
 * kaybeder ([[feedback_vakum_basari]]: yanlışın şekli doğrunun şekliyle aynı).
 *
 * Ölçüm (2026-09-10): iOS nöbeti `koken_kapisi_guard.py` YASA-1, yazar
 * dosyasında `acquisition` HAM DEĞERİNİ arar ('EARNED_RANK'), ETİKET ÖN
 * EKİNİ aramaz. Sunucudaki `kazanim-muhru-icerigi.test.ts` Y1 ise KENDİ
 * defterinin (`MUHUR_KANALLARI.bugunkuEtiket`) yazarda geçtiğini sınar —
 * iOS'un okuduğu sözlük o değil. Yani "sunucunun yazdığı ön ek == iOS'un
 * beklediği ön ek" eşitliğini İKİ DEPODA DA kimse ölçmüyordu. Tek yerde
 * kapatılan kusur ikizinde yaşar ([[feedback_ikiz_ekran]]); bu dosya
 * sözleşmenin sunucu ucudur.
 *
 * ═══ KURAL İKİ YERDE DURMAZ — BU DOSYA SÖZLÜĞÜ OKUR, YAZMAZ ═════════════
 * Ön ekler · ayraç · alfabe · tavan burada YAZILI DEĞİLDİR; hepsi Swift
 * dosyasından ayrıştırılır. Yazar listesi de burada yazılı değildir:
 * `KokenKanali.sunucuYazari` haritasından okunur. Kafes ("kazanıldı mı")
 * `kazanim.ts`ten İTHAL edilir. Bu dosyada elle yazılı tek şey ödeme
 * yazarının yolu (karşı-örnek fikstürü) ve çağrı adlarıdır.
 * ([[feedback_mutasyon_yesil_kalirsa]]: kural iki yerde durursa mutasyon
 * yeşil kalır.)
 *
 * ═══ DÖRT YASA ═══════════════════════════════════════════════════════════
 *  Y1 ÖN EK BİREBİR    — sunucunun yazdığı her KAZANIM etiketi, iOS'un o
 *                        kanal için beklediği ön ekle başlar (dinamik
 *                        etiketin sabit kısmı = ön ek + ayraç); ve her iOS
 *                        ön ekinin CANLI bir yazarı vardır (sunucunun asla
 *                        göndermeyeceği bir ön ek beklemek ölü vaattir).
 *  Y2 KUYRUK ALFABESİ  — sunucunun ayraçtan sonra koyabileceği her jeton
 *                        (drop tier adları · tahta tier adları) iOS `jeton`
 *                        süzgecinden geçer; sözlüğü bilinmeyen kuyruk
 *                        fail-closed KIRMIZIDIR.
 *  Y3 ÖDEME TANINMAZ   — ödeme yazarının etiketi ("Abonelik") hiçbir iOS
 *                        ön ekini taşımaz; kazanım ve ödeme etiket kümeleri
 *                        kesişmez; her iOS kanalı kafeste KAZANIMDIR.
 *                        (KAZANILAN ile SATIN ALINAN aynı görsel dili
 *                        paylaşmaz — o dil bu ön eklerle açılır.)
 *  Y4 KAPALI KAPI SABİT — iOS'ta sabit ayrıntısı olan kanalın (`.olay`,
 *                        "FIRST 10,000") sunucu etiketi KUYRUKSUZ ve
 *                        BİREBİRDİR; `ayrinti` yalnız tam eşitlikte sabit
 *                        ayrıntıyı basar, kuyruk gelirse "EVENT" çıplak kalır.
 *
 * ═══ VAKUM ═══════════════════════════════════════════════════════════════
 *  · yorum sökücü kendi sınavını geçer (yorumdaki etiket KOD sayılmaz;
 *    şablon dizesindeki `//` yorum sayılmaz) — [[feedback_yorum_kodu_taklit_eder]]
 *  · dedektör bilinen-kötü örneği yakalar ("Rütbe · " ön ekini reddeder)
 *  · iOS deposu yoksa süit ATLANIR ama atlama SESSİZ DEĞİLDİR
 *  · 0 kanal / 0 çağrı / 0 tier = KÖRLÜK, temizlik değil
 *
 * ═══ SINIR (dürüstçe) ═════════════════════════════════════════════════════
 * Metni ölçer, çalışan uygulamayı değil. "Etiket telefonda GÖRÜNÜYOR mu"
 * sorusunun son sınavı cihazdır; buradaki sınav "iki ucun sözlüğü hâlâ aynı
 * cümleyi kuruyor mu"dur. Mutasyon karnesi:
 * `tools/nobet/koken-sicili-mutasyon-karnesi.txt` (sahne kopyasında koşar,
 * canlı ağaca ve kardeş oturumların dosyalarına DOKUNMAZ).
 */
import { iosKokuYolu } from '../../src/core/ios-koku';
import fs from 'fs';
import path from 'path';
import { kazanilmisMi } from '../../src/features/user/item/kazanim';

// Kökler ORTAMDAN ezilebilir — mutasyon koşumu sahne kopyasını gösterir.
const SUNUCU_KOK = process.env.KOKEN_SOZLESME_KOK ?? process.cwd();
const IOS_KOK = process.env.KOKEN_SOZLESME_IOS ?? iosKokuYolu(); // #411

const HUCRE = 'CryptoHighway/Components/Inventory/KokenKapisi.swift';
/** iOS Blok 139: sabit ayrıntı `AppLocale.t("koken.band.first10k")` — anahtar bu EN tablodan çözülür. */
const EN_TABLO = 'CryptoHighway/Localization/en.lproj/Localizable.strings';
const SELALE = 'src/features/lfa/lfa.waterfall.ts';
/** Karşı-örnek fikstürü: rozet BASMAYAN, etiket YAZAN yazar. */
const ODEME_YAZARI = 'src/features/subscription/grant/subscription-grant.service.ts';
/** İz + etiket yazan iki çağrı imzası (ikisi de `sourceLabel`i son argüman alır). */
const CAGRI_ADLARI = ['kazanimIziniYukselt(', 'addUserItemByCode('] as const;
const IZ_DESENI = /'(UNKNOWN|PURCHASED_CASH|GRANT_SUB|PURCHASED_GOLD|EARNED_[A-Z_]+)'/;

// ─── kaynak okuma ────────────────────────────────────────────────────────────

/** Swift/TS kaynağından `//` ve `/* *\/` yorumlarını sök — DİZE FARKINDA. */
function yorumsuz(kaynak: string): string {
  let cikti = '';
  let dize: string | null = null;
  let kacis = false;
  let blok = false;
  let satir = false;
  for (let i = 0; i < kaynak.length; i++) {
    const c = kaynak[i];
    const ikili = kaynak.slice(i, i + 2);
    if (satir) {
      if (c === '\n') {
        satir = false;
        cikti += c;
      }
      continue;
    }
    if (blok) {
      if (ikili === '*/') {
        blok = false;
        i++;
      } else if (c === '\n') {
        cikti += c;
      }
      continue;
    }
    if (dize) {
      cikti += c;
      if (kacis) kacis = false;
      else if (c === '\\') kacis = true;
      else if (c === dize) dize = null;
      continue;
    }
    if (ikili === '//') {
      satir = true;
      i++;
      continue;
    }
    if (ikili === '/*') {
      blok = true;
      i++;
      continue;
    }
    if (c === '"' || c === "'" || c === '`') dize = c;
    cikti += c;
  }
  return cikti;
}

/** `imza … {` gövdesini süslü parantez SAYARAK çıkarır (dize farkında). */
function govde(kaynak: string, imza: string): string | null {
  const kacir = imza.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const im = new RegExp(kacir + '[^{]*\\{').exec(kaynak);
  if (!im) return null;
  const bas = im.index + im[0].length - 1;
  let derinlik = 0;
  let dize: string | null = null;
  for (let j = bas; j < kaynak.length; j++) {
    const c = kaynak[j];
    if (dize) {
      if (c === '\\') {
        j++;
        continue;
      }
      if (c === dize) dize = null;
      continue;
    }
    if (c === '"') {
      dize = c;
      continue;
    }
    if (c === '{') derinlik++;
    else if (c === '}') {
      derinlik--;
      if (derinlik === 0) return kaynak.slice(bas + 1, j);
    }
  }
  return null;
}

/** `(`den eşleşen `)`ye kadar argüman metni — dize farkında parantez sayacı. */
function argumanlar(kaynak: string, acik: number): string | null {
  let derinlik = 0;
  let dize: string | null = null;
  for (let j = acik; j < kaynak.length; j++) {
    const c = kaynak[j];
    if (dize) {
      if (c === '\\') {
        j++;
        continue;
      }
      if (c === dize) dize = null;
      continue;
    }
    if (c === '"' || c === "'" || c === '`') {
      dize = c;
      continue;
    }
    if (c === '(') derinlik++;
    else if (c === ')') {
      derinlik--;
      if (derinlik === 0) return kaynak.slice(acik + 1, j);
    }
  }
  return null;
}

function oku(kok: string, rel: string): string {
  return yorumsuz(fs.readFileSync(path.join(kok, rel), 'utf8'));
}

// ─── iOS sözlüğü ─────────────────────────────────────────────────────────────

interface IosSozlesme {
  /** case adı → ham iz (dusus → EARNED_DROP) */
  kanallar: Record<string, string>;
  /** case adı → sunucu etiketinin ön eki */
  onEkler: Record<string, string>;
  /** case adı → canlı sunucu yazarı (src/…) */
  yazarlar: Record<string, string>;
  /** case adı → ön ek TEK BAŞINA geldiğinde basılan sabit ayrıntı (EN tablodan çözülmüş) */
  sabitAyrinti: Record<string, string>;
  /** `AppLocale.t("…")` anahtarı EN tabloda bulunamayan case'ler — boş OLMALI */
  cozulemeyen: string[];
  ayirac: string;
  izinli: string;
  tavan: number;
}

const CASE_HAM = /case\s+(\w+)\s*=\s*"([^"]+)"/g;
const CASE_DONUS = /case\s+\.(\w+)\s*:\s*return\s+"([^"]*)"/g;
const CASE_ANAHTAR = /case\s+\.(\w+)\s*:\s*return\s+AppLocale\.t\(\s*"([^"]+)"/g;

/** `.strings` tablosu: `"anahtar" = "değer";` satırları (yorumlar `yorumsuz`la sökülmüş gelir). */
function stringsTablosu(kaynak: string): Map<string, string> {
  const t = new Map<string, string>();
  for (const m of kaynak.matchAll(/^\s*"((?:[^"\\]|\\.)*)"\s*=\s*"((?:[^"\\]|\\.)*)"\s*;/gm)) t.set(m[1], m[2]);
  return t;
}

function harita(g: string | null, desen: RegExp): Record<string, string> {
  const out: Record<string, string> = {};
  if (g === null) return out;
  for (const m of g.matchAll(desen)) out[m[1]] = m[2];
  return out;
}

function iosOku(kaynak: string, enTablo: Map<string, string>): IosSozlesme {
  const ayirac = /AYIRAC\s*=\s*"([^"]*)"/.exec(kaynak)?.[1] ?? '';
  const izinli = /IZINLI\s*=\s*CharacterSet\(\s*charactersIn:\s*"([^"]*)"/.exec(kaynak)?.[1] ?? '';
  const tavan = Number(/KUYRUK_TAVANI\s*=\s*(\d+)/.exec(kaynak)?.[1] ?? '0');
  const ayrintiGovde = govde(kaynak, 'var sabitAyrinti: String?');
  // Literal dönüş (Blok 139 öncesi) ve tablo anahtarı (Blok 139 sonrası) — ikisi de sayılır.
  const sabitAyrinti = harita(ayrintiGovde, CASE_DONUS);
  const cozulemeyen: string[] = [];
  for (const [ad, anahtar] of Object.entries(harita(ayrintiGovde, CASE_ANAHTAR))) {
    const deger = enTablo.get(anahtar);
    if (deger === undefined) cozulemeyen.push(`${ad} → ${anahtar}`);
    else sabitAyrinti[ad] = deger;
  }
  return {
    kanallar: harita(govde(kaynak, 'enum KokenKanali'), CASE_HAM),
    onEkler: harita(govde(kaynak, 'var etiketOnEki: String'), CASE_DONUS),
    yazarlar: harita(govde(kaynak, 'var sunucuYazari: String'), CASE_DONUS),
    sabitAyrinti,
    cozulemeyen,
    ayirac,
    izinli,
    tavan,
  };
}

/** iOS `KokenSozlugu.jeton` aynası — PARAMETRELER Swift'ten okunur, mantık aynadır. */
function jetonGecer(kuyruk: string, ios: IosSozlesme): boolean {
  const t = kuyruk.trim().toUpperCase();
  if (t.length === 0 || t.length > ios.tavan) return false;
  return [...t].every(ch => ios.izinli.includes(ch));
}

// ─── sunucu yazarları ────────────────────────────────────────────────────────

interface YazarCagrisi {
  dosya: string;
  iz: string;
  /** etiketin sabit kısmı (dinamikse `${` öncesi) */
  sabit: string;
  dinamik: boolean;
  /** `${…}` içindeki ifade — yalnız dinamikte */
  kuyrukIfadesi: string | null;
  ham: string;
}

function etiketCagrilari(dosya: string, kaynak: string): YazarCagrisi[] {
  const out: YazarCagrisi[] = [];
  for (const ad of CAGRI_ADLARI) {
    let i = kaynak.indexOf(ad);
    while (i !== -1) {
      const acik = i + ad.length - 1;
      const args = argumanlar(kaynak, acik);
      i = kaynak.indexOf(ad, acik + 1);
      if (args === null) continue;
      const izM = IZ_DESENI.exec(args);
      if (!izM) continue;
      const kalan = args.slice(izM.index + izM[0].length);
      const literaller = [...kalan.matchAll(/'([^']*)'|"([^"]*)"|`([^`]*)`/g)];
      if (literaller.length === 0) continue; // etiketsiz çağrı (ör. GOLD · UNKNOWN)
      const son = literaller[literaller.length - 1];
      const ham = son[1] ?? son[2] ?? son[3] ?? '';
      const sablon = son[3] !== undefined;
      const dolar = ham.indexOf('${');
      const dinamik = sablon && dolar !== -1;
      const sabit = dinamik ? ham.slice(0, dolar) : ham;
      const kuyrukIfadesi = dinamik ? ham.slice(dolar + 2, ham.indexOf('}', dolar)) : null;
      out.push({ dosya, iz: izM[1], sabit, dinamik, kuyrukIfadesi, ham });
    }
  }
  return out;
}

/** Y1 çekirdeği — bulgu döner (null = uyumlu). Vakum bunu bilinen-kötüyle sınar. */
function onEkUyumu(c: YazarCagrisi, onEk: string, ayirac: string): string | null {
  if (c.dinamik) {
    return c.sabit === onEk + ayirac
      ? null
      : `dinamik etiketin sabit kısmı "${c.sabit}" ≠ "${onEk}${ayirac}"`;
  }
  if (c.sabit === onEk) return null;
  if (c.sabit.startsWith(onEk + ayirac)) return null; // statik kuyruk — Y2 süzer
  return `"${c.sabit}" ön ek "${onEk}" ile başlamıyor`;
}

/** Sunucunun kuyruğa koyabileceği jetonlar — kuyruk ifadesine göre CANLI sözlük. */
function kuyrukSozlugu(ifade: string, selale: string, tahta: string): string[] | null {
  if (ifade.includes('dropTier')) {
    const satir = /type\s+DropTier\s*=\s*([^;]+);/.exec(selale)?.[1] ?? '';
    return [...satir.matchAll(/"([^"]+)"/g)].map(m => m[1]).filter(t => t !== 'None');
  }
  if (ifade.includes('tierName')) {
    return [...tahta.matchAll(/tierName:\s*"([^"]+)"/g)].map(m => m[1]);
  }
  return null; // bilinmeyen sözlük — fail-closed
}

// ─── süit ────────────────────────────────────────────────────────────────────

const iosVar = fs.existsSync(path.join(IOS_KOK, HUCRE));

if (!iosVar) {
  it('⚠ iOS deposu bulunamadı — köken etiket sözleşmesi ÖLÇÜLEMEDİ (sessiz atlama değil)', () => {
    // eslint-disable-next-line no-console
    console.warn(`[koken-sicili] iOS çapası yok: ${path.join(IOS_KOK, HUCRE)} — sözleşmenin sunucu ucu bu makinede kör.`);
    expect(iosVar).toBe(false);
  });
}

(iosVar ? describe : describe.skip)('köken sicili — sunucu ↔ iOS etiket sözleşmesi', () => {
  const ios = iosOku(oku(IOS_KOK, HUCRE), stringsTablosu(oku(IOS_KOK, EN_TABLO)));
  const kanalAdi = (iz: string): string | undefined =>
    Object.entries(ios.kanallar).find(([, ham]) => ham === iz)?.[0];

  const yazarYollari = [...new Set(Object.values(ios.yazarlar))];
  const kazanimCagrilari: YazarCagrisi[] = yazarYollari
    .filter(rel => fs.existsSync(path.join(SUNUCU_KOK, rel)))
    .flatMap(rel => etiketCagrilari(rel, oku(SUNUCU_KOK, rel)))
    .filter(c => kazanilmisMi(c.iz));

  it('🔴 Y0 VAKUM — sökücü, ayrıştırıcı, dedektör ve çapalar', () => {
    // Sökücü: yorumdaki etiket KOD değildir; şablon dizesindeki `//` yorum değildir.
    const ornek = "// 'Sıralama · x'\nconst a = `Sıralama · ${t}`; // kuyruk\nconst u = 'http://x';";
    const sok = yorumsuz(ornek);
    expect(sok).not.toContain("'Sıralama · x'");
    expect(sok).toContain('`Sıralama · ${t}`');
    expect(sok).toContain("'http://x'");

    // Argüman tarayıcı: dize içindeki `)` argümanı kesmez.
    expect(argumanlar("f(a, 'b)', `c${d}`)", 1)).toBe("a, 'b)', `c${d}`");

    // Çağrı ayrıştırıcı + dedektör: bilinen-kötü ön ek YAKALANIR, iyi olan RAHAT bırakılır.
    const kotu = etiketCagrilari('x', "kazanimIziniYukselt(p, id, 'EARNED_RANK', `Rütbe · ${tier.tierName}`)");
    expect(kotu).toHaveLength(1);
    expect(kotu[0]).toMatchObject({ iz: 'EARNED_RANK', sabit: 'Rütbe · ', dinamik: true, kuyrukIfadesi: 'tier.tierName' });
    expect(onEkUyumu(kotu[0], 'Sıralama', ' · ')).not.toBeNull();
    const iyi = etiketCagrilari('x', "kazanimIziniYukselt(p, id, 'EARNED_RANK', `Sıralama · ${tier.tierName}`)");
    expect(onEkUyumu(iyi[0], 'Sıralama', ' · ')).toBeNull();
    // Etiketsiz çağrı etiket ÜRETMEZ (GOLD · UNKNOWN satırı).
    expect(etiketCagrilari('x', "addUserItemByCode(tx, id, 'GOLD', n.toNumber(), 0, 'EARNED', 'UNKNOWN')")).toHaveLength(0);

    // iOS sözlüğü gerçekten okundu — 0 kanal temizlik değil KÖRLÜKTÜR.
    const kanalAdlari = Object.keys(ios.kanallar).sort();
    expect(kanalAdlari.length).toBeGreaterThanOrEqual(3);
    expect(Object.keys(ios.onEkler).sort()).toEqual(kanalAdlari);
    expect(Object.keys(ios.yazarlar).sort()).toEqual(kanalAdlari);
    expect(ios.ayirac.length).toBeGreaterThanOrEqual(1);
    expect(ios.izinli.length).toBeGreaterThanOrEqual(10);
    expect(ios.tavan).toBeGreaterThanOrEqual(1);
    expect(Object.keys(ios.sabitAyrinti).length).toBeGreaterThanOrEqual(1);
    // Tablo anahtarı çözülemezse sessizce düşmez — adıyla KIRMIZI.
    expect(ios.cozulemeyen).toEqual([]);
    // Ayrıştırıcı: anahtar dönüşü tablodan çözülür; tabloda olmayan anahtar `cozulemeyen`e düşer.
    const ornekSwift = 'var sabitAyrinti: String? {\n switch self {\n case .a: return nil\n case .b: return AppLocale.t("x.y")\n case .c: return AppLocale.t("x.yok")\n }\n}';
    const cozum = iosOku(ornekSwift, new Map([['x.y', 'FIRST 10,000']]));
    expect(cozum.sabitAyrinti).toEqual({ b: 'FIRST 10,000' });
    expect(cozum.cozulemeyen).toEqual(['c → x.yok']);

    // Sunucu çapaları: her beyan edilen yazar diskte VAR ve en az bir kazanım etiketi yazıyor.
    for (const rel of yazarYollari) {
      expect({ rel, var: fs.existsSync(path.join(SUNUCU_KOK, rel)) }).toEqual({ rel, var: true });
    }
    expect(kazanimCagrilari.length).toBeGreaterThanOrEqual(Object.keys(ios.kanallar).length);
    expect(fs.existsSync(path.join(SUNUCU_KOK, SELALE))).toBe(true);
    expect(fs.existsSync(path.join(SUNUCU_KOK, ODEME_YAZARI))).toBe(true);

    // eslint-disable-next-line no-console
    console.log(
      `[koken-sicili] iOS: ${kanalAdlari.length} kanal · ayraç "${ios.ayirac}" · tavan ${ios.tavan} | ` +
        `sunucu: ${yazarYollari.length} yazar · ${kazanimCagrilari.length} kazanım etiketi çağrısı`,
    );
  });

  it('Y1 ÖN EK BİREBİR — sunucunun her kazanım etiketi iOS ön ekiyle başlar; her iOS ön ekinin canlı yazarı var', () => {
    for (const c of kazanimCagrilari) {
      const ad = kanalAdi(c.iz);
      expect({ dosya: c.dosya, iz: c.iz, iosKanali: ad ?? null }).toEqual({ dosya: c.dosya, iz: c.iz, iosKanali: expect.any(String) });
      const uyum = onEkUyumu(c, ios.onEkler[ad as string], ios.ayirac);
      expect({ dosya: c.dosya, etiket: c.ham, bulgu: uyum }).toEqual({ dosya: c.dosya, etiket: c.ham, bulgu: null });
    }
    // Tersi: iOS'un beklediği her ön ek için sunucuda uyumlu bir yazar var.
    for (const [ad, onEk] of Object.entries(ios.onEkler)) {
      const canli = kazanimCagrilari.some(c => c.iz === ios.kanallar[ad] && onEkUyumu(c, onEk, ios.ayirac) === null);
      expect({ kanal: ad, onEk, canliYazar: canli }).toEqual({ kanal: ad, onEk, canliYazar: true });
    }
  });

  it('Y2 KUYRUK ALFABESİ — sunucunun kuyruğa koyabileceği her jeton iOS süzgecinden geçer', () => {
    const selale = oku(SUNUCU_KOK, SELALE);
    for (const c of kazanimCagrilari) {
      const onEk = ios.onEkler[kanalAdi(c.iz) as string] ?? '';
      let jetonlar: string[] | null;
      if (c.dinamik) {
        jetonlar = kuyrukSozlugu(c.kuyrukIfadesi ?? '', selale, oku(SUNUCU_KOK, c.dosya));
      } else {
        const bas = onEk + ios.ayirac;
        jetonlar = c.sabit.startsWith(bas) ? [c.sabit.slice(bas.length)] : [];
      }
      // Sözlüğü bilinmeyen kuyruk fail-closed: doğrulanamayan jeton ekrana ÇIKAMAZ.
      expect({ etiket: c.ham, sozlukBilinir: jetonlar !== null }).toEqual({ etiket: c.ham, sozlukBilinir: true });
      if (c.dinamik) expect({ etiket: c.ham, jetonSayisi: (jetonlar ?? []).length }).not.toEqual({ etiket: c.ham, jetonSayisi: 0 });
      for (const j of jetonlar ?? []) {
        expect({ etiket: c.ham, jeton: j, gecer: jetonGecer(j, ios) }).toEqual({ etiket: c.ham, jeton: j, gecer: true });
      }
    }
  });

  it('Y3 ÖDEME TANINMAZ — ödeme etiketi hiçbir iOS ön ekini taşımaz; kümeler kesişmez; her iOS kanalı kafeste kazanımdır', () => {
    const odeme = etiketCagrilari(ODEME_YAZARI, oku(SUNUCU_KOK, ODEME_YAZARI)).filter(c => !kazanilmisMi(c.iz));
    expect(odeme.length).toBeGreaterThan(0); // vakum: karşı-örnek gerçekten etiket yazıyor
    for (const c of odeme) {
      for (const onEk of Object.values(ios.onEkler)) {
        const tasiyor = c.sabit === onEk || c.sabit.startsWith(onEk + ios.ayirac);
        expect({ odemeEtiketi: c.ham, iosOnEki: onEk, tasiyor }).toEqual({ odemeEtiketi: c.ham, iosOnEki: onEk, tasiyor: false });
      }
    }
    const kazanimKumesi = new Set(kazanimCagrilari.map(c => c.sabit));
    const kesisim = odeme.map(c => c.sabit).filter(s => kazanimKumesi.has(s));
    expect(kesisim).toEqual([]);
    for (const ham of Object.values(ios.kanallar)) {
      expect({ ham, kazanilmis: kazanilmisMi(ham) }).toEqual({ ham, kazanilmis: true });
    }
  });

  it('Y4 KAPALI KAPI SABİT — sabit-ayrıntılı kanalın sunucu etiketi kuyruksuz ve birebir', () => {
    for (const [ad, ayrinti] of Object.entries(ios.sabitAyrinti)) {
      const ham = ios.kanallar[ad];
      const onEk = ios.onEkler[ad];
      const cagrilar = kazanimCagrilari.filter(c => c.iz === ham);
      expect({ kanal: ad, ayrinti, yazarSayisi: cagrilar.length }).not.toEqual({ kanal: ad, ayrinti, yazarSayisi: 0 });
      for (const c of cagrilar) {
        expect({ kanal: ad, etiket: c.ham, dinamik: c.dinamik, birebir: c.sabit === onEk }).toEqual({
          kanal: ad,
          etiket: c.ham,
          dinamik: false,
          birebir: true,
        });
      }
    }
  });
});
