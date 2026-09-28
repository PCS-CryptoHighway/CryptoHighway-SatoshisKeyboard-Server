/**
 * SK-WEB rotaları — `app.ts`te `/site-assets`ten sonra, `authenticator`dan
 * ÖNCE, YOLA BAĞLI mount edilir: yalnız `/fun*`, `/ranked*`, `/game/*`
 * yakalanır, başka hiçbir rota gölgelenmez. Sözleşme `sk-web.service.ts`.
 */
import express, { NextFunction, Request, Response, Router } from 'express';

import {
  OYUN_CSP,
  OYUN_GIRISLERI,
  OYUN_VARLIK_ONEKI,
  girisSayfasi,
  onbelleksizMi,
  webAcikMi,
  webDizini,
} from './sk-web.service';

const router = Router();

const YOK = (res: Response) => res.status(404).type('text').send('not found');
const DAGITILMAMIS = (res: Response) =>
  res.status(503).set('Cache-Control', 'no-store').type('text').send('web build not deployed');

/** Bayrak kapalıysa 404; açıksa devam. Okuma hatası kapalı sayılır. */
async function bayrakKapisi(_req: Request, res: Response, next: NextFunction) {
  try {
    if (!(await webAcikMi())) return YOK(res);
    return next();
  } catch {
    return YOK(res);
  }
}

// `/game/*` — hash'li varlıklar 1 yıl immutable; giriş sayfası ve
// `version.json` önbelleğe alınmaz ("New version — reload" onu okur).
// Dizin her istekte okunur (deploy takası); servis eden aynı dizin için bir kez kurulur.
let varlikServisi: { dizin: string; isle: ReturnType<typeof express.static> } | null = null;
function varliklar(dizin: string) {
  if (varlikServisi?.dizin !== dizin) {
    varlikServisi = {
      dizin,
      isle: express.static(dizin, {
        index: false,
        redirect: false, // `/game` → `/game/` 301 yok; dizin = olmayan varlık
        fallthrough: true,
        immutable: true,
        maxAge: 31_536_000_000,
        setHeaders: (yanit, dosyaYolu) => {
          if (onbelleksizMi(dosyaYolu)) yanit.setHeader('Cache-Control', 'no-cache');
        },
      }),
    };
  }
  return varlikServisi.isle;
}

router.use(OYUN_VARLIK_ONEKI, bayrakKapisi, (req, res, next) => {
  const dizin = webDizini();
  if (!girisSayfasi(dizin)) return DAGITILMAMIS(res);
  return varliklar(dizin)(req, res, next);
});
// Olmayan varlık 404 der — `authenticator`ın 401'ine düşmez.
router.use(OYUN_VARLIK_ONEKI, (_req, res) => YOK(res));

// `/fun`, `/fun/*`, `/ranked`, `/ranked/*` → SPA giriş sayfası.
const girisYollari = OYUN_GIRISLERI.flatMap((kok) => [kok, `${kok}/*splat`]);
router.get(girisYollari, bayrakKapisi, (_req, res) => {
  const dosya = girisSayfasi();
  if (!dosya) return DAGITILMAMIS(res);
  res.set({
    'Cache-Control': 'no-cache',
    'X-Frame-Options': 'DENY',
    'Content-Security-Policy': OYUN_CSP,
    'Referrer-Policy': 'no-referrer',
    'X-Content-Type-Options': 'nosniff',
  });
  return res.sendFile(dosya);
});

export default router;
