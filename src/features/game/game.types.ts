import { z } from 'zod';
import {
  createGameCommandSchema,
  createGameRequestSchema,
  deleteGameRequestSchema,
  getGameRequestSchema,
  updateGameCommandSchema,
  updateGameRequestSchema,
} from './game.schema';

export type createGameRequest = z.infer<typeof createGameRequestSchema>;
export type CreateGameCommand = z.infer<typeof createGameCommandSchema>;

export type UpdateGameRequest = z.infer<typeof updateGameRequestSchema>;
export type UpdateGameCommand = z.infer<typeof updateGameCommandSchema>;

export type DeleteGameRequest = z.infer<typeof deleteGameRequestSchema>;
export type GetGameRequest = z.infer<typeof getGameRequestSchema>;
