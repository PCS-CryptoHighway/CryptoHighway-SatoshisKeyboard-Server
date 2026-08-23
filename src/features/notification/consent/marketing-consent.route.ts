/**
 * PAZARLAMA RIZASI UÇLARI (§10 · C·SOR).
 *
 * ⚠ RET UCU HER ZAMAN ERİŞİLEBİLİR OLMALI. 6563/İYS reddi bir yükümlülük
 * kılar ve "kolay" olmasını şart koşar; bu yüzden `revoke` ile `grant` aynı
 * yetki seviyesindedir — reddi zorlaştıran hiçbir ek kapı yoktur.
 */
import { Router } from 'express';
import {
  getMarketingConsentHandler,
  grantMarketingConsentHandler,
  revokeMarketingConsentHandler,
} from './marketing-consent.controller';

const router = Router();

router.get('/marketing', getMarketingConsentHandler);
router.post('/marketing', grantMarketingConsentHandler);
router.delete('/marketing', revokeMarketingConsentHandler);

export default router;
