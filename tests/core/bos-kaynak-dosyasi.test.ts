import fs from 'fs';
import path from 'path';

/**
 * 🔴 D-9 · SIFIR BAYTLIK KAYNAK DOSYASI OLAMAZ
 *
 * Rapor 08 §7: *"`store/sale/` altında 4 dosya 0 baytlık boş."* Ölçüldü —
 * doğruydu, ve dördü de silindi:
 *   `store.sale.controller.ts` · `store.sale.route.ts` ·
 *   `store.sale.rule.ts` · `store/item/store.item.mapper.ts`
 *
 * ═══ NEDEN SİLİNDİ, MÜHÜRLENMEDİ ════════════════════════════════════════
 * [[feedback_transform_dont_delete]] bir KARARI ya da BİLGİYİ korur —
 * *"korunan şey render yolu değil, ÖN KOŞUL."* **Sıfır baytlık bir dosyada
 * korunacak hiçbir şey yoktur:** ne karar, ne gerekçe, ne ön koşul. Yalnız
 * birinin bir gün bir şey yazmayı DÜŞÜNDÜĞÜ kalır — ve o düşünce dosyanın
 * adından okunamaz.
 *
 * ⚠ Silmeden önce ölçüldü: dördünü de **kimse import etmiyordu** ve `tsc`
 * silme sonrası **0** verdi.
 *
 * ═══ VE ASIL ZARAR: SAHTE BİR VAAT ══════════════════════════════════════
 * Boş bir `*.route.ts`, dizini okuyan herkese *"bu modülün bir rotası var"*
 * der. `store/sale/` bir controller, bir route ve bir rule dosyası
 * taşıyordu — üçü de boş. Bir okuyucu (insan ya da ajan) bu modülü
 * "bağlanmış" sanar ve olmayan bir uca karşı iş planlar.
 * Yokluğun kendisi bir iddiadır ([[feedback_yokluk_iddiasi]]).
 */
describe('KAYNAK HİJYENİ · sıfır baytlık dosya yok', () => {
  const KOK = path.resolve(__dirname, '..', '..', 'src');

  const tara = (dizin: string): string[] => {
    const cikti: string[] = [];
    for (const ad of fs.readdirSync(dizin)) {
      const tam = path.join(dizin, ad);
      const st = fs.statSync(tam);
      if (st.isDirectory()) cikti.push(...tara(tam));
      else if (ad.endsWith('.ts')) cikti.push(tam);
    }
    return cikti;
  };

  const dosyalar = tara(KOK);

  it('🔴 VAKUM — tarama gerçekten dosya buldu', () => {
    // Boş küme hüküm veremez: tarama çökmüşse aşağıdaki iddia sessizce geçerdi.
    expect(dosyalar.length).toBeGreaterThan(300);
  });

  it('🔴 HİÇBİR KAYNAK DOSYASI SIFIR BAYT DEĞİL', () => {
    const bos = dosyalar
      .filter(f => fs.statSync(f).size === 0)
      .map(f => path.relative(KOK, f));
    expect(bos).toEqual([]);
  });

  /**
   * 🔒 VE "NEREDEYSE BOŞ" DA SAYILIR: yalnız boşluk/yeni satır taşıyan bir
   * dosya, sıfır baytlıkla aynı yalanı söyler — üstelik `size === 0`
   * kapısından geçer.
   */
  it('🔒 YALNIZ BOŞLUK TAŞIYAN DOSYA DA YOK', () => {
    const bos = dosyalar
      .filter(f => fs.readFileSync(f, 'utf-8').trim().length === 0)
      .map(f => path.relative(KOK, f));
    expect(bos).toEqual([]);
  });
});
