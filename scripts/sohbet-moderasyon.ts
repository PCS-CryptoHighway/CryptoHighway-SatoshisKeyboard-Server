/**
 * SOHBET MODERASYONU — OPERATÖR YOLU (10.4 · App Store 1.2 · 2026-09-07)
 *
 *   listele:  npx tsx scripts/sohbet-moderasyon.ts
 *   gizle:    npx tsx scripts/sohbet-moderasyon.ts --gizle <messageId> --uygula
 *   sustur:   npx tsx scripts/sohbet-moderasyon.ts --sustur <userId> --gun 7 --uygula
 *   affet:    npx tsx scripts/sohbet-moderasyon.ts --sustur <userId> --gun 0 --uygula
 *
 * ═══ NEDEN VAR ═══════════════════════════════════════════════════════════
 * App Store 1.2 (UGC) DÖRT şey ister: filtre · şikâyet · engelleme · ve
 * *"şikâyetler üzerine **24 saat içinde EYLEM**: içeriği kaldır ve
 * kullanıcıyı dışarı at."*
 *
 * İlk üçü 2026-08-27'de aynı migration'da doğdu ve iyi kuruldu. Ama
 * **EYLEM yarısı hiç doğmadı** (ölçüldü 2026-09-07):
 *   · `ChatMessage.hiddenAt` şemada VAR, her okumada filtreleniyor, amacı
 *     yorumda yazılı — ama tüm `src/`te onu YAZAN tek satır YOKTU.
 *   · "kullanıcıyı dışarı at" diye bir mekanizma HİÇ yoktu.
 * ⇒ Şikâyetler `ChatReport`ta birikiyor, üzerine yapılabilecek hiçbir şey
 * bulunmuyordu. Operatörün tek yolu elle SQL'di — ve bir inceleme sorusuna
 * verilecek cevap yoktu.
 *
 * Bu, 18.4'ün (veri taşınabilirliği) aynı sınıfıdır: **yetenek ilan edilmiş,
 * karşılama yolu kurulmamış.**
 *
 * ═══ ÜÇ KURAL ════════════════════════════════════════════════════════════
 * 1. **VARSAYILAN SALT-OKUR.** Yazma `--uygula` ister. Bir moderasyon aleti
 *    yanlışlıkla çalıştırıldığında kimseyi susturmamalıdır.
 * 2. **SİLME YOK, GİZLEME VAR.** Satır kalır: raporun kanıtı ve tekrar eden
 *    kullanıcının geçmişi korunur ([[feedback_transform_dont_delete]]).
 * 3. **CEZA GERİ ALINABİLİR ve KENDİLİĞİNDEN BİTER.** `--gun 0` affeder.
 *    Unutulmuş bir ceza, verilmemiş bir ceza kadar kötüdür.
 *
 * ⚠ PROD YAZIMIDIR: `--uygula` ile koşmak canlı veriyi değiştirir ve güvenlik
 * çiti gereği AÇIK ONAY ister. Listeleme serbesttir (salt-okur).
 */
import prisma from '../src/core/config/db';
import logger from '../src/core/config/logger';
import { hideMessage, muteUser, pendingReports } from '../src/features/chat/chat.service';

function arg(ad: string): string | undefined {
  const i = process.argv.indexOf(`--${ad}`);
  return i >= 0 ? process.argv[i + 1] : undefined;
}
const bayrak = (ad: string): boolean => process.argv.includes(`--${ad}`);

async function main(): Promise<void> {
  const gizleId = arg('gizle');
  const susturId = arg('sustur');
  const gunArg = arg('gun');
  const uygula = bayrak('uygula');

  // ── LİSTELE (varsayılan, SALT-OKUR) ──────────────────────────────────
  if (!gizleId && !susturId) {
    const bekleyen = await pendingReports(200);
    if (bekleyen.length === 0) {
      // ⚠ BOŞ LİSTE BİR CEVAPTIR, BİR ARIZA DEĞİL: şikâyet gelmemiş olabilir.
      // Ama ayırt edilebilir olsun diye toplam da basılır.
      const toplam = await prisma.chatReport.count();
      console.log(`BEKLEYEN ŞİKÂYET YOK. (defterdeki toplam şikâyet: ${toplam})`);
      return;
    }
    console.log(`BEKLEYEN ŞİKÂYET: ${bekleyen.length} mesaj (çok şikâyet alan önce)\n`);
    for (const r of bekleyen) {
      console.log(`  [${r.count}×] mesaj ${r.messageId}  gönderen ${r.senderId}`);
      console.log(`        gövde: ${r.body.slice(0, 120)}`);
      console.log(`        sebepler: ${[...new Set(r.reasons)].join(' · ').slice(0, 160)}`);
    }
    console.log('\n  Gizle:   --gizle <messageId> --uygula');
    console.log('  Sustur:  --sustur <userId> --gun 7 --uygula   (affet: --gun 0)');
    return;
  }

  // ── KURAL 1: yazma KAPILI ────────────────────────────────────────────
  if (!uygula) {
    console.log('KURU KOŞU (hiçbir şey değişmedi). Uygulamak için: --uygula');
    if (gizleId) console.log(`  gizlenecek mesaj: ${gizleId}`);
    if (susturId) console.log(`  susturulacak oyuncu: ${susturId} · gün: ${gunArg ?? '(eksik)'}`);
    return;
  }

  if (gizleId) {
    const degisti = await hideMessage(gizleId);
    logger.info('chat.moderation.hide', { messageId: gizleId, degisti, kaynak: 'operator' });
    console.log(degisti ? `GİZLENDİ: ${gizleId}` : `ZATEN GİZLİYDİ: ${gizleId} (ilk gizleme anı korunur)`);
  }

  if (susturId) {
    const gun = Number(gunArg);
    if (!Number.isFinite(gun) || gun < 0) {
      console.error('KULLANIM: --gun <0 veya pozitif sayı> gerekli (0 = affet)');
      process.exit(2);
    }
    const until = gun === 0 ? null : new Date(Date.now() + gun * 24 * 3600 * 1000);
    await muteUser(susturId, until);
    logger.info('chat.moderation.mute', {
      userId: susturId,
      until: until?.toISOString() ?? null,
      kaynak: 'operator',
    });
    console.log(
      until
        ? `SUSTURULDU: ${susturId} → ${until.toISOString()} (${gun} gün; süre dolunca KENDİLİĞİNDEN açılır)`
        : `AF: ${susturId} → susturma kaldırıldı`,
    );
  }
}

main()
  .catch(e => {
    console.error('ARIZA:', e instanceof Error ? e.message : e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
