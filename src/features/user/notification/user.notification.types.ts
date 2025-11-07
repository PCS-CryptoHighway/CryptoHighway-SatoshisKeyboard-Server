export type UserNotificationListView = {
  id: string;
  title: string;
  body: string;
  deepLink?: string;
  imageUrl?: string;
  sendAt?: Date;
  openedAt?: Date;
};
