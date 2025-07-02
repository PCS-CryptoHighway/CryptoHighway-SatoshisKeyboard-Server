import { Router } from 'express';
import { createUserHandler } from './user.controller';
import { validate } from '../../core/middlewares/validate';
import { createUserSchema } from './user.schema';

const router = Router();

router.post('/', validate(createUserSchema), createUserHandler);

export default router;
