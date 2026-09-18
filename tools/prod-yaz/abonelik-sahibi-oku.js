// ABONELİK SAHİPLİĞİ — SALT OKUR (2026-09-18). Hiçbir satır YAZMAZ; kimlikler KISALTILIR.
//
// NEDEN: Reader TestFlight'ta Premium ve Ultimate aldı; Apple ödemeyi aldı, sunucu
// `subscription.purchase.ownedByOther` ile 409 verdi. Apple aboneliği OYUN hesabına değil
// APPLE KİMLİĞİNE bağlar ve gruptaki yükseltme AYNI originalTransactionId ile sürer.
// Soru: bu kullanıcının son abonelik denemelerinin ilk işlemi HANGİ oyun hesabına bağlı,
// o hesap ne zaman doğmuş, e-postası aynı alan adında mı (yalnız alan adı basılır)?
//
// Koşum: ssh … 'cd /home/ubuntu/CryptoHighwayServer && KISI=UN4LPniw node -' < tools/prod-yaz/abonelik-sahibi-oku.js
const prisma = require('/home/ubuntu/CryptoHighwayServer/dist/core/config/db').default;
const kisalt = s => (s ? String(s).slice(0, 8) : null);
const alan = e => (e && e.includes('@') ? '@' + e.split('@')[1] : null);
(async () => {
  const onek = process.env.KISI || '';
  const ben = await prisma.user.findFirst({
    where: { id: { startsWith: onek } },
    select: { id: true, createdAt: true, email: true },
  });
  if (!ben) { console.log('KULLANICI YOK'); process.exit(1); }
  console.log('BEN', JSON.stringify({ id: kisalt(ben.id), dogum: ben.createdAt, alan: alan(ben.email) }));
  const benimAbonelik = await prisma.userSubscription.findMany({
    where: { userId: ben.id },
    select: { status: true, platform: true, expiresAt: true, originalTransactionId: true,
              subscriptionPlan: { select: { name: true, tierLevel: true } }, isTest: true },
  }).catch(e => { console.log('SORGU HATASI', String(e).slice(0, 200)); return []; });
  console.log('BENİM ABONELİK SATIRLARIM', benimAbonelik.length);
  for (const a of benimAbonelik) console.log('  ', JSON.stringify({ plan: (a.subscriptionPlan?.name + (a.isTest ? " [sandbox]" : "")), durum: a.status, bitis: a.expiresAt, ilk: kisalt(a.originalTransactionId) }));
  // Son 3 saatteki abonelik Purchase/olaylarından değil — sahiplik tablosundan: bu kişinin
  // sandbox Apple kimliğiyle ilişkili abonelikler, son 60 günde doğan TÜM UserSubscription'lar
  // içinde başka hesaplara bağlı olanlar (kısaltılmış).
  const tumu = await prisma.userSubscription.findMany({
    where: { platform: 'APPLE', originalTransactionId: { not: null } },
    orderBy: { startsAt: 'desc' },
    take: 40,
    select: { userId: true, status: true, startsAt: true, expiresAt: true, cancelledAt: true, isAutoRenewing: true, latestTransactionId: true, originalTransactionId: true,
              user: { select: { createdAt: true, email: true } }, subscriptionPlan: { select: { name: true, tierLevel: true } }, isTest: true },
  }).catch(e => { console.log('SORGU HATASI', String(e).slice(0, 200)); return []; });
  console.log('SON APPLE ABONELİKLERİ (en yeni 40)');
  for (const a of tumu) {
    console.log('  ', JSON.stringify({
      sahip: kisalt(a.userId), benMiyim: a.userId === ben.id, sahipDogum: a.user?.createdAt,
      sahipAlan: alan(a.user?.email), plan: (a.subscriptionPlan?.name + (a.isTest ? " [sandbox]" : "")), durum: a.status,
      basladi: a.startsAt, bitis: a.expiresAt, iptal: a.cancelledAt, oto: a.isAutoRenewing, sonIslemFarkli: a.latestTransactionId !== a.originalTransactionId, ilk: kisalt(a.originalTransactionId),
    }));
  }
  await prisma.$disconnect();
  process.exit(0);
})().catch(e => { console.error('HATA', String(e).slice(0, 300)); process.exit(1); });
