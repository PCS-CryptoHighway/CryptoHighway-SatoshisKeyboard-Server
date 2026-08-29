/**
 * MAĞAZA METNİ SAPMA NÖBETİ — spec ile CANLI App Store sayfasını ÖLÇER (2026-08-22).
 *
 *   set -a && . ./secrets/asc-auth.env && set +a && npx tsx scripts/asc-metadata-drift.ts
 *   echo $?      # ⚠ PIPE YOK. `cmd | head` sonrası $? head'e aittir, script'e değil.
 *
 * ─────────────────────────────────────────────────────────────────────────────
 * ═══ KAPATTIĞI KUSUR ═════════════════════════════════════════════════════════
 *
 * Repo spec'i (`AppStoreSubmission/app-store-metadata.md`) ile App Store'da
 * CANLI duran metin arasındaki sapma, BUGÜNE KADAR ancak bir insan iki sekmeyi
 * yan yana açarsa görülüyordu. Bir insan öyle baktı ve name · subtitle ·
 * keywords ÜÇÜNÜN DE saptığı görüldü. Sapmanın maliyeti sessizdir: anahtar
 * kelime indeksi yerelleştirme başına tutulur, yani sapmış bir `keywords`
 * alanı ölçülen bir hata DEĞİL, hiç gelmeyen bir trafiktir.
 *
 * ═══ NEDEN MEVCUT SCRIPT YETMEDİ ═════════════════════════════════════════════
 * `asc-apply-metadata.ts` bir UYGULAMA aracıdır, bir NÖBET değil. Üç yerden
 * sızdırır (hepsi okundu, hiçbiri o dosyada düzeltilmedi — o dosya bu kalemin
 * dokunma listesinde değil; burada YENİ ve BAĞIMSIZ bir nöbet kuruluyor):
 *
 *   1. SEMBOL `fark()` → `if (!s) return false;`  → spec alanı boş/ayrıştırılamaz
 *      ise "fark YOK" der. Aracın KÖRLÜĞÜ, operatöre GÜVENCE gibi görünür.
 *   2. SEMBOL `if (!iLoc || !vLoc) { … continue; }` → yerel ASC'de hiç yoksa
 *      atlanır; o yerelin TAMAMI ölçülmemiş olduğu hâlde çıktı temiz görünür.
 *   3. Fark bulunca çıkış kodu DEĞİŞMEZ (yalnız ekrana basar). Yani hiçbir
 *      otomatik koşum sapmadan ötürü KIRILMAZ.
 *
 * ═══ ÇİVİLENEN SÖZLEŞME ══════════════════════════════════════════════════════
 *   · Çıkış 0 YALNIZCA: dört alan × spec'teki her yerel, canlıyla BİREBİR aynı.
 *   · Çıkış 1 + "SAPMA"     : ölçüldü, fark var (fark listesi ALAN ADIYLA basılır).
 *   · Çıkış 1 + "ÖLÇÜLEMEDİ": ölçülemedi. **ASLA "fark yok" DEMEZ.**
 *     Bu ayrım bu dosyanın varlık sebebidir: ağ bağımlı bir nöbette
 *     "fark yok" ile "API cevap vermedi" AYNI ŞEKLE sahiptir (exit 0 · boş
 *     liste). Burada o iki şekil kasten AYRIŞTIRILMIŞTIR.
 *
 * ═══ MİMARİ — ÇEKİRDEK AĞSIZ ═════════════════════════════════════════════════
 * `parseSpec` ve `diffMetadata` SAF fonksiyonlardır: ağ yok, dosya yok, saat
 * yok. Ağ yalnız `fetchLive` içindedir ve o da taşıyıcıyı (`AscGet`) PARAMETRE
 * olarak alır — böylece birleştirme mantığı sahte taşıyıcıyla, gerçek ağ
 * olmadan sınanabilir. Nöbetin kendi nöbeti: `tests/app/asc-metadata-drift.test.ts`.
 *
 * HİÇBİR ŞEY YAZMAZ. Yalnız GET. (Yazan araç ayrıdır: `asc-apply-metadata.ts`.)
 */

import fs from 'fs';
import path from 'path';
import { magazaSpecYolu } from '../src/test-support/ios-repo';
import jwt from 'jsonwebtoken';

const API = 'https://api.appstoreconnect.apple.com';
const APP_ID = process.env.ASC_APP_ID ?? '6758083635';

/* ═══ TİPLER ═══════════════════════════════════════════════════════════════ */

/** Sapması SESSİZ para/trafik kaybı olan dört alan. */
export type MetadataAlan = 'name' | 'subtitle' | 'keywords' | 'promotionalText';

export const IZLENEN_ALANLAR: readonly MetadataAlan[] = [
  'name',
  'subtitle',
  'keywords',
  'promotionalText',
] as const;

/**
 * Apple'ın alan başına karakter tavanı. Spec bu tavanı aşarsa ASC PATCH'i
 * reddeder — yani sapma "uygulanamaz" hâle gelir. Nöbet bunu da ölçer,
 * çünkü sonucu aynıdır: canlı metin spec'e ASLA eşitlenemez.
 */
export const APPLE_LIMIT: Readonly<Record<MetadataAlan, number>> = {
  name: 30,
  subtitle: 30,
  keywords: 100,
  promotionalText: 170,
};

export type LocaleMetadata = Record<MetadataAlan, string>;
export type SpecHaritasi = Record<string, LocaleMetadata>;
/** Canlı taraf EKSİK olabilir — bu yüzden Partial. Eksiklik bir BULGUDUR. */
export type CanliHaritasi = Record<string, Partial<LocaleMetadata>>;

export type Fark = {
  locale: string;
  /** `'*'` = yerelin TAMAMI canlıda yok (ASC'de o dil hiç açılmamış). */
  alan: MetadataAlan | '*';
  spec: string;
  /** `null` = canlıda o alan/yerel YOK. `''` = var ama boş (bu da sapmadır). */
  canli: string | null;
};

/* ═══ SPEC OKUMA (dosya) ═══════════════════════════════════════════════════ */

/**
 * Spec dosyasının yolu. Testler ve script AYNI çözümü kullansın diye tek yer.
 * Sunucu deposundan iOS deposuna göreli yol; `tests/subscription/…` ve
 * `tests/faz3/…` ile aynı `CHW_IOS_DIR` sözleşmesi.
 */
export function specYolu(): string {
  const acik = process.env.SPEC_PATH;
  if (acik) return path.resolve(acik);
  // 🔴 GÖRELİ SAYMA SÖKÜLDÜ (2026-08-29): `../../` çalışma dizinine bağlıydı
  // ve bir worktree'den YANLIŞ yeri gösteriyordu — nöbet sessizce ölçemez
  // hâle geliyordu. Kural artık tek yerde: `src/test-support/ios-repo`.
  return magazaSpecYolu() ?? path.join(process.cwd(), '../../CryptoHighwayIOS', 'AppStoreSubmission/app-store-metadata.md');
}

/**
 * Dosyayı oku. "OKUNAMADI" ile "BOŞ" KASTEN farklı hatalardır: ilki depo/yol
 * sorunudur (nöbet koşulamadı), ikincisi içerik sorunudur (spec çürümüş).
 * İkisini tek mesaja indirmek, teşhisi bir tur geciktirir.
 */
export function readSpec(yol: string = specYolu()): string {
  if (!fs.existsSync(yol)) throw new Error(`SPEC OKUNAMADI — dosya yok: ${yol}`);
  return fs.readFileSync(yol, 'utf8');
}

/* ═══ AYRIŞTIRICI — SAF ════════════════════════════════════════════════════ */

/** Markdown başlığı → alan adı. Çapa SEMBOLdür, satır numarası DEĞİL. */
const BASLIK_ALAN: Readonly<Record<string, MetadataAlan>> = {
  'App Name': 'name',
  Subtitle: 'subtitle',
  Keywords: 'keywords',
  'Promotional Text': 'promotionalText',
};

/** `# LOCALE: English (en-US) — PRIMARY` → `en-US`. `##` başlıkları EŞLEŞMEZ. */
const LOCALE_BASLIK = /^#(?!#)\s*LOCALE:.*\(([A-Za-z]{2}(?:-[A-Za-z0-9]{2,4})?)\)/;
/** `### Subtitle (limit 30)` → `Subtitle`. `### What's New — v1.2 (limit 4000)` → eşleşir ama tabloda yok, yok sayılır. */
const ALAN_BASLIK = /^###\s+(.+?)\s*\(limit/;

/**
 * `app-store-metadata.md` → `{ locale: { name, subtitle, keywords, promotionalText } }`.
 *
 * SAF: girdi metnin kendisidir, dosya yolu değil. Böylece ayrıştırıcı diske
 * dokunmadan, elle yazılmış fikstürlerle sınanabilir.
 *
 * ⚠ ASLA yarım nesne DÖNDÜRMEZ. Bir başlık yeniden adlandırılırsa (spec'in
 * biçimi sessizce kayarsa) burada THROW eder. Sessizce `undefined` dönmek,
 * aşağıdaki karşılaştırıcıyı "spec boş → fark yok" körlüğüne sokardı — bu
 * deponun kayıtlı vakum sınıfı tam olarak budur.
 */
export function parseSpec(md: string): SpecHaritasi {
  if (typeof md !== 'string' || md.trim() === '') {
    throw new Error('SPEC BOŞ — ayrıştırılacak içerik yok (dosya var ama içi boş).');
  }

  const cikti: Record<string, Partial<LocaleMetadata>> = {};
  let locale: string | null = null;
  let bekleyenAlan: MetadataAlan | null = null;
  let citIcinde = false;
  let tampon: string[] = [];

  for (const satir of md.split('\n')) {
    const mLoc = satir.match(LOCALE_BASLIK);
    if (mLoc && !citIcinde) {
      locale = mLoc[1];
      cikti[locale] = cikti[locale] ?? {};
      bekleyenAlan = null;
      continue;
    }

    if (satir.trim().startsWith('```')) {
      if (!citIcinde) {
        citIcinde = true;
        tampon = [];
      } else {
        citIcinde = false;
        if (locale && bekleyenAlan) {
          cikti[locale][bekleyenAlan] = tampon.join('\n').trim();
          bekleyenAlan = null;
        }
        tampon = [];
      }
      continue;
    }

    if (citIcinde) {
      tampon.push(satir);
      continue;
    }

    const mAlan = satir.match(ALAN_BASLIK);
    if (mAlan && locale) {
      // Tabloda olmayan başlık (ör. "What's New — v1.2") bilinçli olarak
      // bekleyenAlan'ı NULL'lar: onun çiti bir alana yazılmamalı.
      bekleyenAlan = BASLIK_ALAN[mAlan[1].trim()] ?? null;
    }
  }

  const yereller = Object.keys(cikti);
  if (yereller.length === 0) {
    throw new Error(
      "SPEC AYRIŞTIRILAMADI — hiç '# LOCALE: … (kod)' başlığı yok. " +
        'Spec biçimi değiştiyse bu ayrıştırıcı da güncellenmeli.',
    );
  }

  const eksik: string[] = [];
  for (const l of yereller) {
    for (const alan of IZLENEN_ALANLAR) {
      const v = cikti[l][alan];
      if (typeof v !== 'string' || v.trim() === '') eksik.push(`[${l}] ${alan}`);
    }
  }
  if (eksik.length) {
    throw new Error(
      `SPEC EKSİK ALAN — ${eksik.join(', ')}. ` +
        "Beklenen çapa: '### App Name (limit …)' / '### Subtitle (limit …)' / " +
        "'### Keywords (limit …)' / '### Promotional Text (limit …)' ve altında ``` çitli değer.",
    );
  }

  // Tam olduğu YUKARIDA kanıtlandı; daraltma bir iddia değil, sonuç.
  return cikti as SpecHaritasi;
}

/** Spec'in kendisi Apple tavanını aşıyor mu? Aşarsa PATCH reddedilir. */
export function limitAsanlar(spec: SpecHaritasi): Array<{ locale: string; alan: MetadataAlan; uzunluk: number; limit: number }> {
  const sonuc: Array<{ locale: string; alan: MetadataAlan; uzunluk: number; limit: number }> = [];
  for (const locale of Object.keys(spec)) {
    for (const alan of IZLENEN_ALANLAR) {
      const uzunluk = spec[locale][alan].length;
      if (uzunluk > APPLE_LIMIT[alan]) sonuc.push({ locale, alan, uzunluk, limit: APPLE_LIMIT[alan] });
    }
  }
  return sonuc;
}

/* ═══ KARŞILAŞTIRICI — SAF, AĞSIZ ══════════════════════════════════════════ */

/**
 * Spec ile canlıyı karşılaştır. AĞDAN BAĞIMSIZ — iki nesne alır, fark listesi
 * döndürür. Boş liste "fark yok" demektir ve bu anlam YALNIZCA burada geçerlidir:
 * ölçüm yapılıp yapılmadığı `main()`in sorumluluğudur.
 *
 * Karşılaştırma `trim()` sonrası BİREBİRDİR. Boşluk normalize EDİLMEZ:
 * `keywords` alanında her boşluk 100 karakterlik indeksten düşer, yani
 * "sadece boşluk farkı" diye bir şey yoktur.
 */
export function diffMetadata(spec: SpecHaritasi, live: CanliHaritasi): Fark[] {
  const farklar: Fark[] = [];

  for (const locale of Object.keys(spec)) {
    const canliYerel = live[locale];

    // Yerel ASC'de HİÇ yoksa: `asc-apply-metadata.ts` burada `continue` eder ve
    // o yerel ölçülmemiş olduğu hâlde çıktı temiz görünür. Burada BULGUDUR.
    if (!canliYerel) {
      farklar.push({
        locale,
        alan: '*',
        spec: `${IZLENEN_ALANLAR.length} alan spec'te var`,
        canli: null,
      });
      continue;
    }

    for (const alan of IZLENEN_ALANLAR) {
      const s = spec[locale][alan].trim();
      const ham = canliYerel[alan];
      if (typeof ham !== 'string') {
        farklar.push({ locale, alan, spec: s, canli: null });
        continue;
      }
      if (ham.trim() !== s) farklar.push({ locale, alan, spec: s, canli: ham.trim() });
    }
  }

  return farklar;
}

/* ═══ AĞ AYAĞI — AYRIK ═════════════════════════════════════════════════════ */

export type AscYanit = { status: number; json: unknown };
export type AscGet = (url: string) => Promise<AscYanit>;

function dizi(x: unknown): unknown[] {
  return Array.isArray(x) ? x : [];
}
function nesne(x: unknown): Record<string, unknown> {
  // `as` bir İDDİADIR, denetlemez — bu yüzden daraltma typeof kontrolünden
  // SONRA yapılır; dış girdi asla doğrudan cast edilmez.
  return typeof x === 'object' && x !== null && !Array.isArray(x) ? (x as Record<string, unknown>) : {};
}
function metin(x: unknown): string | undefined {
  return typeof x === 'string' ? x : undefined;
}

function token(): string {
  const keyId = process.env.ASC_KEY_ID;
  const issuerId = process.env.ASC_ISSUER_ID;
  if (!keyId || !issuerId) {
    throw new Error('ASC_KEY_ID / ASC_ISSUER_ID yok — auth env dosyasını source et.');
  }
  const keyPath = path.resolve(process.cwd(), process.env.ASC_KEY_PATH ?? `secrets/AuthKey_${keyId}.p8`);
  if (!fs.existsSync(keyPath)) throw new Error(`Anahtar dosyası yok: ${keyPath}`);
  return jwt.sign(
    { iss: issuerId, aud: 'appstoreconnect-v1', exp: Math.floor(Date.now() / 1000) + 900 },
    fs.readFileSync(keyPath),
    { algorithm: 'ES256', keyid: keyId },
  );
}

export function gercekGet(t: string): AscGet {
  return async (url: string) => {
    const res = await fetch(API + url, { headers: { Authorization: `Bearer ${t}` } });
    const text = await res.text();
    let json: unknown = null;
    try {
      json = text ? JSON.parse(text) : null;
    } catch {
      json = null; // gövde JSON değilse "boş" değil, BOZUK sayılır (status zaten taşınır)
    }
    return { status: res.status, json };
  };
}

/** `fetchLive` ölçemediğinde NEDENİNİ taşır — çağıran "fark yok" diyemesin. */
export type CanliSonuc = { ok: true; live: CanliHaritasi; surum: string } | { ok: false; neden: string };

/**
 * Canlı metni ASC'den çek.
 *
 * name/subtitle  → appInfoLocalizations        (uygulama düzeyi)
 * keywords/promo → appStoreVersionLocalizations (sürüm düzeyi)
 *
 * ⚠ HER hop için ayrı vakum kontrolü var. Bir hop boş dönerse fonksiyon
 * `{ok:false}` döner — YARIM harita DÖNDÜRMEZ. Yarım harita, eksik alanları
 * "canlıda yok" diye SAPMA olarak raporlatır ve nöbeti yalancı yapardı.
 */
export async function fetchLive(get: AscGet, appId: string = APP_ID): Promise<CanliSonuc> {
  const infos = await get(`/v1/apps/${appId}/appInfos?limit=2`);
  if (infos.status !== 200) return { ok: false, neden: `appInfos HTTP ${infos.status}` };
  const infoId = metin(nesne(dizi(nesne(infos.json).data)[0]).id);
  if (!infoId) return { ok: false, neden: 'appInfos boş — uygulama kaydı okunamadı' };

  const il = await get(`/v1/appInfos/${infoId}/appInfoLocalizations?limit=50`);
  if (il.status !== 200) return { ok: false, neden: `appInfoLocalizations HTTP ${il.status}` };
  const infoYerelleri = dizi(nesne(il.json).data);
  if (infoYerelleri.length === 0) {
    return { ok: false, neden: 'appInfoLocalizations BOŞ DİZİ — 0 yerel "sapma yok" DEĞİLDİR' };
  }

  const vs = await get(`/v1/apps/${appId}/appStoreVersions?limit=1`);
  if (vs.status !== 200) return { ok: false, neden: `appStoreVersions HTTP ${vs.status}` };
  const surumKaydi = nesne(dizi(nesne(vs.json).data)[0]);
  const surumId = metin(surumKaydi.id);
  if (!surumId) return { ok: false, neden: 'appStoreVersions boş — ölçülecek sürüm yok' };
  const surumOz = nesne(surumKaydi.attributes);
  const surum = `${metin(surumOz.versionString) ?? '?'} (${metin(surumOz.appStoreState) ?? '?'})`;

  const vl = await get(`/v1/appStoreVersions/${surumId}/appStoreVersionLocalizations?limit=50`);
  if (vl.status !== 200) return { ok: false, neden: `appStoreVersionLocalizations HTTP ${vl.status}` };
  const surumYerelleri = dizi(nesne(vl.json).data);
  if (surumYerelleri.length === 0) {
    return { ok: false, neden: 'appStoreVersionLocalizations BOŞ DİZİ — keywords hiç okunamadı' };
  }

  const live: CanliHaritasi = {};
  for (const kayit of infoYerelleri) {
    const a = nesne(nesne(kayit).attributes);
    const l = metin(a.locale);
    if (!l) continue;
    live[l] = { ...(live[l] ?? {}), name: metin(a.name), subtitle: metin(a.subtitle) };
  }
  for (const kayit of surumYerelleri) {
    const a = nesne(nesne(kayit).attributes);
    const l = metin(a.locale);
    if (!l) continue;
    live[l] = { ...(live[l] ?? {}), keywords: metin(a.keywords), promotionalText: metin(a.promotionalText) };
  }

  if (Object.keys(live).length === 0) {
    return { ok: false, neden: 'yanıtta hiç `locale` alanı yok — şema değişmiş olabilir' };
  }
  return { ok: true, live, surum };
}

/* ═══ KOŞUM ════════════════════════════════════════════════════════════════ */

function kisalt(x: string): string {
  return x.length > 72 ? `${x.slice(0, 72)}…` : x;
}

export async function main(): Promise<void> {
  console.log('\n═══ MAĞAZA METNİ SAPMA NÖBETİ — salt okur (hiçbir şey yazmaz)');

  // ── VAKUM KORUMASI #1: karşılaştırıcı kör mü? ─────────────────────────────
  // Bu ÖNCE koşar. Biri `diffMetadata`yı `return []` hâline getirirse nöbet
  // ağa hiç çıkmadan burada KIRILIR — yoksa "hiç fark yok" diye yeşil yanardı.
  const koruma = diffMetadata(
    { xx: { name: 'a', subtitle: 'b', keywords: 'c', promotionalText: 'd' } },
    { xx: { name: 'a', subtitle: 'BAŞKA', keywords: 'c', promotionalText: 'd' } },
  );
  if (koruma.length !== 1 || koruma[0].alan !== 'subtitle') {
    console.error('🔴 VAKUM: karşılaştırıcı planlı sapmayı GÖRMEDİ — nöbet güvenilmez, ölçüm yapılmadı.');
    process.exit(1);
  }

  // ── SPEC ──────────────────────────────────────────────────────────────────
  let spec: SpecHaritasi;
  const yol = specYolu();
  try {
    spec = parseSpec(readSpec(yol));
  } catch (e) {
    console.error(`🔴 ÖLÇÜLEMEDİ — ${e instanceof Error ? e.message : String(e)}`);
    console.error('   (Bu bir "sapma yok" sonucu DEĞİLDİR: spec tarafı okunamadı.)');
    process.exit(1);
  }
  console.log(`  spec   : ${yol}`);
  console.log(`  yerel  : ${Object.keys(spec).join(', ')}`);

  const asan = limitAsanlar(spec);
  for (const a of asan) {
    console.log(`  🔴 SPEC LİMİT AŞIMI [${a.locale}] ${a.alan}: ${a.uzunluk} > ${a.limit} — ASC bunu PATCH etmez.`);
  }

  // ── CANLI ─────────────────────────────────────────────────────────────────
  let t: string;
  try {
    t = token();
  } catch (e) {
    console.error(`🔴 ÖLÇÜLEMEDİ — ${e instanceof Error ? e.message : String(e)}`);
    console.error('   (Kimlik yoksa canlı taraf HİÇ okunmadı. "fark yok" DEĞİL.)');
    process.exit(1);
  }

  const sonuc = await fetchLive(gercekGet(t));
  if (!sonuc.ok) {
    console.error(`🔴 VAKUM / ÖLÇÜLEMEDİ — ${sonuc.neden}`);
    console.error('   ASC yanıtı eksik. Bu bir "sapma yok" sonucu DEĞİLDİR — nöbet ölçüm YAPAMADI.');
    process.exit(1);
  }
  console.log(`  sürüm  : ${sonuc.surum}`);
  console.log(`  canlı  : ${Object.keys(sonuc.live).join(', ')}`);

  // ── KARŞILAŞTIRMA ─────────────────────────────────────────────────────────
  const farklar = diffMetadata(spec, sonuc.live);

  if (farklar.length === 0 && asan.length === 0) {
    console.log('\n  ✅ SAPMA YOK — spec ile canlı vitrin dört alanda da BİREBİR aynı.\n');
    process.exit(0);
  }

  console.error(`\n  🔴 SAPMA: ${farklar.length} alan (ölçüldü, tahmin edilmedi)`);
  for (const f of farklar) {
    if (f.canli === null) {
      console.error(`   · [${f.locale}] ${f.alan.padEnd(16)} CANLIDA YOK  ← spec: ${kisalt(f.spec)}`);
    } else {
      console.error(`   · [${f.locale}] ${f.alan.padEnd(16)}`);
      console.error(`       spec : ${kisalt(f.spec)}`);
      console.error(`       canlı: ${kisalt(f.canli || '(boş)')}`);
    }
  }
  console.error('\n  ⇒ Uygulamak için: ALLOW_WRITE=1 npx tsx scripts/asc-apply-metadata.ts');
  console.error('    (Sürüm incelemedeyken yalnız promotionalText yazılabilir — sürüm ÇEKİLMEZ.)\n');
  process.exit(1);
}

// Jest bu dosyayı IMPORT eder; main() o zaman koşmamalı.
if (require.main === module) {
  main().catch(e => {
    console.error(`🔴 ÖLÇÜLEMEDİ — beklenmeyen hata: ${e instanceof Error ? e.message : String(e)}`);
    process.exit(1);
  });
}
