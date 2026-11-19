/**
 * #201 (K04) · `havuzUrl` — süreç başına açık havuz boyutu (saf fonksiyon, DB yok).
 */
import { HAVUZ_VARSAYILAN, havuzUrl, surecOku } from '../../src/core/config/db-havuz';

const URL_TABAN = 'postgresql://kisi:GIZLI-PAROLA@db.ornek.local:5433/cryptohighway_sk';
const q = (url: string) => new URL(url).searchParams;

describe('#201 havuzUrl', () => {
  it('(a) URL\'de connection_limit varsa URL aynen kalır (kaynak url)', () => {
    const url = `${URL_TABAN}?connection_limit=3&schema=public`;
    const r = havuzUrl(url, 'api', { DB_CONNECTION_LIMIT_API: '42' });
    expect(r.url).toBe(url);
    expect(r.ozet).toMatchObject({ kaynak: 'url', connection_limit: 3, pool_timeout: null });
  });

  it('(a2) yalnız pool_timeout varsa da dokunulmaz', () => {
    const url = `${URL_TABAN}?pool_timeout=20`;
    expect(havuzUrl(url, 'worker', {}).url).toBe(url);
  });

  it('(b) yoksa api 10 / worker 5 / pool_timeout 10 eklenir', () => {
    const api = havuzUrl(URL_TABAN, 'api', {});
    expect(q(api.url).get('connection_limit')).toBe('10');
    expect(q(api.url).get('pool_timeout')).toBe('10');
    expect(api.ozet).toMatchObject({ surec: 'api', connection_limit: 10, pool_timeout: 10, kaynak: 'varsayilan', pgbouncer: false });
    const worker = havuzUrl(URL_TABAN, 'worker', {});
    expect(q(worker.url).get('connection_limit')).toBe('5');
    expect(HAVUZ_VARSAYILAN).toEqual({ api: 10, worker: 5, poolTimeoutS: 10 });
  });

  it('(c) env override çalışır; geçersiz env varsayılana düşer', () => {
    const r = havuzUrl(URL_TABAN, 'worker', { DB_CONNECTION_LIMIT_WORKER: '7', DB_POOL_TIMEOUT_S: '15' });
    expect(q(r.url).get('connection_limit')).toBe('7');
    expect(q(r.url).get('pool_timeout')).toBe('15');
    expect(r.ozet.kaynak).toBe('env');
    const api = havuzUrl(URL_TABAN, 'api', { DB_CONNECTION_LIMIT_WORKER: '7' });
    expect(q(api.url).get('connection_limit')).toBe('10'); // worker env'i api'ye sızmaz
    const bozuk = havuzUrl(URL_TABAN, 'api', { DB_CONNECTION_LIMIT_API: 'abc' });
    expect(q(bozuk.url).get('connection_limit')).toBe('10');
    expect(bozuk.ozet.kaynak).toBe('varsayilan');
  });

  it('(d) DB_PGBOUNCER=1 ise pgbouncer=true eklenir, değilse eklenmez', () => {
    expect(q(havuzUrl(URL_TABAN, 'api', { DB_PGBOUNCER: '1' }).url).get('pgbouncer')).toBe('true');
    expect(q(havuzUrl(URL_TABAN, 'api', {}).url).has('pgbouncer')).toBe(false);
  });

  it('(e) mevcut query string korunur, kimlik ve yol bozulmaz', () => {
    const r = havuzUrl(`${URL_TABAN}?schema=oyun&sslmode=require`, 'api', {});
    const u = new URL(r.url);
    expect(u.searchParams.get('schema')).toBe('oyun');
    expect(u.searchParams.get('sslmode')).toBe('require');
    expect(u.username).toBe('kisi');
    expect(u.password).toBe('GIZLI-PAROLA');
    expect(u.host).toBe('db.ornek.local:5433');
    expect(u.pathname).toBe('/cryptohighway_sk');
  });

  it('(f) özet nesnesinde parola, kullanıcı ya da host yok', () => {
    for (const url of [URL_TABAN, `${URL_TABAN}?connection_limit=3`]) {
      const metin = JSON.stringify(havuzUrl(url, 'api', {}).ozet);
      expect(metin).not.toContain('GIZLI-PAROLA');
      expect(metin).not.toContain('kisi');
      expect(metin).not.toContain('db.ornek.local');
    }
  });

  it('surecOku: worker yalnız SK_SUREC=worker ise', () => {
    expect(surecOku({ SK_SUREC: 'worker' })).toBe('worker');
    expect(surecOku({ SK_SUREC: 'api' })).toBe('api');
    expect(surecOku({})).toBe('api');
  });
});
