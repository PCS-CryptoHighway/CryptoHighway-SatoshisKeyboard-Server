/**
 * §9a-4 · BARTER KİLİDİ KÖR BİR YAZIMDI
 *
 * ═══ KUSUR ══════════════════════════════════════════════════════════════
 * `lockBarter` masayı transaction DIŞINDA okuyup doğruluyor, sonra
 * `prisma.barter.update({ fromLocked: true })` **koşulsuz** yazıyordu.
 * Araya `setItems` girerse:
 *   ① A masayı okur (içerik X) ve doğrular
 *   ② B `setItems` çağırır ⇒ içerik Y, İKİ kilit de düşer
 *   ③ A'nın kör yazımı düşer ⇒ `fromLocked = true` — ama A **Y'yi görmedi**
 *   ④ B kilitler ⇒ takas **Y ile YÜRÜR**
 * Şemanın kendi vaadi (*"içeriğe HER dokunuş İKİ kilidi birden düşürür"*)
 * tam bu pencerede tutmuyordu: kilit, düşürülmesinden SONRA yazılıyordu.
 *
 * ⇒ Satır `FOR UPDATE` ile kilitlenir; doğrulama ve yazım aynı serileşmiş
 *   transaction'da olur. `setItems` de aynı satırı tutar.
 *
 * ⚠ DÜRÜST SINIR (nöbet bunu İDDİA ETMEZ): bu, kilidi **sunucunun okuduğu**
 * içeriğe bağlar; oyuncunun EKRANINDA duran içeriğe değil. Tam bağlama,
 * istemcinin onayladığı içeriğin parmak izini göndermesini ister — bir API
 * sözleşmesi değişikliğidir ve barter'ın iOS yüzeyiyle birlikte iner.
 */
import fs from 'fs';
import path from 'path';

const KAYNAK = fs.readFileSync(
  path.join(__dirname, '../../src/features/barter/barter.service.ts'),
  'utf-8',
);

/** Yorumlar iddiayı taklit etmesin ([[feedback_yokluk_iddiasi]]). */
function govde(baslangicSembolu: string, bitisSembolu?: string): string {
  const bas = KAYNAK.indexOf(baslangicSembolu);
  expect(bas).toBeGreaterThan(-1);
  const son = bitisSembolu ? KAYNAK.indexOf(bitisSembolu, bas) : KAYNAK.length;
  return KAYNAK.slice(bas, son > bas ? son : KAYNAK.length)
    .split('\n')
    .filter(l => !l.trim().startsWith('*') && !l.trim().startsWith('//') && !l.trim().startsWith('/**'))
    .join('\n');
}

describe('§9a-4 · barter kilidi serileşmiş', () => {
  it('🔴 VAKUM KORUMASI: taranan gövdeler GERÇEKTEN bulundu', () => {
    expect(KAYNAK.length).toBeGreaterThan(1000);
    expect(KAYNAK).toContain('export async function lockBarter');
    expect(KAYNAK).toContain('export async function setBarterItems');
  });

  it('🔴 ASIL İDDİA: `lockBarter` satırı FOR UPDATE ile tutuyor', () => {
    const g = govde('export async function lockBarter');
    expect(g).toMatch(/FOR UPDATE/);
  });

  it('🔴 DOĞRULAMA KİLİTTEN SONRA, YAZIM DOĞRULAMADAN SONRA', () => {
    const g = govde('export async function lockBarter');
    const kilit = g.indexOf('FOR UPDATE');
    const tazeOkuma = g.indexOf('findUniqueOrThrow');
    const yazim = g.search(/barter\.update\(\{/);
    expect(kilit).toBeGreaterThan(-1);
    expect(tazeOkuma).toBeGreaterThan(kilit); // taze içerik KİLİTTEN SONRA okunuyor
    expect(yazim).toBeGreaterThan(tazeOkuma); // kilit yazımı okumadan SONRA
  });

  it('🔴 `setItems` AYNI SATIRDA serileşiyor (yoksa kapı tek taraflı olurdu)', () => {
    const g = govde('export async function setBarterItems', 'export async function lockBarter');
    expect(g).toMatch(/FOR UPDATE/);
    // Ve kilitleri düşüren yazım hâlâ AYNI transaction'da.
    expect(g).toMatch(/fromLocked:\s*false[\s\S]*?toLocked:\s*false/);
  });

  it('🔴 YÜRÜTME SAHİPLENMESİ HÂLÂ ATOMİK (regresyon koruması)', () => {
    // Bu kapı §9a-4'ten ÖNCE de vardı; kilit yolunu değiştirirken kazara
    // sökmediğimi çiviler ([[feedback_ikiz_ekran]]).
    const g = govde('export async function lockBarter');
    expect(g).toMatch(/updateMany\(\{[\s\S]*?status:\s*'PENDING'[\s\S]*?COMPLETED/);
  });
});
