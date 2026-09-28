/**
 * Kapanan işlem kaydının imzası — Ed25519 (M1-D S1-b, 2026-09-27; not §3.6 · §9 D3)
 *
 * Oyuncu "doğru" beyanına değil kanıta bakar: sunucu kapanan kaydı imzalar,
 * istemci açık anahtarla YERELDE doğrular (iOS `CryptoKit.Curve25519`).
 * Bağımlılık yok: Node yerleşik `crypto.sign(null, …)`.
 *
 *   · Kanon: `trade-log.rules` › `canonicalTrade` (V2) AYNEN.
 *   · Sürüm: `v2-ed25519`.
 *   · Açık anahtar: ham 32 bayt, base64 (CryptoKit `rawRepresentation`).
 *   · `keyId` = sha256(ham açık anahtar) ilk 16 hex.
 *
 * GİZLİ DEĞER adıyla `SK_TRADE_SIGNING_KEY`: PKCS#8 PEM Ed25519 özel anahtar,
 * dosya `secrets/SK_TRADE_SIGNING_KEY.pem` (git dışı; yol `SK_TRADE_SIGNING_KEY_FILE`
 * ile değişebilir). Değer bu repoda YOK ve istenmez; Reader kendi terminalinde
 * üretir. Anahtar yoksa ya da Ed25519 değilse: imza isteyen uç 503
 * `SIGNING_KEY_MISSING` (dürüst), sunucu ÇÖKMEZ, tek hata günlüğü.
 * Testler kendi geçici anahtarını `imzaAnahtariniKur` ile verir.
 */
import { createHash, createPrivateKey, createPublicKey, sign, verify, type KeyObject } from 'crypto';
import { existsSync, readFileSync } from 'fs';
import path from 'path';

import logger from '../../core/config/logger';
import { sirYolu } from '../../core/config/sir-klasoru';
import { HttpError } from '../../core/types/error';
import type { ClosedTrade } from '../sk-piyasa/perps.rules';
import { canonicalTrade } from '../sk-piyasa/trade-log.rules';

export const IMZA_SURUMU = 'v2-ed25519';
/** Varsayılan anahtar dosyası: `<SECRETS_DIR>/SK_TRADE_SIGNING_KEY.pem` (çağrı anında). */
export const anahtarDosyasiVarsayilan = (): string => sirYolu('SK_TRADE_SIGNING_KEY.pem');

/** SPKI DER'de Ed25519 açık anahtarının öneki (12 bayt) — ardından ham 32 bayt. */
const ED25519_SPKI_ONEKI = Buffer.from('302a300506032b6570032100', 'hex');

export type ImzaAnahtari = { ozel: KeyObject; acikHam: Buffer; keyId: string };

let onbellek: ImzaAnahtari | null | undefined;
let uyarildi = false;

function anahtarKur(ozel: KeyObject): ImzaAnahtari {
  if (ozel.asymmetricKeyType !== 'ed25519') throw new Error(`key type ${ozel.asymmetricKeyType} is not ed25519`);
  const der = createPublicKey(ozel).export({ type: 'spki', format: 'der' });
  if (der.length !== 44 || !der.subarray(0, 12).equals(ED25519_SPKI_ONEKI)) throw new Error('unexpected ed25519 SPKI layout');
  const acikHam = Buffer.from(der.subarray(12));
  return { ozel, acikHam, keyId: createHash('sha256').update(acikHam).digest('hex').slice(0, 16) };
}

function diskten(): ImzaAnahtari | null {
  const dosya = process.env.SK_TRADE_SIGNING_KEY_FILE || anahtarDosyasiVarsayilan();
  try {
    if (!existsSync(dosya)) throw new Error('file not found');
    return anahtarKur(createPrivateKey(readFileSync(dosya)));
  } catch (e) {
    if (!uyarildi) {
      uyarildi = true;
      // Yalnız dosya ADI ve sebep; içerik asla.
      logger.error('sk-terminal:signing-key.missing', { file: path.basename(dosya), reason: String((e as Error).message) });
    }
    return null;
  }
}

/** Yüklü anahtar ya da null (yoksa). İlk çağrıda diskten okunur. */
export function imzaAnahtari(): ImzaAnahtari | null {
  if (onbellek === undefined) onbellek = diskten();
  return onbellek;
}

/** Test / yeniden yükleme: anahtar ver (PEM ya da KeyObject), `null` = yok, `undefined` = diskten yeniden oku. */
export function imzaAnahtariniKur(k: KeyObject | string | null | undefined): void {
  uyarildi = false;
  if (k === undefined) onbellek = undefined;
  else if (k === null) onbellek = null;
  else onbellek = anahtarKur(typeof k === 'string' ? createPrivateKey(k) : k);
}

export const anahtarYok = () =>
  new HttpError(503, 'Trade signing key is not configured on this server', undefined, 'SIGNING_KEY_MISSING');

function zorunluAnahtar(): ImzaAnahtari {
  const k = imzaAnahtari();
  if (!k) throw anahtarYok();
  return k;
}

/** `GET /sk/terminal/signing-key` gövdesi. */
export function acikAnahtarGovdesi(): { keyId: string; publicKey: string; alg: 'ed25519' } {
  const k = zorunluAnahtar();
  return { keyId: k.keyId, publicKey: k.acikHam.toString('base64'), alg: 'ed25519' };
}

export type KayitImzasi = { signature: string; signatureKeyId: string; signatureVersion: typeof IMZA_SURUMU };

export function kaydiImzala(t: ClosedTrade): KayitImzasi {
  const k = zorunluAnahtar();
  const imza = sign(null, Buffer.from(canonicalTrade(t), 'utf8'), k.ozel);
  return { signature: imza.toString('base64'), signatureKeyId: k.keyId, signatureVersion: IMZA_SURUMU };
}

/**
 * K4 (DURUM › "K1–K4 KARARLARI"): anahtar yokken kapanış ve iade YİNE olur,
 * kayıt imzasız kalır — üç alan birlikte null. Anahtar sonradan gelse de bu
 * kayıt geriye dönük imzalanmaz (o anda olmayan anahtarla atılan imza sahte
 * kanıttır). Anahtar varken imza hatası YUTULMAZ.
 */
export function kaydiImzalaVarsa(t: ClosedTrade): KayitImzasi | null {
  if (!imzaAnahtari()) return null;
  return kaydiImzala(t);
}

/** İstemcinin yaptığı doğrulamanın sunucu karşılığı (testler ve denetim için). */
export function kaydiDogrula(t: ClosedTrade, signatureB64: string, acikHamB64: string): boolean {
  const ham = Buffer.from(acikHamB64, 'base64');
  if (ham.length !== 32) return false;
  const acik = createPublicKey({ key: Buffer.concat([ED25519_SPKI_ONEKI, ham]), format: 'der', type: 'spki' });
  return verify(null, Buffer.from(canonicalTrade(t), 'utf8'), acik, Buffer.from(signatureB64, 'base64'));
}
