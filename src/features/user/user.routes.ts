import { Router } from 'express';
import { createUserHandler } from './user.controller';
import { validator } from '../../core/middlewares/validator';
import { createUserSchema } from './user.schema';

const router = Router();

router.post('/', validator(createUserSchema), createUserHandler);

export default router;
