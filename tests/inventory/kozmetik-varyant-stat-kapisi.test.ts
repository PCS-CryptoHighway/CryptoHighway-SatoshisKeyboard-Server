/**
 * KOZMETİK VARYANT — STAT YOLU KAPALI (indeks:22.1 / BUSHIDŌ B1, 2026-09-10)
 *
 * ═══ KALEM ═══════════════════════════════════════════════════════════════
 * `UserItem.cosmeticVariant String?` — aynı ITM kodu, oyuncu başına
 * cosmetic-only varyant; `null` = base görünüm ("dönüşe serbest" bir özellik
 * değil TİPİN KENDİSİ). Emsal aynı tabloda: `masteryCount` / `gildedAt`
 * ("Kozmetik-only; SATIN ALINAMAZ").
 *
 * ═══ NİYE GARANTİ ALTYAPIDAN ÖNCE ═══════════════════════════════════════
 * Overlay indiğinde "stat de taşısın" bir SATIR ekleme meselesidir. O satırı
 * yasaklayan kapı bugün yoksa yasak, overlay'in ineceği gün bir hatırlama
 * işine döner — ve hatırlanan şey bir dokunulmaz: *pay-to-win yapısal
 * imkânsız · skor satın alınamaz*. iOS ikizi:
 * CryptoHighwayIOS/tools/numbers/kozmetik_stat_kapisi_guard.py (IdentitySet ·
 * CosmeticCatalog · cosmetic-purchase.service). Bu nöbet o kapının SUNUCU
 * ŞEMASI ayağıdır.
 *
 * ═══ NE ÇİVİLER ═════════════════════════════════════════════════════════
 *  (a)  Şema: alan `UserItem`da VAR · `String?` (NULLABLE) · `@default` YOK ·
 *       `Item`da DEĞİL (varyant oyuncunun seçimidir, eşyanın özelliği değil).
 *  (a2) Göç uygulanmış DB'de kolon nullable + varsayılansız (information_schema).
 *  (b)  KAPSAM: `src/**\/*.ts` (test/d.ts hariç, yorumlar soyulmuş). "Stat
 *       dosyası" = kodunda GUC_KOKLERI geçen dosya (multiplier · bonus ·
 *       damage · hasar · çarpan · buff · power — sunucunun ÖLÇÜLMÜŞ güç
 *       sözlüğü: comboDamageBonus · usdMultiplier · aPower/bPower · apsBonus…).
 *       Stat kümesi ∩ alanı okuyanlar = ∅.
 *  (b2) Alanı okuyan HER dosya IZINLI_OKUYUCULAR'da GEREKÇESİYLE yazılı olmalı
 *       (bugün: hiç kimse). Ve IZINLI ∩ STAT = ∅ — overlay indiğinde bile bir
 *       stat dosyası izin ALAMAZ; serializer alır, motor almaz.
 *  (c)  VAKUM: alan şemada yoksa (a) kırmızı · tarama 0 dosya dönerse kırmızı ·
 *       çapalar stat kümesinde değilse (regex sessizce boşalmışsa) kırmızı.
 *
 * ⚠ Yorumlar soyulur ([[feedback_yorum_kodu_taklit_eder]]): kusuru ANLATAN
 *   yorum kusurun metnini alıntılar; `yorumsuz` olmadan bu dosyanın kendi
 *   başlığı bile "okuyucu" sayılırdı. Mutasyon KONTROL adımı bunu sınar.
 */
import fs from 'fs';
import path from 'path';
import prisma from '../../src/core/config/db';

const KOK = process.cwd();
const SEMA_YOLU = path.join(KOK, 'prisma/schema.prisma');
const SRC_KOK = path.join(KOK, 'src');
const ALAN = 'cosmeticVariant';
const ALAN_RE = new RegExp(`\\b${ALAN}\\b`);

/** Sunucunun güç sözlüğü — kelime değil KÖK aranır (identifier içinde). */
const GUC_KOKLERI = /\b\w*(multiplier|bonus|damage|hasar|carpan|çarpan|buff(?!er)|power)\w*\b/i;

/** Regex sessizce boşalırsa bunlar kümeden düşer → vakum kırmızı. */
const CAPALAR = [
  'src/features/lfa/lfa.service.ts',
  'src/features/lfa/lfa.waterfall.ts',
  'src/features/items/item.blueprint.ts',
  'src/features/clash/clash.engine.ts',
];

/**
 * Alanı OKUMASINA izin verilen dosyalar — gerekçesiyle. Boş doğar: bugün
 * hiçbir sunucu dosyası alanı okumuyor. Overlay altyapısı indiğinde
 * serializer/kozmetik servisi BURAYA yazılarak açılır; bir stat dosyası
 * yazılamaz (aşağıdaki disjointlik testi).
 */
const IZINLI_OKUYUCULAR: Readonly<Record<string, string>> = {
  // 2026-09-11 — ilk okuyucu: ENVANTER HARİTASI. Kart oyuncunun kozmetik
  // seçimini taşır (acquisition/sourceLabel ile aynı sahiplik satırından);
  // iki dosya da güç sözlüğünden HİÇBİR kök taşımaz (disjointlik testi ölçer).
  'src/features/user/item/envanter-haritasi.service.ts':
    'sahiplik satırı select\'i — kozmetik varyant kartla istemciye gider, hesaba girmez',
  'src/features/user/item/envanter-haritasi.kurulum.ts':
    'HaritaKarti.cosmeticVariant — salt taşıma; kanal/rozet/adet mantığına dokunmaz',
  // 2026-09-29 — M2 (dalga 3) iki YAZICI: `SK_COSMETIC` satırı doğarken varyant =
  // kozmetik kimliği. İkisi de yalnız YAZAR (`data: { cosmeticVariant }`), okumaz;
  // güç sözlüğünden kök taşımadıkları aşağıdaki disjointlik testiyle ölçülür.
  'src/features/sk-ilerleme/seri.service.ts':
    'seri kilometre taşı kozmetiği (7·30·100) — yeni SK_COSMETIC satırına kozmetik kimliğini yazar',
  'src/features/sk-paket/paket.service.ts':
    'paket kozmetik ödülü — yeni SK_COSMETIC satırına çekilen kozmetiğin kimliğini yazar',
  // 2026-10-02 — S2-k: CH envanter DTO'su SK_COSMETIC satırına gerçek adı/nadirliği
  // koyar (`sk{}` görünürlük alanı); yalnız OKUR, güç sözlüğünden kök taşımaz.
  'src/features/user/item/user.item.service.ts':
    'SK_COSMETIC satırının adı + nadirliği (DTO `sk{}`) — salt görünüm; kuşanma/güç hesabına girmez',
  // 2026-10-02 — M4 bağları (S5-c') üçüncü YAZICI: Merge Fall drop'u + royale kürsüsü.
  'src/features/sk-arena/m4.kozmetik.ts':
    'M4 kozmetik basımı (Merge Fall drop · royale kürsüsü) — yeni SK_COSMETIC satırına kozmetik kimliğini yazar',
  // 2026-10-02 — Train TS-5 (TS-K birleşiminde tam süit yakaladı): seri.service ile aynı
  // YAZICI kalıbı — rozet = `SK_COSMETIC` satırı, varyant = rozetId; okumaz, güç kökü yok.
  'src/features/sk-train/odul.ts':
    'Train rozeti (KARAR 4 tablosu satırı varsa) — yeni SK_COSMETIC satırına rozet kimliğini yazar',
};

/** Yorumları boşlukla doldurur; satır yapısı korunur, string içleri dokunulmaz. */
export function yorumsuz(kod: string): string {
  let out = '';
  let durum: 'kod' | 'satir' | 'blok' | 'tek' | 'cift' | 'tik' = 'kod';
  for (let i = 0; i < kod.length; ) {
    const ch = kod[i];
    const iki = kod.slice(i, i + 2);
    if (durum === 'kod') {
      if (iki === '//') { durum = 'satir'; out += '  '; i += 2; continue; }
      if (iki === '/*') { durum = 'blok'; out += '  '; i += 2; continue; }
      if (ch === "'") durum = 'tek';
      else if (ch === '"') durum = 'cift';
      else if (ch === '`') durum = 'tik';
      out += ch; i += 1; continue;
    }
    if (durum === 'satir') {
      out += ch === '\n' ? '\n' : ' ';
      if (ch === '\n') durum = 'kod';
      i += 1; continue;
    }
    if (durum === 'blok') {
      if (iki === '*/') { durum = 'kod'; out += '  '; i += 2; continue; }
      out += ch === '\n' ? '\n' : ' ';
      i += 1; continue;
    }
    // string içindeyiz
    if (ch === '\\' && i + 1 < kod.length) { out += kod.slice(i, i + 2); i += 2; continue; }
    if ((durum === 'tek' && ch === "'") || (durum === 'cift' && ch === '"') || (durum === 'tik' && ch === '`')) durum = 'kod';
    out += ch; i += 1;
  }
  return out;
}

function modelBlogu(sema: string, ad: string): string {
  const m = new RegExp(`^model ${ad} \\{\\n([\\s\\S]*?)^\\}`, 'm').exec(sema);
  return m ? m[1] : '';
}

function tsDosyalari(dir: string, out: string[] = []): string[] {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) {
      if (e.name !== 'node_modules') tsDosyalari(p, out);
    } else if (e.isFile() && p.endsWith('.ts') && !p.endsWith('.d.ts') && !p.endsWith('.test.ts')) {
      out.push(p);
    }
  }
  return out;
}

const sema = fs.readFileSync(SEMA_YOLU, 'utf8');
const userItem = yorumsuz(modelBlogu(sema, 'UserItem'));
const alanSatiri = userItem.split('\n').find(l => new RegExp(`^\\s*${ALAN}\\s`).test(l));

describe('(a) şema — UserItem.cosmeticVariant nullable, varsayılansız, oyuncu başına', () => {
  it('model UserItem şemada bulundu (vakum)', () => {
    expect(userItem.length).toBeGreaterThan(0);
  });

  it('alan VAR ve `String?` — null = base görünüm (alan yoksa: KIRMIZI)', () => {
    expect(alanSatiri).toBeDefined();
    expect(alanSatiri).toMatch(new RegExp(`^\\s*${ALAN}\\s+String\\?(\\s|$)`));
  });

  it('`@default` YOK — varsayılan görünüm bir değer değil, null’ın kendisi; backfill yok', () => {
    expect(alanSatiri).not.toMatch(/@default/);
  });

  it('alan `Item`da DEĞİL — varyant oyuncunun seçimidir, eşyanın özelliği değil', () => {
    expect(yorumsuz(modelBlogu(sema, 'Item'))).not.toMatch(ALAN_RE);
  });
});

describe('(a2) göç uygulanmış DB — kolon nullable ve varsayılansız', () => {
  afterAll(async () => {
    await prisma.$disconnect();
  });

  it('information_schema: data_type=text · is_nullable=YES · column_default=null', async () => {
    const satirlar = await prisma.$queryRaw<Array<{ data_type: string; is_nullable: string; column_default: string | null }>>`
      SELECT data_type, is_nullable, column_default
        FROM information_schema.columns
       WHERE table_schema = current_schema() AND table_name = 'UserItem' AND column_name = ${ALAN}`;
    expect(satirlar).toHaveLength(1);
    expect(satirlar[0].data_type).toBe('text');
    expect(satirlar[0].is_nullable).toBe('YES');
    expect(satirlar[0].column_default).toBeNull();
  });
});

describe('(b) stat yolu — güç hesaplayan hiçbir dosya alanı okumaz', () => {
  const tum = tsDosyalari(SRC_KOK);
  const kod = new Map(tum.map(p => [path.relative(KOK, p), yorumsuz(fs.readFileSync(p, 'utf8'))] as const));
  const statKumesi = [...kod].filter(([, k]) => GUC_KOKLERI.test(k)).map(([p]) => p);
  const okuyanlar = [...kod].filter(([, k]) => ALAN_RE.test(k)).map(([p]) => p);

  it('kapsam ölçüldü: src/**/*.ts ≥ 400 dosya · çapalar stat kümesinde (vakum)', () => {
    expect(tum.length).toBeGreaterThanOrEqual(400);
    for (const c of CAPALAR) expect(statKumesi).toContain(c);
  });

  it('stat kümesi ∩ alanı okuyanlar = ∅', () => {
    expect(okuyanlar.filter(p => statKumesi.includes(p))).toEqual([]);
  });

  it('(b2) alanı okuyan her dosya IZINLI_OKUYUCULAR’da gerekçesiyle yazılı (2026-09-11: envanter haritası)', () => {
    expect(okuyanlar.filter(p => !(p in IZINLI_OKUYUCULAR))).toEqual([]);
  });

  it('(b2) IZINLI_OKUYUCULAR ∩ stat = ∅ — izin listesi bir stat dosyasına açılamaz', () => {
    expect(Object.keys(IZINLI_OKUYUCULAR).filter(p => statKumesi.includes(p))).toEqual([]);
  });

  it('kalibrasyon: yorum soyucu yorumdaki alan adını OKUMA saymaz, koddakini sayar', () => {
    expect(ALAN_RE.test(yorumsuz(`// ${ALAN} yorumda\n/* ${ALAN} blokta */\nconst x = 1;`))).toBe(false);
    expect(ALAN_RE.test(yorumsuz(`const y = u.${ALAN};`))).toBe(true);
  });
});
