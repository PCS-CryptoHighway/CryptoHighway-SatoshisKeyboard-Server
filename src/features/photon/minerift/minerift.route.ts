import { Router } from 'express';
import { roomRouterFor } from '../room/room.route';

const router = Router();

// ⚠ YOL DEĞİŞMEDİ (`/photon/minerift/rooms`) — modül `photon/room/`e taşındı
// ama istemci sözleşmesi AYNEN korundu. Taşıma bir yeniden adlandırma değil,
// bir PAYLAŞIMDIR: aynı gövde artık MergeFall'a da hizmet ediyor.
router.use('/rooms', roomRouterFor('minerift'));

export default router;
