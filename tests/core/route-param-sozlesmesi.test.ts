import fs from 'fs';
import path from 'path';

/**
 * 🔴 CONTROLLER'IN OKUDUĞU PARAM, ROTANIN TANIMLADIĞI PARAM OLMALIDIR
 *
 * Rapor 08 §7 tek bir örnek veriyordu (`role.controller.ts:100,144`).
 * Kapsamı ELLE yazmak yerine DESENDEN türetildi
 * ([[feedback_hatirlamak_mekanizma_degil]]: kusur ikinci kez doğduysa ilk
 * çözüm bir YORUMDU) — ve tarama **ikinci bir kalem** buldu.
 *
 * ═══ KUSUR SINIFI ═══════════════════════════════════════════════════════
 *   route      :  router.post('/:id/permissions', ...)
 *   controller :  const { roleId } = req.params;      ← DAİMA undefined
 *   şema       :  roleId zorunlu                       ← her çağrıda patlar
 *
 * Sonuç: **kalıcı bozuk bir uç**, ve SESSİZ — `req.params` TypeScript'te
 * `Record<string, string>` olduğu için derleyici hiçbir şey demez. Yalnız
 * bir test ya da gerçek bir çağrı gösterir.
 *
 * ⚠ Ve "bugün ulaşılamaz" bir mazeret DEĞİL: mount edildiği gün ilk çağrıda
 * patlar ve sebep o satırda aranmaz.
 */
describe('ROTA ↔ CONTROLLER param sözleşmesi', () => {
  const KOK = path.resolve(__dirname, '..', '..', 'src/features');

  /** Yorumlar atılır — yorumdaki `req.params.x` alıntısı kusur değildir. */
  const yorumsuz = (metin: string): string =>
    metin
      .split('\n')
      .filter(s => {
        const t = s.trim();
        return !t.startsWith('//') && !t.startsWith('*') && !t.startsWith('/*');
      })
      .join('\n');

  const dosyalariTara = (dizin: string, sonek: string): string[] => {
    const cikti: string[] = [];
    for (const ad of fs.readdirSync(dizin)) {
      const tam = path.join(dizin, ad);
      if (fs.statSync(tam).isDirectory()) cikti.push(...dosyalariTara(tam, sonek));
      else if (ad.endsWith(sonek)) cikti.push(tam);
    }
    return cikti;
  };

  const ciftler = dosyalariTara(KOK, '.route.ts')
    .map(r => ({ route: r, ctrl: r.replace('.route.ts', '.controller.ts') }))
    .filter(c => fs.existsSync(c.ctrl));

  it('🔴 VAKUM — gerçekten route/controller çifti bulundu', () => {
    // Boş küme hüküm veremez: tarama çökmüşse `forEach` sessizce geçerdi.
    expect(ciftler.length).toBeGreaterThan(15);
  });

  /**
   * ⚠ BİLİNEN VE GEREKÇELİ İSTİSNA — daraltılmış, kapı DEĞİL.
   * `user.item.controller.ts` `getUserItemByIdHandler` `userItemId` okuyor
   * ama o handler HİÇBİR rotaya bağlı değil (Rapor 08 §7: ölü export).
   * Ölü kod silinmez, MÜHÜRLENİR ([[feedback_transform_dont_delete]]) —
   * ama listeye alınır ki sessizce büyümesin.
   */
  const MUAF: Record<string, string[]> = {
    'user/item/user.item.route.ts': ['userItemId'],
  };

  it('🔴 HER OKUNAN PARAM ROTADA TANIMLI — yoksa uç KALICI BOZUK', () => {
    const ihlaller: string[] = [];

    for (const { route, ctrl } of ciftler) {
      const routeMetin = yorumsuz(fs.readFileSync(route, 'utf-8'));
      const ctrlMetin = yorumsuz(fs.readFileSync(ctrl, 'utf-8'));

      // Rotanın TANIMLADIĞI paramların HEPSİ.
      // ⚠ Desen açgözlü olmamalı: `'/:userId/:title'` İKİSİNİ de vermeli.
      // İlk yazımda yalnız sonuncu yakalanıyordu ve YANLIŞ ALARM üretti.
      const tanimli = new Set(
        [...routeMetin.matchAll(/\/:([A-Za-z_][A-Za-z0-9_]*)/g)].map(m => m[1]),
      );

      // 🪞 `mergeParams: true` OLAN ROUTER ÜST ROTANIN PARAMLARINI DEVRALIR
      // — ve nöbet bunu bilmezse YANLIŞ SUÇLAR (bir kez öyle oldu:
      // `user.item.controller` `id` okuyor, onu üst mount `/:id/items`
      // veriyor). Nöbet gevşetilmedi; ÖLÇÜMÜ genişletildi.
      //
      // Üst mount, bu router'ı IMPORT EDEN dosyada `router.use('/:x/...',
      // <router>)` biçiminde yaşar. Onu bulup paramlarını ekliyoruz.
      if (/Router\(\s*\{[^}]*mergeParams:\s*true/.test(routeMetin)) {
        const dosyaAdi = path.basename(route, '.ts'); // "user.item.route"
        for (const aday of dosyalariTara(KOK, '.route.ts')) {
          if (aday === route) continue;
          const adayMetin = yorumsuz(fs.readFileSync(aday, 'utf-8'));
          // Bu router'ı import ediyor mu (dosya adıyla) ve `use` ile mi bağlıyor?
          if (!adayMetin.includes(dosyaAdi)) continue;
          for (const m of adayMetin.matchAll(/router\.use\(\s*['"`]([^'"`]+)['"`]/g)) {
            for (const p of m[1].matchAll(/:([A-Za-z_][A-Za-z0-9_]*)/g)) {
              tanimli.add(p[1]);
            }
          }
        }
      }

      // Controller'ın OKUDUĞU paramlar — iki yazım biçimi de.
      const okunan = new Set<string>(
        [...ctrlMetin.matchAll(/req\.params\.([A-Za-z_][A-Za-z0-9_]*)/g)].map(m => m[1]),
      );
      for (const blok of ctrlMetin.matchAll(/const\s*\{([^}]*)\}\s*=\s*req\.params/g)) {
        for (const parca of blok[1].split(',')) {
          // `{ id: roleId }` biçiminde SOLDAKİ ad okunur — sağdaki takma addır.
          const ad = parca.split(':')[0].trim();
          if (ad) okunan.add(ad);
        }
      }

      const goreliRoute = path.relative(KOK, route);
      const muaf = new Set(MUAF[goreliRoute] ?? []);
      for (const p of okunan) {
        if (!tanimli.has(p) && !muaf.has(p)) {
          ihlaller.push(`${goreliRoute}: controller "${p}" okuyor, rota tanımlamıyor (tanımlı: ${[...tanimli].join(', ') || 'YOK'})`);
        }
      }
    }

    expect(ihlaller).toEqual([]);
  });

  /**
   * 🔒 MUAFİYET LİSTESİ BÜYÜYEMEZ — cırcır.
   * Bir istisna eklemek kolaydır; kolay olması onu doğru yapmaz. Liste
   * yalnız KÜÇÜLEBİLİR ([[feedback_muhur_kapsami_tiptir]]: muafiyet TİPE
   * değil kaleme verilir).
   */
  it('🔒 MUAFİYET CIRCIRI — istisna sayısı ARTAMAZ', () => {
    const toplam = Object.values(MUAF).reduce((a, b) => a + b.length, 0);
    expect(toplam).toBeLessThanOrEqual(1);
  });
});
