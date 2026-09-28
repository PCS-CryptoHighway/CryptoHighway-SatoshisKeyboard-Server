/**
 * ⓘ davet + hediye — metin koda uyar (M3-E, 2026-09-28, dal `sk-m3-buyume`)
 *
 * `invite.page` · `gift.page` · `gift.code` (EN + TR). iOS ⓘ ekranı `prototip`
 * alanını "IN THIS GAME" başlığıyla çizer; o satır bugünkü sunucuyu anlatmalı.
 *
 *  B1 — Prototipin demo zamanları (6 sn / 14 sn / 72 saat) metinde YOK.
 *  B2 — Sayılar koddan: ödül `DAVET_ODULU` (100/100), iade `HEDIYE_IADE_MS` (7 gün).
 *  B3 — Jupiter Send (zincir üstü H2O, Faz 3) satırları "Design, not in the
 *       game yet:" / "Tasarım, henüz oyunda değil:" işaretli; oyun içi satır
 *       işaretsiz ve gold/H2O'nun hediye edilemediğini söyler.
 */
import { readFileSync } from 'fs';
import { join } from 'path';

import { DAVET_ODULU } from '../../src/features/sk-buyume/davet.rules';
import { HEDIYE_IADE_MS } from '../../src/features/sk-buyume/hediye.rules';

type Sayfa = { nedir: string; nasil: string[]; prototip: string; dengeler?: string[] };
const oku = (yol: string) => JSON.parse(readFileSync(join(__dirname, '../../src/content/sk', yol), 'utf8')).sayfalar;
const EN = { ...oku('info/invite.icerik.json'), ...oku('info/gift.icerik.json') } as Record<string, Sayfa>;
const TR = { ...oku('info-tr/invite.icerik.tr.json'), ...oku('info-tr/gift.icerik.tr.json') } as Record<string, Sayfa>;
const SAYFALAR = ['invite.page', 'gift.page', 'gift.code'];
const ISARET = { en: 'Design, not in the game yet:', tr: 'Tasarım, henüz oyunda değil:' };
const metin = (s: Sayfa) => [s.nedir, ...s.nasil, s.prototip, ...(s.dengeler ?? [])].join(' \n ');

describe('ⓘ davet + hediye doğruluğu', () => {
  it('B1 · demo zamanları metinde yok (EN + TR)', () => {
    for (const k of SAYFALAR) {
      expect(metin(EN[k])).not.toMatch(/6 seconds|14 seconds|after 14|72 hours/i);
      expect(metin(TR[k])).not.toMatch(/6 saniye|14 saniye|72 saat/i);
    }
  });

  it('B2 · sayılar koddan: 100/100 gold ve 7 gün', () => {
    expect(DAVET_ODULU).toEqual({ davetEden: 100, davetli: 100 });
    const gun = HEDIYE_IADE_MS / 86_400_000;
    expect(gun).toBe(7);
    expect(EN['invite.page'].prototip).toContain(`${DAVET_ODULU.davetEden} gold`);
    expect(TR['invite.page'].prototip).toContain(`${DAVET_ODULU.davetEden} gold`);
    for (const k of ['gift.page', 'gift.code']) {
      expect(EN[k].prototip).toContain(`${gun} days`);
      expect(TR[k].prototip).toContain(`${gun} gün`);
    }
  });

  it('B3 · Jupiter Send satırları tasarım işaretli; oyun içi satır gold/H2O hediyesini dışlar', () => {
    for (const [dil, s] of [['en', EN], ['tr', TR]] as const) {
      for (const k of ['gift.page', 'gift.code']) {
        expect(s[k].nedir.startsWith(ISARET[dil])).toBe(true);
        for (const n of [...s[k].nasil, ...(s[k].dengeler ?? [])]) expect(n.startsWith(ISARET[dil])).toBe(true);
        expect(s[k].prototip.startsWith(ISARET[dil])).toBe(false);
      }
    }
    expect(EN['gift.page'].prototip).toMatch(/not H2O and not gold/);
    expect(TR['gift.page'].prototip).toMatch(/H2O ve gold değil/);
  });
});
