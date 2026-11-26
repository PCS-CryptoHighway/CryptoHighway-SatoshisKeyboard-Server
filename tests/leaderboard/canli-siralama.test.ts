/**
 * 🥇 SIRALAMA ANINDA CANLI — "salise bile fazla" (2026-08-31).
 *
 * ═══ NEDEN VAR — CANLI ŞİKÂYET ════════════════════════════════════════════
 * The Reader, birebir: *"bir oyuncu bir skor elde ettiyse — realized PnL, LFA
 * skoru, günlük streak, ne yaparsa — leaderboards should **instantly** record
 * that, salise bile fazla. AUTHENTICITY is True power."*
 *
 * 🔬 VE ÖLÇÜM ONU DOĞRULADI, BENİ DÜZELTTİ. Önce 10 saniyelik bir tazeleme
 * koydum ve *"her tap'te fanout 120Hz bütçesini yer"* diye gerekçelendirdim.
 * **Yanlıştı:** LFA skoru sıralamaya her dokunuşta değil **KOŞU BİTİŞİNDE**
 * yazılıyor (`lfa.socket.ts` → *"LFA Boss Slain"*) — yayın seyrek ve ucuz.
 * Ve `feedback_lfa_locked` **mekaniği** dondurur (skorun nasıl hesaplandığını),
 * **görünürlüğü değil**.
 *
 * ═══ ZİNCİRİN ÜÇ HALKASI — ÜÇÜ DE ÇİVİLİ ═════════════════════════════════
 * Bu üçünden BİRİ eksik olsa yayın **sessizce hiçbir yere gitmez**: hata yok,
 * log yok, yalnız ölü bir tahta ([[feedback_vakum_basari]]).
 *  ① YAYINCI — `handleLeaderboardJob` (beş tahtanın TEK geçidi) yazımdan
 *    SONRA yayın yapar.
 *  ② FANOUT — `wssOnline` kanalı dinler ve abone olanlara gönderir.
 *  ③ ABONELİK — istemci `'leaderboard'` topic'ine abone OLABİLİR.
 *    ⚠ Bu halka ilk yazımda EKSİKTİ: fanout `has('leaderboard')` soruyordu
 *    ama allowlist anahtarı hiç kabul etmiyordu.
 *
 * ⚠ KAPSAM SINIRI: bu nöbet ZİNCİRİN KURULU OLDUĞUNU ölçer, karenin gerçekten
 * telefona düştüğünü değil — o cihaz oturumunun işi ([[feedback_nobet_sadakati]]).
 */
import fs from 'fs';
import path from 'path';
import { LEADERBOARD_UPDATE_CHANNEL, LEADERBOARD_WS_TOPIC } from '../../src/features/leaderboard/leaderboard.channel';

const KOK = path.resolve(__dirname, '..', '..');
const oku = (rel: string) => fs.readFileSync(path.join(KOK, rel), 'utf-8');

function kodu_ayikla(src: string): string {
  return src
    .replace(/\/\*[\s\S]*?\*\//g, m => m.replace(/[^\n]/g, ' '))
    .split('\n')
    .map(l => {
      const i = l.indexOf('//');
      if (i < 0) return l;
      const once = l.slice(0, i);
      return (once.match(/'/g) ?? []).length % 2 === 1 ? l : once;
    })
    .join('\n');
}

const HANDLER = kodu_ayikla(oku('src/features/leaderboard/leaderboard.handler.ts'));
const WSS = kodu_ayikla(oku('src/sockets/wssOnline.ts'));

describe('CANLI SIRALAMA · zincirin üç halkası', () => {
  it('🔴 VAKUM: iki kaynak da okundu', () => {
    expect(HANDLER.length).toBeGreaterThan(3_000);
    expect(WSS.length).toBeGreaterThan(30_000);
  });

  it('🔴 KANAL ADI TEK KAYNAKTAN — iki yere ayrı yazılmaz', () => {
    expect(LEADERBOARD_UPDATE_CHANNEL).toBe('leaderboard:update');
    expect(LEADERBOARD_WS_TOPIC).toBe('leaderboard');
    // İki taraf da SABİTİ import eder, dizeyi elle yazmaz.
    expect(HANDLER).toContain('LEADERBOARD_UPDATE_CHANNEL');
    expect(WSS).toContain('LEADERBOARD_UPDATE_CHANNEL');
    expect(WSS).toContain('LEADERBOARD_WS_TOPIC');
  });

  // ── ① YAYINCI ───────────────────────────────────────────────────────────

  /**
   * 🔴 BEŞ TAHTANIN BEŞİ DE YAYINLAR. Yayını her çağıranın yanına koymak beş
   * kopya üretirdi ve biri bir gün unutulurdu — o tahta sessizce ölü kalırdı
   * ([[feedback_muhur_kapsami_tiptir]]).
   */
  it('🔴 BEŞ TAHTANIN BEŞİ DE YAYIN YAPAR', () => {
    const bas = HANDLER.indexOf('export async function handleLeaderboardJob');
    expect(bas).toBeGreaterThan(-1); // vakum
    const govde = HANDLER.slice(bas, HANDLER.indexOf('\n}', HANDLER.indexOf('default:', bas)));
    for (const kind of ['MINERIFT', 'FIGHT_ARENA', 'MERGEFALL', 'MARKET', 'LFA']) {
      expect(`${kind}:${govde.includes(`case '${kind}':`)}`).toBe(`${kind}:true`);
    }
    // Yayın çağrısı beş kez — her `case` için bir tane.
    const yayinlar = govde.match(/yayinlaSiralamaDegisti\(payload\)/g) ?? [];
    expect(yayinlar.length).toBe(5);
  });

  /**
   * 🔴 SIRA: yazım ÖNCE, yayın SONRA. Tersi olsaydı istemci daha yazılmamış
   * bir sıralamayı çeker ve BAYAT veri görürdü — "anında yanlış", geç
   * doğrudan kötüdür.
   */
  it('🔴 YAYIN YAZIMDAN SONRA — `await` ile sıralanmış', () => {
    const bas = HANDLER.indexOf("case 'LFA':");
    expect(bas).toBeGreaterThan(-1);
    const blok = HANDLER.slice(bas, bas + 200);
    const yazim = blok.indexOf('await handleLfaLeaderboard(payload);');
    const yayin = blok.indexOf('yayinlaSiralamaDegisti(payload)');
    expect(yazim).toBeGreaterThan(-1);
    expect(yayin).toBeGreaterThan(yazim);
  });

  it('🔒 YAYIN SKORU GERİ ALMAZ — hata YUTULUR, iz bırakılır', () => {
    const bas = HANDLER.indexOf('async function yayinlaSiralamaDegisti');
    expect(bas).toBeGreaterThan(-1);
    const govde = HANDLER.slice(bas, HANDLER.indexOf('\n}', bas));
    expect(govde).toContain('catch');
    expect(govde).toContain('logger.warn');
    // Fırlatmıyor: bir Redis kesintisi bir skoru silemez.
    expect(govde).not.toMatch(/throw\s/);
  });

  // ── ② FANOUT ────────────────────────────────────────────────────────────

  it('🔴 WS KANALI DİNLİYOR ve ABONE OLANLARA GÖNDERİYOR', () => {
    // #466 sonrası abonelik `wsKanalinaAboneOl` yardımcısından geçer; yardımcı
    // gerçekten `subscriber.subscribe(kanal, dinleyici)` çağırmalı (#486).
    expect(WSS).toMatch(/async function wsKanalinaAboneOl\([^)]*\)[^{]*\{[^}]*await subscriber\.subscribe\(kanal, dinleyici\)/);
    const bas = WSS.indexOf('wsKanalinaAboneOl(LEADERBOARD_UPDATE_CHANNEL,');
    expect(bas).toBeGreaterThan(-1); // vakum: abone gerçekten kurulmuş
    const blok = WSS.slice(bas, bas + 1400);
    expect(blok).toContain("type: 'leaderboard:update'");
    expect(blok).toContain('subscriptions?.has(LEADERBOARD_WS_TOPIC)');
  });

  /**
   * 🔒 SATIR GÖNDERİLMEZ, YALNIZ "DEĞİŞTİ" SİNYALİ. Sıralamanın kendisi
   * sunucuda hesaplanır; istemci onu KENDİ sayfalama/filtresiyle çeker.
   * Aksi hâlde her istemciye kendi filtresine uymayan bir liste giderdi ve
   * iki katmanda iki sıralama doğardı.
   */
  it('🔒 SIRALAMA LİSTESİ YAYINLANMAZ — yalnız sinyal', () => {
    const bas = WSS.indexOf('wsKanalinaAboneOl(LEADERBOARD_UPDATE_CHANNEL,');
    expect(bas).toBeGreaterThan(-1); // vakum: boş kesit "yayınlamıyor" diye geçmesin
    const blok = WSS.slice(bas, bas + 1400);
    expect(blok).not.toContain('entries');
    expect(blok).not.toContain('rows');
    // Yükte yalnız üç alan: hangi tahta · kim · ne zaman.
    expect(blok).toContain('kind:');
    expect(blok).toContain('userId:');
    expect(blok).toContain('scoredAt:');
  });

  // ── ③ ABONELİK ──────────────────────────────────────────────────────────

  /**
   * 🔴 BU HALKA İLK YAZIMDA EKSİKTİ ve tek başına tüm zinciri öldürürdü:
   * fanout `has('leaderboard')` soruyordu ama abonelik allowlist'i o anahtarı
   * hiç KABUL ETMİYORDU. Hata yok, log yok — yalnız hiç ulaşmayan kareler.
   */
  it('🔴 İSTEMCİ `leaderboard` TOPIC`İNE ABONE OLABİLİR (zincirin can damarı)', () => {
    const bas = WSS.indexOf('const topics = Array.isArray(message.payload?.topics)');
    expect(bas).toBeGreaterThan(-1); // vakum
    const blok = WSS.slice(bas, bas + 900);
    expect(blok).toContain("t === 'leaderboard'");
  });

  it('🔒 TİP KÜMESİ DE TANIYOR — derleyici yazım hatasını yakalar', () => {
    expect(WSS).toMatch(/subscriptions\?: Set<[^>]*'leaderboard'[^>]*>/);
  });
});
