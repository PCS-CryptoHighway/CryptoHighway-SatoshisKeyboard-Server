/**
 * TEKLİF RAYI ↔ İNİŞ PARİTESİ, İKİ DEPO (anayasa 08-25 §P1-1, 2026-09-10)
 *
 * ═══ NEDEN VAR ═══════════════════════════════════════════════════════════
 * Anayasa: *"Teklif rayının vaat ettiği ürün ile iniş ekranında satılan ürün
 * birebir aynı olmalı."* Gerekçe (Reader): *"Ray $0.99 FIRST STEP vaat ediyor,
 * iniş ekranı $4.99'luk başka paketi satıyor… App Review'da 3.1.1 tarafına
 * düşer."* 08-25 denetimi bunu KAPISIZ buldu.
 *
 * Bugün zincir şöyle ve TUTUYOR:
 *   sunucu şablon `payloadJson.appleProductId` ─► iOS ray kartı fiyatı
 *   `iapManager.products.first(id == pid)?.displayPrice` (AYNI SKU'nun Apple
 *   fiyatı) ─► dokunuş `pushPurchase(tab: purchaseTab == "gold" ? .gold : .packs)`
 *   ─► Packs sekmesi `dynamicPackCard(pack, product:)` yalnız
 *   `products.first(id == pack.appleProductId)` bulununca (AYNI SKU) ─► motor
 *   pasif/satın alınmış paketi raya HİÇ sokmaz (`if (!pack || !pack.active) continue`).
 * Bu dosya o zincirin her halkasını çiviler. Motorun davranışsal testleri
 * (pasif gizlenir · aktif girer · alınmış gizlenir · yetim girmez) ayrı; burası
 * ŞABLON ↔ STOREKIT ↔ SEKME ↔ FİYAT KAYNAĞI paritesinin statik yarısıdır.
 *
 * ═══ YASALAR ═════════════════════════════════════════════════════════════
 *  R1 Her şablonun purchaseTab ∈ {packs, gold} — iOS yönlendirici yalnız bu
 *     ikisini bilir; başka değer SESSİZCE .packs'e düşer (vaat ≠ iniş).
 *  R2 SKU taşıyan şablon: SKU iki .storekit dosyasında da var; öneki sekmeyle
 *     uyumlu (packs → com.cryptohighway.pack. · gold → com.cryptohighway.gold).
 *  R3 PACK şablonu packKey taşır (motorun pasif-paket kapısı packKey'siz kör);
 *     packKey sunucu paket seed'inde var ve SKU'su şablonunkiyle aynı.
 *  R4 iOS ray kartı fiyatı SKU'dan gelir (`appleProductId` → `displayPrice`),
 *     gövdede elle yazılmış "$…" fiyat 0, dokunuş `pushPurchase(tab:`.
 *  R5 iOS iniş: Packs sekmesi kartı yalnız `$0.id == pack.appleProductId`
 *     eşleşince çizer (`dynamicPackCard(pack, product:`); Gold sekmesi de aynı SKU'yla.
 *  R6 Motor: `if (!pack || !pack.active) continue;` ve satın alınmış paket
 *     `purchasedPackIds.has(pack.id)` ile gizlenir — pasif paket raya çıkmaz.
 *  VAKUM: şablon < 3 · storekit ürün < 10 · seed haritası < 2 → GÜRÜLTÜLÜ hata.
 */
import fs from 'fs';
import path from 'path';
import { iosRepoKoku } from '../../src/test-support/ios-repo';

const KOK = path.resolve(__dirname, '../..');
const SABLON = path.join(KOK, 'scripts/seed-offer-templates.ts');
const MOTOR = path.join(KOK, 'src/features/offer-engine/offer-engine.service.ts');
const PACK_SEEDS = ['scripts/seed-starter-pack.ts', 'scripts/seed-starter-pack-499.ts'].map(p => path.join(KOK, p));
const IOS_DIR = iosRepoKoku();
const STOREKIT = ['CryptoHighway/CryptoHighway.storekit', 'CryptoHighway/CryptoHighwaySynced.storekit'];
const RAY = 'CryptoHighway/NewComponents/Terminal/CaravanSection.swift';
const INIS = 'CryptoHighway/View/Main/Purchase/PurchaseScreen.swift';
const SEKMELER = new Set(['packs', 'gold']);
const ONEK: Record<string, string> = { packs: 'com.cryptohighway.pack.', gold: 'com.cryptohighway.gold' };

type Sablon = { code: string; kind: string; appleProductId?: string; purchaseTab?: string; packKey?: string };

function yorumsuz(src: string): string {
  return src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');
}

function sablonlar(): Sablon[] {
  const src = yorumsuz(fs.readFileSync(SABLON, 'utf8'));
  const b0 = src.indexOf('const TEMPLATES = [');
  const b1 = src.indexOf('];', b0);
  if (b0 < 0 || b1 < 0) throw new Error('[ray-inis] ÇAPA YOK: `const TEMPLATES = [` bulunamadı');
  const govde = src.slice(b0, b1);
  const parcalar = govde.split(/(?=code:\s*')/).filter(p => /code:\s*'/.test(p));
  const al = (p: string, ad: string) => {
    const m = new RegExp(ad + "\\s*:\\s*'([^']+)'").exec(p);
    return m ? m[1] : undefined;
  };
  const out = parcalar.map(p => ({
    code: al(p, 'code') as string,
    kind: al(p, 'kind') ?? '?',
    appleProductId: al(p, 'appleProductId'),
    purchaseTab: al(p, 'purchaseTab'),
    packKey: al(p, 'packKey'),
  }));
  if (out.length < 3) throw new Error(`[ray-inis] VAKUM: ${out.length} şablon çözüldü — boş kümede her iddia doğrudur`);
  return out;
}

function storekitUrunleri(kok: string, rel: string): Set<string> {
  const d = JSON.parse(fs.readFileSync(path.join(kok, rel), 'utf8'));
  const ids: string[] = (d.products ?? []).map((p: { productID: string }) => p.productID);
  for (const g of d.subscriptionGroups ?? []) for (const s of g.subscriptions ?? []) ids.push(s.productID);
  const set = new Set(ids.filter(Boolean));
  if (set.size < 10) throw new Error(`[ray-inis] VAKUM: ${rel} ${set.size} ürün`);
  return set;
}

function paketSeedHaritasi(): Map<string, string> {
  const m = new Map<string, string>();
  for (const f of PACK_SEEDS) {
    const src = yorumsuz(fs.readFileSync(f, 'utf8'));
    const key = /(?:\bkey\s*:\s*|const KEY\s*=\s*)'([^']+)'/.exec(src)?.[1];
    const sku = /(?:appleProductId\s*:\s*|const APPLE_PRODUCT_ID\s*=\s*)'([^']+)'/.exec(src)?.[1];
    if (key && sku) m.set(key, sku);
  }
  if (m.size < 2) throw new Error(`[ray-inis] VAKUM: paket seed haritası ${m.size} kayıt`);
  return m;
}

function govde(src: string, imza: string): string {
  const i = src.indexOf(imza);
  if (i < 0) return '';
  const j = src.indexOf('{', i);
  let d = 0;
  for (let k = j; k < src.length; k++) {
    if (src[k] === '{') d++;
    else if (src[k] === '}' && --d === 0) return src.slice(j, k + 1);
  }
  return '';
}

describe('TEKLİF RAYI ↔ İNİŞ paritesi (anayasa §P1-1)', () => {
  const S = sablonlar();
  const seed = paketSeedHaritasi();

  it('R1 her şablonun purchaseTab packs|gold — iOS yönlendirici başka sekme bilmez', () => {
    const kotu = S.filter(t => !t.purchaseTab || !SEKMELER.has(t.purchaseTab)).map(t => `${t.code}→${t.purchaseTab ?? 'YOK'}`);
    expect(kotu).toEqual([]);
  });

  it('R3 PACK şablonu packKey taşır ve seed SKU\'su şablonunkiyle aynı', () => {
    const kotu: string[] = [];
    for (const t of S.filter(t => t.kind === 'PACK')) {
      if (!t.packKey) { kotu.push(`${t.code}: packKey YOK (motor pasif-paket kapısı kör)`); continue; }
      const sku = seed.get(t.packKey);
      if (!sku) kotu.push(`${t.code}: packKey '${t.packKey}' seed'de yok`);
      else if (sku !== t.appleProductId) kotu.push(`${t.code}: şablon ${t.appleProductId} ≠ seed ${sku}`);
    }
    expect(kotu).toEqual([]);
  });

  it('R6 motor pasif ve satın alınmış paketi raya sokmaz', () => {
    const src = yorumsuz(fs.readFileSync(MOTOR, 'utf8'));
    expect(src).toContain('if (!pack || !pack.active) continue;');
    expect(src).toContain('if (purchasedPackIds.has(pack.id)) continue;');
  });

  if (!IOS_DIR) {
    it('⚠ iOS deposu bulunamadı — çapraz-depo yarısı (R2/R4/R5) ATLANDI (bu bir "0 sorun" DEĞİLDİR)', () => {
      // eslint-disable-next-line no-console
      console.warn('[ray-inis] iOS deposu yok (CHW_IOS_DIR ya da üst dizinde CryptoHighwayIOS). Parite ÖLÇÜLMEDİ.');
    });
    return;
  }

  it('R2 SKU iki StoreKit dosyasında da var ve öneki sekmesiyle uyumlu', () => {
    const setler = STOREKIT.map(rel => storekitUrunleri(IOS_DIR, rel));
    const kotu: string[] = [];
    for (const t of S) {
      if (!t.appleProductId) continue;
      setler.forEach((s, i) => { if (!s.has(t.appleProductId as string)) kotu.push(`${t.code}: ${t.appleProductId} ${STOREKIT[i].split('/').pop()} içinde YOK`); });
      const onek = ONEK[t.purchaseTab ?? ''];
      if (onek && !t.appleProductId.startsWith(onek)) kotu.push(`${t.code}: ${t.appleProductId} '${t.purchaseTab}' sekmesinin öneki değil`);
    }
    expect(kotu).toEqual([]);
  });

  it('R4 iOS ray kartı fiyatı SKU\'dan gelir, elle yazılmış fiyat yok, dokunuş pushPurchase', () => {
    const src = yorumsuz(fs.readFileSync(path.join(IOS_DIR, RAY), 'utf8'));
    expect(src).toContain('purchaseTab == "gold" ? .gold : .packs');
    const g = govde(src, 'private func serverOfferCard(');
    if (!g) throw new Error('[ray-inis] ÇAPA YOK: `serverOfferCard` gövdesi çözülemedi');
    expect(g).toContain('offer.payload?.appleProductId');
    expect(g).toContain('displayPrice');
    expect(g).toContain('pushPurchase(tab:');
    expect(g.match(/"\$\s*\d/g) ?? []).toEqual([]);
  });

  it('R5 iOS iniş kartı yalnız aynı SKU Apple\'da bulununca çizilir (Packs + Gold)', () => {
    const src = yorumsuz(fs.readFileSync(path.join(IOS_DIR, INIS), 'utf8'));
    expect(src).toContain('dynamicPackCard(pack, product:');
    const ayniSku = src.match(/\$0\.id == pack\.appleProductId/g) ?? [];
    expect(ayniSku.length).toBeGreaterThanOrEqual(2);
  });
});
