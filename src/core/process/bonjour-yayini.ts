/**
 * YEREL SUNUCU BONJOUR YAYINI — TestFlight derlemesi bu Mac'i ADIYLA DEĞİL,
 * SERVİS TÜRÜYLE bulur (2026-09-28, dal `sk-bonjour`).
 *
 * ═══ ÖLÇÜLEN KUSUR ══════════════════════════════════════════════════════
 * TF 2001–2008 Mac'in o günkü Wi-Fi adresini ikiliye gömdü
 * (`SKAPIBase=http://192.168.1.104:3000`). Modem adresi başka cihaza verdi
 * (ORKESTRA-ARSIV 09-24 10:1x, ölçüldü: .104 artık başka bir cihaz) ve
 * telefondaki build OFFLINE açıldı; sabit adres modemde YAPILAMIYOR.
 *
 * ═══ ÇARE ═══════════════════════════════════════════════════════════════
 * Sunucu yerel ağda `_skgame._tcp` türünde, nötr "SK Dev Server" adıyla
 * yayın yapar; iOS (`SKSunucuKesfi`) bu türü arar, bulduğu servisi IP'ye
 * çözer ve adres değişse de bağlanır. Mac'in makine adı (`….local`) ne
 * burada ne ikilide geçer: ad kişisel ad taşıyabilir (anonimlik kuralı).
 *
 * ═══ ÜÇ KİLİT — ÜRETİMDE ASLA ═══════════════════════════════════════════
 *   1. `SK_BONJOUR_ENABLED=true` değilse yayın yok (KAPALI DOĞAR; ortam
 *      bayrağı — süreç açılışında okunur, DB bayrağı değil).
 *   2. `NODE_ENV=production` ise bayrak açık olsa da yayın yok.
 *   3. Yalnız macOS (`dns-sd` sistemin kendi mDNSResponder'ı; bağımlılık
 *      eklenmedi). Üretim Linux'tur.
 * Ayrıca HOST loopback'se (varsayılan 127.0.0.1) yayın YAPILMAZ: telefon o
 * adrese ulaşamaz, yayın yalan bir "buradayım" olurdu — logda söylenir.
 *
 * ═══ YETİM YAYIN YOK ════════════════════════════════════════════════════
 * `dns-sd` ayrı süreçtir; Node öldüğünde (ts-node-dev yeniden başlatması,
 * SIGKILL) arkada kalırsa ölü bir portu ilan ederdi. Nöbetçi kabuk ebeveyn
 * PID'ini 2 sn'de bir yoklar, ebeveyn yoksa yayını söker.
 *
 * Kapı: `tests/core/bonjour-yayini.test.ts` · iOS karşılığı:
 * `IOS/CryptoHighway/Service/Core/SKSunucuKesfi.swift` (tür + ad birebir,
 * iOS nöbeti `sunucu_kesfi_guard.py` iki tarafı okur).
 */
import { spawn as cocukSureciAc } from 'child_process';

export const SK_BONJOUR_SERVIS_TURU = '_skgame._tcp';
export const SK_BONJOUR_SERVIS_ADI = 'SK Dev Server';
export const DNS_SD = '/usr/bin/dns-sd';
/** Ebeveyn yoklama aralığı (sn) — sunucu ölünce yayın en geç bu kadar sonra düşer. */
export const NOBET_ARALIGI_SN = 2;

export type BonjourKarari = { yayinla: true } | { yayinla: false; sebep: string };

/** Karar girdisi: bayrak ve NODE_ENV ayrı ayrı. Ortam değişkeni YALNIZ
 *  `process.env.X` biçiminde okunur — `tests/configuration/bayrak-seed-kapsami`
 *  env ile DB bayrağını erişim yolundan ayırır (bu bir DB bayrağı değil). */
export interface OrtamGirdisi {
  bayrak: string | undefined;
  nodeEnv: string | undefined;
}

export function surecOrtami(): OrtamGirdisi {
  return { bayrak: process.env.SK_BONJOUR_ENABLED, nodeEnv: process.env.NODE_ENV };
}

export function loopbackMi(host: string): boolean {
  const h = host.trim().toLowerCase();
  return h === 'localhost' || h === '::1' || h === '[::1]' || /^127\.\d+\.\d+\.\d+$/.test(h);
}

export function bonjourKarari(girdi: {
  env: OrtamGirdisi;
  host: string;
  platform: string;
}): BonjourKarari {
  const { env, host, platform } = girdi;
  if (env.nodeEnv === 'production') {
    return { yayinla: false, sebep: 'NODE_ENV=production — üretimde yayın asla' };
  }
  if (env.bayrak !== 'true') {
    return { yayinla: false, sebep: 'bayrak SK_BONJOUR_ENABLED kapalı (kapalı doğar)' };
  }
  if (platform !== 'darwin') {
    return { yayinla: false, sebep: `platform ${platform} — dns-sd yalnız macOS'ta` };
  }
  if (loopbackMi(host)) {
    return {
      yayinla: false,
      sebep: `HOST=${host} loopback — telefon ulaşamaz; yayın için HOST=0.0.0.0`,
    };
  }
  return { yayinla: true };
}

/** Nöbetçi kabuk: $1 ebeveyn PID · $2 ad · $3 tür · $4 port. Değerler argümandır,
 *  betik metnine gömülmez (tırnak kaçışı yok). */
export const NOBETCI_BETIK = [
  `${DNS_SD} -R "$2" "$3" local "$4" sk=1 >/dev/null 2>&1 &`,
  'd=$!',
  `trap 'kill $d 2>/dev/null; exit 0' TERM INT`,
  `while kill -0 "$1" 2>/dev/null && kill -0 "$d" 2>/dev/null; do sleep ${NOBET_ARALIGI_SN}; done`,
  'kill $d 2>/dev/null',
].join('\n');

export interface CocukSurec {
  pid?: number;
  killed: boolean;
  kill(sinyal?: NodeJS.Signals): boolean;
  on(olay: 'error', dinleyici: (hata: Error) => void): unknown;
}

export interface BonjourSecenek {
  port: number;
  host: string;
  env?: OrtamGirdisi;
  platform?: string;
  ebeveynPid?: number;
  ac?: (komut: string, argumanlar: string[]) => CocukSurec;
  log?: { info: (m: string) => void; warn: (m: string) => void };
  cikistaDurdur?: (durdur: () => void) => void;
}

export interface BonjourYayini {
  durdur: () => void;
  argumanlar: string[];
}

/**
 * Karar olumluysa yayını başlatır; değilse `null` döner. Bayrak açıkken
 * yayın yapılmıyorsa sebep UYARI olarak loglanır (sessiz "açtım ama yok" yok).
 */
export function bonjourYayiniBaslat(s: BonjourSecenek): BonjourYayini | null {
  const env = s.env ?? surecOrtami();
  const log = s.log ?? { info: () => undefined, warn: () => undefined };
  const karar = bonjourKarari({ env, host: s.host, platform: s.platform ?? process.platform });
  if (!karar.yayinla) {
    if (env.bayrak === 'true') log.warn(`📡 Bonjour yayını YOK: ${karar.sebep}`);
    return null;
  }
  if (!Number.isInteger(s.port) || s.port < 1 || s.port > 65535) {
    log.warn(`📡 Bonjour yayını YOK: geçersiz port ${s.port}`);
    return null;
  }
  const argumanlar = [
    '-c',
    NOBETCI_BETIK,
    'sk-bonjour',
    String(s.ebeveynPid ?? process.pid),
    SK_BONJOUR_SERVIS_ADI,
    SK_BONJOUR_SERVIS_TURU,
    String(s.port),
  ];
  const ac = s.ac ?? ((k: string, a: string[]) => cocukSureciAc(k, a, { stdio: 'ignore' }));
  const cocuk = ac('/bin/sh', argumanlar);
  cocuk.on('error', hata => log.warn(`📡 Bonjour yayını başlatılamadı: ${hata.message}`));
  const durdur = () => {
    if (!cocuk.killed) cocuk.kill('SIGTERM');
  };
  (s.cikistaDurdur ?? (d => process.once('exit', d)))(durdur);
  log.info(
    `📡 Bonjour: "${SK_BONJOUR_SERVIS_ADI}" ${SK_BONJOUR_SERVIS_TURU} :${s.port} yayında (yalnız dev)`,
  );
  return { durdur, argumanlar };
}
