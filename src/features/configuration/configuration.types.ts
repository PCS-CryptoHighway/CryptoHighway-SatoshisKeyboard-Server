import { z } from 'zod';
import {
  createConfigurationCommandSchema,
  createConfigurationRequestSchema,
  deleteConfigurationRequestSchema,
  getConfigurationRequestSchema,
  rotationConfigSchema,
  updateConfigurationCommandSchema,
  updateConfigurationRequestSchema,
} from './configuration.schema';

export type CreateConfigurationRequest = z.infer<typeof createConfigurationRequestSchema>;
export type CreateConfigurationCommand = z.infer<typeof createConfigurationCommandSchema>;

export type UpdateConfigurationRequest = z.infer<typeof updateConfigurationRequestSchema>;
export type UpdateConfigurationCommand = z.infer<typeof updateConfigurationCommandSchema>;

export type DeleteConfigurationRequest = z.infer<typeof deleteConfigurationRequestSchema>;
export type GetConfigurationRequest = z.infer<typeof getConfigurationRequestSchema>;

export type CaravanRotationConfiguration = z.infer<typeof rotationConfigSchema>;
