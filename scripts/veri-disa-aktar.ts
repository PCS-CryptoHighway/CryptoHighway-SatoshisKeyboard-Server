/**
 * VERİ TAŞINABİLİRLİĞİ — OPERATÖR YOLU (GDPR m.20 / KVKK m.11 · 18.4 · 2026-09-07)
 *
 *   sunucuda:  set -a && . ./.env && set +a && \
 *              npx tsx scripts/veri-disa-aktar.ts --uid <id> --cikti /tmp/dsar-<bilet>.json
 *   e-posta ile: --email <adres>  (kimlik e-postadan çözülür; e-posta LOGA YAZILMAZ)
 *
 * ═══ NEDEN VAR ═══════════════════════════════════════════════════════════
 * `data-export.service.ts` 08-29'da indi ve KAPSAMI şemadan türetiyor — ama
 * tek bir çağıranı vardı: `GET /users/me/export`, yani **oyuncunun kendi
 * jetonu**. Gizlilik Politikası §10 ise her hak talebini şuraya yönlendiriyor:
 *   *"To exercise any of these rights, contact us at <destek>"*
 * ⇒ Talep e-postayla geldiğinde onu karşılayacak hiçbir alet YOKTU. Cevap
 * elle yazılmış SQL olurdu — servisin kendi başlığının *"olmasın"* dediği şey.
 *
 * Bu betik o yarıyı kapatır. **Kural TEK yerde**: kapsam/maskeleme/tavan
 * yeniden yazılmaz, `exportUserData` çağrılır. İkinci bir uygulama, ilkinin
 * sessizce daralmasına izin verirdi ([[feedback_hatirlamak_mekanizma_degil]]).
 *
 * ═══ ÜÇ KURAL ════════════════════════════════════════════════════════════
 * 1. **SALT-OKUR.** Hiçbir satır yazmaz/siler/günceller.
 * 2. **SESSİZ VARSAYILAN YOK.** Çıktı yolu ZORUNLU: kişisel veri kimsenin
 *    beklemediği bir yere düşmez. İçerik stdout'a BASILMAZ (terminal
 *    geçmişi/log = ikinci bir kopya).
 * 3. **BOŞ SONUÇ BİR CEVAP DEĞİLDİR.** Kullanıcı bulunamazsa `exit 1`;
 *    tavana değilmişse çıktı "TAM DEĞİL" diye BAĞIRIR (sessiz kesme,
 *    "hepsi bu" ile "gerisi kesildi"yi aynı şekle sokar).
 */
import { writeFileSync } from 'fs';
import prisma from '../src/core/config/db';
import logger from '../src/core/config/logger';
import { exportUserData, EXPORT_SATIR_TAVANI } from '../src/features/user/data-export.service';

function arg(ad: string): string | undefined {
  const i = process.argv.indexOf(`--${ad}`);
  return i >= 0 ? process.argv[i + 1] : undefined;
}

async function main(): Promise<void> {
  const uidArg = arg('uid');
  const emailArg = arg('email');
  const cikti = arg('cikti');

  // KURAL 2 — sessiz varsayılan yok. Eksik girdi bir HATA, bir varsayım değil.
  if (!cikti) {
    console.error('KULLANIM: --cikti <dosya.json> ZORUNLU (kişisel veri rastgele bir yere yazılmaz)');
    process.exit(2);
  }
  if (!uidArg && !emailArg) {
    console.error('KULLANIM: --uid <id> ya da --email <adres> gerekli');
    process.exit(2);
  }

  let userId = uidArg;
  if (!userId && emailArg) {
    const u = await prisma.user.findUnique({ where: { email: emailArg }, select: { id: true } });
    if (!u) {
      // E-POSTA BASILMAZ — yalnız sonucun kendisi.
      console.error('BULUNAMADI: bu e-postayla eşleşen hesap yok. (Talep sahibi başka bir adresle kayıtlı olabilir.)');
      process.exit(1);
    }
    userId = u.id;
  }

  const veri = await exportUserData(userId as string);

  // KURAL 3 — vakum: hesap satırı yoksa dosya yazmayız; boş JSON bir cevap değildir.
  if (!veri.hesap) {
    console.error(`BULUNAMADI: ${userId} için hesap satırı yok — dosya YAZILMADI.`);
    process.exit(1);
  }

  writeFileSync(cikti, JSON.stringify(veri, null, 2), 'utf8');

  // AUDIT — kim, kime, ne zaman. E-posta YAZILMAZ; hesap kimliği yeter.
  logger.info('user.export.operator', {
    userId,
    kaynak: 'operator',
    kapsananModel: veri.kapsananModel,
    doluTablo: Object.keys(veri.tablolar).length,
    kesilen: veri.kesilen.length,
  });

  const satirToplam = Object.values(veri.tablolar).reduce((n, r) => n + r.length, 0);
  console.log(`DIŞA AKTARILDI → ${cikti}`);
  console.log(`  hesap: ${userId}`);
  console.log(
    `  kapsanan model: ${veri.kapsananModel} · dolu tablo: ${Object.keys(veri.tablolar).length} · satır: ${satirToplam}`,
  );
  if (veri.kesilen.length > 0) {
    // KURAL 3 — kesme GÖRÜNÜR olur; operatör "hepsi bu" diyemesin.
    console.log(`  🔴 TAM DEĞİL — tavana (${EXPORT_SATIR_TAVANI}) değen model: ${veri.kesilen.join(', ')}`);
    console.log('     Talep sahibine "tam kopya" denmez; kalan için ayrı çekim gerekir.');
  } else {
    console.log('  ✅ kesme yok — kopya TAM.');
  }
  console.log('  ⚠ Bu dosya kişisel veri taşır: teslimden sonra silinir, paylaşılan kanala BIRAKILMAZ.');
}

main()
  .catch(e => {
    console.error('ARIZA:', e instanceof Error ? e.message : e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
