import { DeploymentSource, MemoryCorePool } from '@prisma/client';

/**
 * Returns the memoryCore pool for a given order source.
 * Pool system simplified — all operations use MAIN pool.
 * @param _source - Order source (ignored, always returns MAIN)
 */
export const getPoolByDeploymentSource = (_source: DeploymentSource): MemoryCorePool => 'MAIN';
