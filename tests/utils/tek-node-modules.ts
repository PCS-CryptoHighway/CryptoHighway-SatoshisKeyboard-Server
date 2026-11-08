/**
 * TEK node_modules KİLİDİ (X72, 2026-11-08)
 *
 * Olay: `Server/node_modules/node_modules` adında bir bağlantı doğdu (11-07 02:46,
 * sebep ölçülemedi) ve `cp -cR` ile her worktree kopyasına geçti. Ana Server'da
 * bağlantı kendi `node_modules`ına döner, zararsızdır. Kopyada ise ANA Server'ın
 * `node_modules`ına gider.
 *
 * Node, adı `node_modules` olan klasörün altında yeniden `node_modules` aramaz;
 * jest arar. Üretilmiş Prisma istemcisi (`node_modules/.prisma/client`)
 * `@prisma/client/runtime/library.js`i jest altında o bağlantıdan, yani BAŞKA
 * ağaçtan yükler. Kodun içe aktardığı `PrismaClientKnownRequestError` ile
 * istemcinin fırlattığı sınıf ayrı olur; `instanceof` tutmaz. P2002 idempotent
 * yola (`user.service` · `utils/problems`) girmez, 500 döner (sk-cuzdan-paket P4).
 *
 * Kilit: iç içe bağlantı varsa gerçek yolu bu ağacın `node_modules`ı olmak
 * zorunda. Değilse koşu hiç başlamaz — kırmızı, açık mesajla.
 */
import * as fs from 'fs';
import * as path from 'path';

export function tekNodeModules(kok: string): void {
  const nm = path.join(kok, 'node_modules');
  const ic = path.join(nm, 'node_modules');
  let st: fs.Stats;
  try {
    st = fs.lstatSync(ic);
  } catch {
    return; // iç içe giriş yok
  }
  const hedef = st.isSymbolicLink() ? fs.realpathSync(ic) : ic;
  const kendi = fs.realpathSync(nm);
  if (hedef === kendi) return; // kendine dönen bağlantı: aynı modüller
  throw new Error(
    `🔴 TEK node_modules KİLİDİ: ${ic} → ${hedef} başka bir ağaç. jest Prisma runtime'ını ` +
      'oradan yükler; `instanceof PrismaClientKnownRequestError` tutmaz, P2002 500 olur. ' +
      'Kopyadaki bu girişi sil (`rm node_modules/node_modules`) ve yeniden koş. Test durduruldu.',
  );
}
