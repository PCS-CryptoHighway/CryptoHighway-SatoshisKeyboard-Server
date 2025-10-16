export type RoomListView = {
  id: string;
  hostId: string;
  gameId: string;
  photonRoomId: string;
  maxPlayers: number;
  players: RoomPlayerListView[];
  createdAt: Date;
};

export type RoomPlayerListView = {
  id: string;
  userId: string;
  equipmentItems: EquipmentItemListView[];
  createdAt: Date;
};

export type EquipmentItemListView = {
  id: string;
  userItemId: string;
  createdAt: Date;
};
