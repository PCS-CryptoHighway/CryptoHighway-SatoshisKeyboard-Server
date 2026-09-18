// SEZON ↔ BİLET — SALT OKUR (2026-09-18 · 21.298). Hiçbir satır YAZMAZ, secret basmaz.
//
// NEDEN: simülatörde paket rafında "Premium (Season 2)" VE "Premium (Season 3)" biletleri
// AYNI ANDA satılabilir göründü. Vitrin kalkanı (storefront-guard) yalnız TEK yönü
// soruyor — "ACTIVE sezonun bileti rafta mı" (C1.5) — ters yönü sormuyor: "rafta AÇIK
// duran bir bilet, bitmiş ya da henüz başlamamış bir sezona mı ait". Üstelik sezon
// numarası ile bilet anahtarının numarası KAYMIŞ olabilir (bind-season-3-premium.ts:
// "Sezon 2 … premiumPackKey season_3__premium_pass"). Bu betik ikisini yan yana basar.
//
// Koşum (Mac'ten): ssh -i ~/.ssh/cryptohighway-server.pem ubuntu@api.cryptohighway.app \
//   'cd /home/ubuntu/CryptoHighwayServer && node -' < tools/prod-yaz/sezon-bilet-oku.js
const prisma = require('/home/ubuntu/CryptoHighwayServer/dist/core/config/db').default;
(async () => {
  const simdi = new Date();
  const sezonlar = await prisma.seasonDefinition.findMany({
    select: { code: true, title: true, status: true, active: true, startsAt: true, endsAt: true, premiumPackKey: true },
    orderBy: { startsAt: 'asc' },
  });
  const biletler = await prisma.packDefinition.findMany({
    where: { key: { endsWith: '__premium_pass' } },
    select: { key: true, name: true, active: true, appleProductId: true },
  });
  console.log('ŞİMDİ', simdi.toISOString());
  for (const s of sezonlar) {
    const canli = s.startsAt <= simdi && (!s.endsAt || s.endsAt > simdi);
    console.log('SEZON', JSON.stringify({
      code: s.code, title: s.title, status: s.status, active: s.active,
      startsAt: s.startsAt, endsAt: s.endsAt, takvimdeCanli: canli, bilet: s.premiumPackKey,
    }));
  }
  for (const b of biletler) {
    const sahip = sezonlar.filter(s => s.premiumPackKey === b.key);
    const sahipCanli = sahip.some(s => s.status === 'ACTIVE');
    console.log('BİLET', JSON.stringify({
      key: b.key, adi: b.name, rafta: b.active,
      sahipSezonlar: sahip.map(s => `${s.code}:${s.status}`),
      // 🔴 aranan hâl: rafta açık AMA sahibi hiçbir sezon ACTIVE değil
      yetimSatis: b.active && !sahipCanli,
    }));
  }
  await prisma.$disconnect();
  process.exit(0);
})().catch(e => { console.error('HATA', String(e).slice(0, 300)); process.exit(1); });
