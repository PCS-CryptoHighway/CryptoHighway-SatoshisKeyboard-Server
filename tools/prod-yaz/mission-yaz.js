// SİNYAL KORPUSU — CANLIYA YAZAR. Reader onayı T23 (2026-09-11): "3 kalem için yaz … her şeyi onayladım".
// Kaynak: scripts/uret-mission-korpusu.ts `yaz()` (385-420) BİREBİR AYNASI — prod'da tsx/tsc YASAK olduğu
// için dist modülleriyle koşan port. Girdi: yerelde `--cikti` ile üretilmiş kuru JSON (42 satır + TR), bu
// dosyanın BAŞINA `const KORPUS = {...};` olarak eklenir (tools/prod-yaz/mission-yaz-birlestir.py).
// Kimlikler deterministik (uuidv5, KORPUS_NAMESPACE) → idempotent upsert; ikinci koşu no-op.
// Argüman: KURU (varsayılan) yalnız sayar; YAZ ile yazar.
// KORPUS iki yoldan gelebilir:
//   (a) betiğin başına gömülü `const KORPUS = {...}` (mission-yaz-birlestir.py),
//   (b) argümanla verilen JSON DOSYA YOLU — `node - YAZ /home/ubuntu/tmp/mission-korpus.json`.
//   (b) tercih edilir: betik depoda gözden geçirilmiş hâliyle kalır, veri ayrı dosyayla taşınır
//   (83 KB'lık tek parça gövde hem okunamaz hem de operasyon kapılarında haklı olarak durdurulur).
/* global KORPUS */
const fs = require('fs');
const prisma = require('/home/ubuntu/CryptoHighwayServer/dist/core/config/db').default;
// uuid ≥7 `v5` adlı dışa aktarım; eski sürümde `uuid/v5`. Yerelde 11.1.0 ile 42/42 kimlik doğrulandı.
const uuidMod = require('uuid');
const uuidv5 = uuidMod.v5 || require('uuid/v5');
const YAZ = process.argv.includes('YAZ');
const KORPUS_NAMESPACE = uuidv5('cryptohighway.mission.korpus', uuidv5.DNS);
const varlikKimligi = (missionId, symbol) => uuidv5(`${missionId}|${symbol}`, KORPUS_NAMESPACE);
const satirKimligi = (mercek, sepet) => uuidv5(`korpus|${mercek}|${sepet}`, KORPUS_NAMESPACE);

const korpusYolu = process.argv.find(a => a.endsWith('.json'));
const korpus = typeof KORPUS !== 'undefined' ? KORPUS
  : korpusYolu ? JSON.parse(fs.readFileSync(korpusYolu, 'utf8'))
  : (() => { throw new Error('KORPUS yok: ne gömülü ne de .json yolu verildi'); })();

(async () => {
  const satirlar = korpus.satirlar;
  // Kimlik doğrulaması: JSON'daki id, aynı türetmeyle burada da çıkmalı (port sapmışsa YAZMAZ).
  for (const s of satirlar) {
    if (satirKimligi(s.mercek, s.sepet) !== s.id) throw new Error(`kimlik sapması: ${s.mercek}|${s.sepet}`);
  }
  const oku = async () => ({
    mission: await prisma.mission.count(),
    korpusMission: await prisma.mission.count({ where: { id: { in: satirlar.map(s => s.id) } } }),
    trCeviri: await prisma.contentTranslation.count({ where: { entityType: 'MISSION', locale: 'tr' } }),
    guncel: (await prisma.mission.findFirst({ orderBy: { createdAt: 'desc' }, select: { id: true, createdAt: true } })),
  });
  console.log('ÖNCE', JSON.stringify(await oku()));
  console.log('KORPUS', JSON.stringify({ satir: satirlar.length, uretildi: korpus.uretildi, kaynak: korpus.kaynak, guncelSinyal: korpus.kurallar.guncelSinyal }));
  if (!YAZ) { console.log('KURU — yazılmadı'); await prisma.$disconnect(); process.exit(0); }

  let n = 0;
  for (const s of satirlar) {
    const { assets, truePositionLabel, warningLabel, executeRules, ...alanlar } = s.komut;
    const veri = {
      ...alanlar,
      truePositionLabel: truePositionLabel ?? null,
      warningLabel: warningLabel ?? null,
      executeRules,
    };
    await prisma.$transaction(async tx => {
      await tx.mission.upsert({
        where: { id: s.id },
        create: { id: s.id, createdAt: new Date(s.createdAt), ...veri },
        update: veri,
      });
      const idler = [];
      for (const a of assets) {
        const id = varlikKimligi(s.id, a.symbol);
        idler.push(id);
        await tx.missionAsset.upsert({
          where: { id },
          create: { id, missionId: s.id, symbol: a.symbol, percentage: a.percentage },
          update: { symbol: a.symbol, percentage: a.percentage },
        });
      }
      await tx.missionAsset.deleteMany({ where: { missionId: s.id, id: { notIn: idler } } });
      for (const [field, value] of [['description', s.tr.description], ['reasoning', s.tr.reasoning]]) {
        await tx.contentTranslation.upsert({
          where: { entityType_entityId_locale_field: { entityType: 'MISSION', entityId: s.id, locale: 'tr', field } },
          create: { entityType: 'MISSION', entityId: s.id, locale: 'tr', field, value },
          update: { value },
        });
      }
    });
    n++;
  }
  console.log('YAZILDI', n);
  console.log('SONRA', JSON.stringify(await oku()));
  await prisma.$disconnect();
  process.exit(0);
})().catch(e => { console.error('HATA', String(e && e.message ? e.message : e).slice(0, 400)); process.exit(1); });
