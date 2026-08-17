/**
 * PAKET KATALOĞU — DOĞUM NÖBETİ (2026-08-17).
 *
 * ═══ NEDEN VAR ═══════════════════════════════════════════════════════════
 * `PackDefinition`, `PurchaseScreen`in SATTIĞI şey — ve bu tablo bugüne dek
 * hiçbir seeder tarafından doldurulmuyordu. Tek doğum yerleri, hiçbir npm
 * script'ine bağlı OLMAYAN dört ayrı script'ti (`seed-starter-pack` ·
 * `seed-starter-pack-499` · `seed-founder-pack` · `bind-season-2-premium`).
 *
 * Bu, planın T0-7 dersinin gelir hattındaki ikizi: *"master-items.seed.ts
 * hiçbir npm script'ine bağlı değil — yeni ortam kurulsa aynı hata yeniden
 * doğar."* Ve sınıf bir kez ISIRMIŞTI: `activate-t0-packs.ts` başlığı Sezon
 * 1'in sessiz sıfırını birebir yazıyor — *"sezon SCHEDULED, premiumPackKey
 * dolu, PackDefinition YOK."* Sezon 1 premium'u "kimse istemedi" diye değil,
 * SATILAMADIĞI için 0 sattı.
 *
 * ⚠ Ve bu boşluk kalkana GÖRÜNMEZ: boş katalogda satılamayan ürün yoktur,
 * yani ihlal de yoktur. `/health` "clean" der. Nöbet o yüzden REPO'ya sorar,
 * DB'ye değil — tohum her ortamda vardır ve boş olamaz, dolayısıyla test
 * vakuma düşemez (bu oturumda bir nöbeti tam o şekilde yazıp yakaladım:
 * `catalog-prices-coverage` başlığındaki kayıt).
 */
import fs from 'fs';
import path from 'path';

type Pack = {
  key: string;
  appleProductId: string;
  googleProductId: string;
  name: string;
  description?: string | null;
  gold?: number;
  priceUsd?: number;
  active?: boolean;
  founderWindowHours?: number | null;
};

const KOK = path.resolve(__dirname, '../..');
const oku = <T>(p: string): T => JSON.parse(fs.readFileSync(path.join(KOK, p), 'utf-8')) as T;

const packs = oku<Pack[]>('src/seed/packdefinition.seed.json');
const urunler = oku<Array<{ appleProductId: string }>>('src/seed/storeproduct.seed.json');
const urunKimlikleri = new Set(urunler.map(u => u.appleProductId));

const activateKaynak = fs.readFileSync(path.join(KOK, 'scripts/activate-t0-packs.ts'), 'utf-8');
const startKaynak = fs.readFileSync(path.join(KOK, 'src/seed/start.ts'), 'utf-8');

describe('PackDefinition tohumu — doğum nöbeti', () => {
  it('tohum BOŞ DEĞİL (vakum koruması)', () => {
    expect(packs.length).toBeGreaterThanOrEqual(4);
  });

  it('seeder ana akışa BAĞLI — script kuyruğunda kalmıyor (T0-7)', () => {
    // `npm run seed` → src/seed/start.ts. Fonksiyon yazılıp ÇAĞRILMAZSA
    // tablo yine boş doğar; kaybın en sessiz biçimi tam olarak buydu.
    expect(startKaynak).toContain('async function seedPackDefinitions()');
    expect(startKaynak).toMatch(/await\s+seedPackDefinitions\(\)/);
    expect(startKaynak).toContain('packdefinition.seed.json');
  });

  it('AKTİVASYON script\'inin hedeflediği her anahtar tohumda VAR (Sezon 1 sınıfı)', () => {
    // `activate-t0-packs.ts` bir anahtarı aktive etmeye çalışıyorsa, o
    // anahtarın satırı doğabilir OLMALI. Aksi hâlde komut "pack yok" der ve
    // sezon premium'u yine satılamaz — Sezon 1'in sessiz sıfırının mekanizması.
    const blok = activateKaynak.slice(activateKaynak.indexOf('const TARGET_KEYS'));
    const hedefler = [...blok.matchAll(/'([a-z0-9_]+)'/g)].map(m => m[1]);
    const kapsamli = hedefler.filter(h => h.includes('_'));
    expect(kapsamli.length).toBeGreaterThan(0); // desen bozulursa test sussuz geçmesin
    const tohumAnahtarlari = new Set(packs.map(p => p.key));
    const eksik = kapsamli.filter(h => !tohumAnahtarlari.has(h));
    expect(eksik).toEqual([]);
  });

  it('her paketin ÜRÜN SATIRI tohumda var — yoksa kalkan C1.2 aktive edilemez ilan eder', () => {
    // `storefront-guard` C1.2: aktif her paket için StoreProduct ŞART. Ürün
    // satırı olmayan paket "karanlık" değil YAPISAL OLARAK AKTİVE EDİLEMEZ.
    const eksik = packs.filter(p => !urunKimlikleri.has(p.appleProductId)).map(p => p.key);
    expect(eksik).toEqual([]);
  });

  it('üç tekil alan tohum içinde ÇAKIŞMIYOR', () => {
    // `key` · `appleProductId` · `googleProductId` üçü de @unique; çakışma
    // seed'i unique-constraint ile ortasında çökertir (kısmi katalog).
    for (const alan of ['key', 'appleProductId', 'googleProductId'] as const) {
      const degerler = packs.map(p => p[alan]);
      expect(new Set(degerler).size).toBe(degerler.length);
    }
  });

  it('GENESIS: karanlık doğar · 72 saatlik pencere · adında "founder" YOK', () => {
    const g = packs.find(p => p.key === 'genesis_founder');
    expect(g).toBeDefined();
    // Karanlık doğuş BİLİNÇLİ: açılış bir karardır, seed kararı değil.
    expect(g!.active).toBe(false);
    expect(g!.founderWindowHours).toBe(72);
    // Motorun yazılı hükmü (§4.5-ADIM 5): ücretli pack "founder" adını
    // TAŞIYAMAZ — "kurucu" YALNIZ ilk-10.000 ücretsiz hediyesinin adıdır.
    // Bu ad oyuncuya GİDİYOR (`FounderPeakCardHost` + teslim onayı).
    expect(g!.name).not.toMatch(/founder/i);
    expect(g!.description ?? '').not.toMatch(/founder/i);
    // Apple kimliği "founder" içerir ve İÇERMELİ — kalıcıdır, değiştirilemez.
    expect(g!.appleProductId).toBe('com.cryptohighway.pack.founder');
  });

  it('sezon premium\'ları KARANLIK doğar — ASC hazır olmadan buton canlanmaz', () => {
    const sezonlar = packs.filter(p => p.key.includes('premium_pass'));
    expect(sezonlar.length).toBeGreaterThanOrEqual(2);
    for (const s of sezonlar) expect(s.active).toBe(false);
  });

  it('ONARIM SCRIPT\'İ TOHUMLA AYRIŞMIYOR — iki doğum noktası tek metin söyler', () => {
    // `rename-genesis-pack.ts` mevcut satırı ONARIR, tohum yenisini DOĞURUR.
    // İkisi farklı metin taşırsa sıra önemli hâle gelir: seed sonra koşarsa
    // script'in yazdığını ezer, script sonra koşarsa tohumun yazdığını.
    // Ölçüldü (2026-08-17): gerçekten ayrışmışlardı ("genesis" kelimesi
    // birinde vardı, diğerinde yoktu) — bu nöbet o sessiz sırayı kapatır.
    const scriptKaynak = fs.readFileSync(path.join(KOK, 'scripts/rename-genesis-pack.ts'), 'utf-8');
    const ad = /const YENI_AD = '([^']*)'/.exec(scriptKaynak);
    const aciklama = /const YENI_ACIKLAMA = '([^']*)'/.exec(scriptKaynak);
    expect(ad).not.toBeNull();
    expect(aciklama).not.toBeNull();
    const g = packs.find(p => p.key === 'genesis_founder')!;
    expect(ad![1]).toBe(g.name);
    expect(aciklama![1]).toBe(g.description);
  });

  it('🔴 SEEDER CREATE-ONLY — `active` bir OPERASYON durumu, seed onu yazamaz', () => {
    // En yüksek riskli özellik: seeder mevcut satırı güncelleyebilirse
    // `npm run seed` koşan biri canlı bir ürünü karartabilir ya da BİLEREK
    // karanlık olanı (Genesis, sezon premium'ları) satışa açabilir.
    // İddia kaynağa sorulur çünkü davranış DB gerektirir; bu nöbetin işi
    // gelecekteki bir düzenlemenin o yetkiyi sessizce kazanmasını engellemek.
    const govde = startKaynak.slice(
      startKaynak.indexOf('async function seedPackDefinitions()'),
      startKaynak.indexOf('async function seedTopUps()'),
    );
    expect(govde.length).toBeGreaterThan(200); // dilim boşsa test sussuz geçmesin
    expect(govde).not.toMatch(/packDefinition\.update/);
    expect(govde).not.toMatch(/packDefinition\.updateMany/);
    expect(govde).not.toMatch(/packDefinition\.upsert/);
    // Var olan satırda ERKEN ÇIKIŞ olmalı.
    expect(govde).toMatch(/continue;/);
  });
});
