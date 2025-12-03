export type RewardTaskHandler = (
  userId: string,
  eventPayload: any,
  taskParams: any,
) => Promise<boolean>;
