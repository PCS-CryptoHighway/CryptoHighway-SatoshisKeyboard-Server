/**
 * TESLİM SABİTLERİ — "para alındı, ürün yok" sınıfının son yüzeyi (2026-08-21)
 *
 * ═══ KAPATTIĞI KÖR NOKTA ═════════════════════════════════════════════════
 * Kalkanın teslim-edilebilirlik taraması (`collectItemCodes`) yalnız VERİDEKİ
 * `itemCode` alanlarını topluyordu — pack JSON'ları, grant bundle'ları. Ama
 * teslim yolunun bir kısmı item'ı KODDA sabit adla arıyor:
 *
 *   purchase.service.ts        → where: { itemCode: 'GOLD' }
 *                                bulamazsa HttpError(500, 'GOLD item not found')
 *   subscription-grant.service → addUserItemByCode(tx, userId, 'REFINEMENT_BOOST_SCROLL', …)
 *
 * Bu kodlardan biri prod'da silinse ya da pasifleşse kalkan SESSİZ kalır,
 * `/health` "clean" der, ve kusur ÖDEME ALINDIKTAN SONRA 500 olarak patlar.
 * Bu deponun en pahalı sınıfı: *para alındı, ürün yok.*
 *
 * ═══ NEDEN BU NÖBET, KALKANDAN AYRI ═════════════════════════════════════
 * Kalkan PROD VERİSİNE bakar ("bu kod orada mı"). Bu nöbet KAYNAĞA bakar
 * ("kalkanın listesi kodun gerçeğiyle aynı mı"). İkisi farklı sorulardır ve
 * ikincisi olmadan liste sessizce eskir:
 *
 *   Yeni bir sabit eklenir → listeye yazılmaz → kalkan onu hiç denetlemez →
 *   kör nokta geri gelir, üstelik "kural var" sanılarak.
 *
 * Bu, aynı oturumda öğrenilen dersin uygulaması: **kapsamı elle yazma; elle
 * yazıyorsan kaynaktan TÜRETİLEN bir nöbetle çivile.**
 *
 * ═══ ÖLÇÜM (2026-08-21, prod) ═══════════════════════════════════════════
 * Üç sabitin ÜÇÜ de ACTIVE. Yani C1.10 bir kusuru KAPATMIYOR, bir kör noktayı
 * kapatıyor — ve bu fark rapora yazılır, "düzelttik" denmez.
 *
 * ⚠ LİSTE İLK YAZIMDA 7 KODLUYDU ve bu nöbetin "ölü kod yok" kapısı onu 3'e
 * indirdi: 4 master (`APS_MASTER`…) `TIER_GRANTS` içinde VERİ olarak duruyor
 * ve C2 taraması onları ZATEN yakalıyor. Çifte denetim zararsız olurdu ama
 * liste, kapsamadığı şeyi kapsıyormuş gibi göstermemeli
 * ([[feedback-ham-sayi-yaniltir]]).
 */
import fs from 'fs';
import path from 'path';
import { TESLIM_SABIT_ITEM_KODLARI } from '../../src/features/purchase/storefront-guard';
import prisma from '../../src/core/config/db';

// Açık kalan bağlantı sonraki süitlerin `resetDatabase`ini kilitler.
afterAll(async () => {
  await prisma.$disconnect();
});

/** Teslim yolunun sabit kod arayabileceği dosyalar. */
const TESLIM_DOSYALARI = [
  'src/features/purchase/purchase.service.ts',
  'src/features/subscription/grant/subscription-grant.service.ts',
  'src/features/reward/early-user-reward.service.ts',
];

function koduAyikla(src: string): string {
  return src
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .split('\n')
    .map(l => {
      const i = l.indexOf('//');
      if (i < 0) return l;
      const once = l.slice(0, i);
      return (once.match(/'/g) ?? []).length % 2 === 1 ? l : once;
    })
    .join('\n');
}

/**
 * Kaynakta teslim amaçlı SABİT itemCode arayan desenler.
 * İkisi de gerçek çağrı yerlerinden alındı; yorumda geçen kod sayılmaz.
 */
const DESENLER = [
  /itemCode:\s*'([A-Z][A-Z0-9_]{2,})'/g,
  /addUserItemByCode\s*\(\s*[^,]+,\s*[^,]+,\s*'([A-Z][A-Z0-9_]{2,})'/g,
];

function kaynaktakiSabitler(): { kod: string; dosya: string }[] {
  const sonuc: { kod: string; dosya: string }[] = [];
  for (const rel of TESLIM_DOSYALARI) {
    const tam = path.join(process.cwd(), rel);
    if (!fs.existsSync(tam)) continue;
    const kod = koduAyikla(fs.readFileSync(tam, 'utf-8'));
    for (const desen of DESENLER) {
      for (const m of kod.matchAll(desen)) sonuc.push({ kod: m[1], dosya: rel });
    }
  }
  return sonuc;
}

describe('Teslim sabitleri — kalkanın listesi kodun gerçeğiyle aynı', () => {
  it('🔴 VAKUM KORUMASI: kaynak GERÇEKTEN tarandı ve desen kör değil', () => {
    // Dosyalar okunabildi mi?
    const okunan = TESLIM_DOSYALARI.filter(r => fs.existsSync(path.join(process.cwd(), r)));
    expect(okunan.length).toBe(TESLIM_DOSYALARI.length);

    // Desen POZİTİFİ görüyor:
    const ornek = koduAyikla(`const x = await tx.item.findFirst({ where: { itemCode: 'GOLD' } });`);
    expect([...ornek.matchAll(DESENLER[0])].map(m => m[1])).toContain('GOLD');
    // ...ve YORUMU görmüyor (aksi hâlde belge, kanıt sanılırdı):
    expect(koduAyikla(`// where: { itemCode: 'HAYALET' }`)).not.toMatch(/HAYALET/);

    // Ve tarama gerçekten bir şey buldu — boş küme üzerinde her iddia doğrudur.
    expect(kaynaktakiSabitler().length).toBeGreaterThanOrEqual(4);
  });

  it('🔴 KAYNAKTAKİ HER SABİT, KALKANIN LİSTESİNDE OLMALI', () => {
    const liste = new Set<string>(TESLIM_SABIT_ITEM_KODLARI);
    const eksik = [
      ...new Set(
        kaynaktakiSabitler()
          .filter(x => !liste.has(x.kod))
          .map(x => `${x.kod} (${x.dosya})`),
      ),
    ];
    expect({
      listedeOlmayan: eksik,
      neden:
        'Teslim yolu bu kodu KODDA sabit adla arıyor ama kalkan onu denetlemiyor. ' +
        'Prod\'da kaybolursa satın alma TAMAMLANIR, teslim 500 ile patlar. ' +
        'Kodu TESLIM_SABIT_ITEM_KODLARI listesine ekle.',
    }).toMatchObject({ listedeOlmayan: [] });
  });

  it('LİSTEDE ÖLÜ KOD YOK — her sabit kaynakta GERÇEKTEN aranıyor', () => {
    // Ters yön: liste şişerse kalkan var olmayan bir şeyi denetler ve
    // bir gün "eksik" diye yanlış alarm verir.
    const kaynakta = new Set(kaynaktakiSabitler().map(x => x.kod));
    const olu = TESLIM_SABIT_ITEM_KODLARI.filter(k => !kaynakta.has(k));
    expect({
      kaynaktaAranmayan: olu,
      neden: 'Liste kaynağın gerisinde ya da ilerisinde — ikisi de listeyi yalancı yapar.',
    }).toMatchObject({ kaynaktaAranmayan: [] });
  });

  it('KALKAN bu sabitleri GERÇEKTEN sorguluyor — liste bir kenarda durmuyor', () => {
    const guard = koduAyikla(
      fs.readFileSync(path.join(process.cwd(), 'src/features/purchase/storefront-guard.ts'), 'utf-8'),
    );
    expect(guard).toMatch(/TESLIM_SABIT_ITEM_KODLARI/);
    // Sorgu gerçekten Item tablosuna gidiyor mu?
    expect(guard).toMatch(/itemCode:\s*\{\s*in:\s*\[\.\.\.TESLIM_SABIT_ITEM_KODLARI\]/);
    // Ve ihlal üretiyor mu — hesaplayıp atmak, denetlememektir.
    expect(guard).toMatch(/surface:\s*'teslimSabiti'/);
    expect(guard).toMatch(/kind:\s*'TESLİM_EDİLEMEZ'/);
  });
});
