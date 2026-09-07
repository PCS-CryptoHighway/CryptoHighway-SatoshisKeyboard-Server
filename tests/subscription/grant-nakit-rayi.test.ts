/**
 * ABONELİK GRANT'I NAKİT RAYIDIR — nakit → Gold aklaması (PK-doktrin-09)
 *
 * ═══ KAPATILAN KUSUR ═══════════════════════════════════════════════════════
 * `grantTierRewards` beş kalem veriyor (GOLD · boost/copy parşömeni ·
 * teçhizat · master) ve **beşi de `origin` geçmiyordu** ⇒ hepsi varsayılan
 * `'EARNED'` ile doğuyordu. Oysa abonelik GERÇEK PARAYLA alınır.
 *
 * Satış kapısı (`store.item.service.ts`) kuralı kendi yorumunda yazıyor:
 *   *"Gold'a çevrilebilseydi, oyun içi para gerçek paraya BAĞLANIRDI: kimse
 *    Gold satın almak zorunda kalmaz, herkes paketten alıp pazarda bozdurur."*
 *   *"⚠ AYRIM SINIFTA DEĞİL, O KOPYANIN GELİŞİNDE."*
 *
 * ⇒ Ray AÇIKTI: Ultimate al → Tier-4 teçhizat + master + parşömen gelir →
 * pazarda Gold'a bozdur. **NAKİT → GOLD.** Kapı (`origin === 'PURCHASE'`)
 * vardı ve bu yol onu HİÇ tetiklemiyordu — *bir kapının VARLIĞI kapsamı
 * değildir* ([[feedback_arac_kapsami]]).
 *
 * ═══ GOLD BİLEREK DIŞARIDA ═════════════════════════════════════════════════
 * `store.item.service.ts:37` GOLD'un listelenmesini ZATEN mutlak yasaklıyor,
 * yani ray oradan geçmiyor. Kullanıcının TEK GOLD satırını kalıcı `PURCHASE`
 * damgalamak hiçbir rayı kapatmadan ileride okunacak bir alanı kirletirdi.
 * **Kapsamı gereğinden geniş tutmak da bir kusurdur** — bu test o sınırı da
 * çiviler: GOLD çağrısı `PURCHASE` geçerse KIRMIZI yanar.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const KAYNAK = resolve(
  __dirname,
  '../../src/features/subscription/grant/subscription-grant.service.ts',
);

/** Yorumları ayıklar — bu dosyanın YORUMLARI kuralı ANLATIYOR ve `'PURCHASE'`
 *  jetonunu alıntılıyor; ham metin taraması onları kod sanardı
 *  ([[feedback_yorum_kodu_taklit_eder]]). */
function yorumsuz(metin: string): string {
  return metin
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .split('\n')
    .filter(l => !l.trim().startsWith('//'))
    .join('\n');
}

/** `addUserItemByCode(...)` çağrılarını (çok satırlı dâhil) döndürür. */
function cagrilar(govde: string): string[] {
  const out: string[] = [];
  const re = /addUserItemByCode\s*\(/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(govde))) {
    let derinlik = 0;
    let i = m.index + m[0].length - 1;
    for (; i < govde.length; i++) {
      if (govde[i] === '(') derinlik++;
      else if (govde[i] === ')') {
        derinlik--;
        if (derinlik === 0) break;
      }
    }
    out.push(govde.slice(m.index, i + 1).replace(/\s+/g, ' '));
  }
  return out;
}

describe('Abonelik grant\'ı NAKİT rayıdır — nakit→Gold aklaması kapalı', () => {
  const govde = yorumsuz(readFileSync(KAYNAK, 'utf8'));
  const hepsi = cagrilar(govde);

  it('VAKUM: yorum ayıklayıcı gerçekten ayıklıyor', () => {
    // Bu dosyanın yorumları `'PURCHASE'` jetonunu ALINTILIYOR. Ayıklayıcı
    // çalışmazsa aşağıdaki iddialar yorumdan beslenir ve kapı KÖR olur.
    expect(yorumsuz("// addUserItemByCode(tx, u, 'X', 1, 0, 'PURCHASE');\nconst a = 1;"))
      .not.toMatch(/addUserItemByCode/);
    expect(yorumsuz("/* 'PURCHASE' */ const b = 2;")).not.toMatch(/PURCHASE/);
  });

  it('VAKUM: grant yolunda BEŞ çağrı bulunur (0 çağrı bir başarı değil KÖRLÜKTÜR)', () => {
    expect(hepsi.length).toBe(5);
  });

  it('🔴 SATILABİLİR üç sınıf NAKİT damgası taşır (parşömen · teçhizat · master)', () => {
    const satilabilir = hepsi.filter(c => !c.includes("'GOLD'"));
    expect(satilabilir).toHaveLength(4); // 2 parşömen + teçhizat + master
    const damgasiz = satilabilir.filter(c => !c.includes("'PURCHASE'"));
    // Damgasız kalan varsa ADIYLA görünsün — "4 bekleniyordu 3 geldi" teşhis vermez.
    expect(damgasiz).toEqual([]);
  });

  it('🔴 GOLD nakit damgası ALMAZ — kapsam gereğinden geniş tutulamaz', () => {
    // `store.item.service.ts:37` GOLD'u zaten mutlak yasaklıyor; damgalamak
    // hiçbir rayı kapatmadan kullanıcının TEK GOLD satırını kalıcı kirletirdi.
    const gold = hepsi.filter(c => c.includes("'GOLD'"));
    expect(gold).toHaveLength(1);
    expect(gold[0]).not.toMatch(/PURCHASE/);
  });

  it('SATIŞ KAPISI hâlâ ayakta — `origin === \'PURCHASE\'` reddi yerinde', () => {
    // Damga ancak kapı onu okuyorsa işe yarar. Kapı kalkarsa damga süs olur.
    const kapi = yorumsuz(
      readFileSync(
        resolve(__dirname, '../../src/features/store/item/store.item.service.ts'),
        'utf8',
      ),
    );
    expect(kapi).toMatch(/origin\s*===\s*'PURCHASE'/);
    expect(kapi).toMatch(/PURCHASED_ITEM_NOT_TRADABLE/);
  });

  it('TRANSFER KAPISI da ayakta — hediye yoluyla aklama kapalı', () => {
    const transfer = yorumsuz(
      readFileSync(
        resolve(__dirname, '../../src/features/user/item/user.item.service.ts'),
        'utf8',
      ),
    );
    expect(transfer).toMatch(/seller\.origin\s*===\s*'PURCHASE'/);
  });
});
