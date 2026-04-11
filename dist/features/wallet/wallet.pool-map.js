"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getPoolByDeploymentSource = void 0;
/**
 * Returns the wallet pool for a given order source.
 * Pool system simplified — all operations use MAIN pool.
 * @param _source - Order source (ignored, always returns MAIN)
 */
const getPoolByDeploymentSource = (_source) => 'MAIN';
exports.getPoolByDeploymentSource = getPoolByDeploymentSource;
//# sourceMappingURL=wallet.pool-map.js.map