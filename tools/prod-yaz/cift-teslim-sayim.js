// ÇİFT TESLİM SAYIMI — SALT OKUR (2026-09-19 · 21.300'ün geçmiş borcu). Hiçbir satır YAZMAZ.
//
// 21.300 kuralı: tek seferlik PAKETİ Apple yeniden "sattığında" para almaz, AYNI
// originalTransactionId ile yeni bir işlem döndürür; sunucu bunu yeni alım sanıp HAKKI
// YENİDEN VERİYORDU. Kural 2026-09-18'de kapandı. Soru: o güne kadar kaç kez oldu?
//
// Ölçüt (kuralın kendisi): aynı (oyuncu, sağlayıcı, ilk işlem) için birden fazla
// COMPLETED PACK satırı. Kimlikler KISALTILIR; sandbox/canlı AYRI sayılır.
// ⚠ Vakum koruması: incelenen satır sayısı DAİMA basılır — "0 çift" ile "hiç satır
// okunmadı" aynı çıktı olamaz (öncülü tek-seferlik-oku.js boş pencerede SUSUYORDU).
//
// Koşum: ssh … 'cd /home/ubuntu/CryptoHighwayServer && node -' < tools/prod-yaz/cift-teslim-sayim.js
const prisma = require('/home/ubuntu/CryptoHighwayServer/dist/core/config/db').default;
const kisalt = s => (s ? String(s).slice(0, 8) : null);
(async () => {
  const satirlar = await prisma.purchase.findMany({
    where: { type: 'PACK', status: 'COMPLETED' },
    select: {
      userId: true, provider: true, originalTransactionId: true, transactionId: true,
      isTest: true, createdAt: true, pack: { select: { key: true } },
    },
    orderBy: { createdAt: 'asc' },
  });
  console.log('İNCELENEN COMPLETED PACK SATIRI', satirlar.length);
  const ilkIslemsiz = satirlar.filter(s => !s.originalTransactionId).length;
  console.log('ilk işlemi BOŞ olan (ölçüte giremez)', ilkIslemsiz);

  const gruplar = new Map();
  for (const s of satirlar) {
    if (!s.originalTransactionId) continue;
    const k = `${s.userId}|${s.provider}|${s.originalTransactionId}`;
    if (!gruplar.has(k)) gruplar.set(k, []);
    gruplar.get(k).push(s);
  }
  const ciftler = [...gruplar.values()].filter(g => g.length > 1);
  const ozet = { canli: 0, sandbox: 0, bilinmiyor: 0 };
  let fazlaTeslim = 0;
  for (const g of ciftler) {
    fazlaTeslim += g.length - 1;
    const t = g[0].isTest;
    ozet[t === true ? 'sandbox' : t === false ? 'canli' : 'bilinmiyor'] += 1;
    console.log('  ÇİFT', JSON.stringify({
      oyuncu: kisalt(g[0].userId), paket: g[0].pack?.key ?? null, adet: g.length,
      sandbox: t, ilk: kisalt(g[0].originalTransactionId),
      tarihler: g.map(x => x.createdAt.toISOString().slice(0, 16)),
    }));
  }
  console.log('ÇİFT GRUP', ciftler.length, '· FAZLA TESLİM', fazlaTeslim, '·', JSON.stringify(ozet));
  await prisma.$disconnect();
  process.exit(0);
})().catch(e => { console.error('HATA', String(e).slice(0, 300)); process.exit(1); });
