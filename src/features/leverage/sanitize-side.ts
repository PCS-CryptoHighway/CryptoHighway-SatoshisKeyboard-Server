/**
 * WS/Redis publish-boundary helper.
 *
 * Internal DB enum `DeploymentSide` (ATTACK/REINFORCE) must never reach the
 * client. HTTP responses use the heavier `sanitizeDeployment`/`sanitizeMission`
 * (which also rename fields for the iOS REST model). WS/Redis events, however,
 * are consumed in the RAW field shape — only `side` is remapped (same behavior
 * as `deployment.worker.ts`). Remapping just `side` closes the terminology leak
 * WITHOUT changing the WS payload contract the iOS handler depends on.
 *
 * ATTACK → LONG, REINFORCE → SHORT (matches deployment/activeMission
 * controllers + deployment.worker).
 */
export const remapSideForClient = <T extends Record<string, unknown>>(obj: T) => {
  const result = { ...obj } as Record<string, unknown>;
  if (result.side === 'ATTACK') result.side = 'LONG';
  else if (result.side === 'REINFORCE') result.side = 'SHORT';
  return result;
};
