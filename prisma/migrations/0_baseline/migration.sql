-- CreateEnum
CREATE TYPE "MemoryCoreTransactionType" AS ENUM ('DEPOSIT', 'WITHDRAW', 'TRANSFER_IN', 'TRANSFER_OUT', 'TRADE_BUY', 'TRADE_SELL', 'RESERVE', 'RELEASE', 'FEE', 'ADJUSTMENT', 'REWARD', 'POOL_TRANSFER', 'REFINEMENT_COST');

-- CreateEnum
CREATE TYPE "MemoryCoreTransactionStatus" AS ENUM ('PENDING', 'COMPLETED', 'FAILED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "PreRegistrationRequestStatus" AS ENUM ('PENDING', 'COMPLETED', 'EXPIRED');

-- CreateEnum
CREATE TYPE "MissionCycleStatus" AS ENUM ('OPEN', 'CLOSED');

-- CreateEnum
CREATE TYPE "UserMissionSessionStatus" AS ENUM ('OPEN', 'CLOSED');

-- CreateEnum
CREATE TYPE "SubscriptionGrantReason" AS ENUM ('EARLY_ADOPTER', 'FIRST_PURCHASE', 'MONTHLY_RENEWAL', 'RESTORE', 'UPGRADE');

-- CreateEnum
CREATE TYPE "EarlyUserSegment" AS ENUM ('PREREG', 'GENERAL');

-- CreateEnum
CREATE TYPE "LeaderboardPeriodType" AS ENUM ('DAILY', 'WEEKLY', 'MONTHLY', 'ALL_TIME');

-- CreateEnum
CREATE TYPE "RewardCampaignType" AS ENUM ('NEW_USER_DAILY', 'FIRST_N_USERS');

-- CreateEnum
CREATE TYPE "RewardTaskType" AS ENUM ('APPLY_SIGNAL_ONCE', 'LOGIN_ONCE', 'CREATE_ORDER_AT_LEAST_N');

-- CreateEnum
CREATE TYPE "UserRewardStatus" AS ENUM ('ACTIVE', 'EXPIRED', 'COMPLETED');

-- CreateEnum
CREATE TYPE "MergefallStatus" AS ENUM ('ACTIVE', 'FINISHED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "FightArenaStatus" AS ENUM ('ACTIVE', 'RUNNING', 'COMPLETED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "FightArenaParticipantStatus" AS ENUM ('JOINED', 'READY', 'ELIMINATED', 'QUIT', 'WINNER');

-- CreateEnum
CREATE TYPE "SubscriptionDuration" AS ENUM ('MONTHLY', 'LIFETIME');

-- CreateEnum
CREATE TYPE "SubscriptionStatus" AS ENUM ('ACTIVE', 'PAST_DUE', 'CANCELED', 'EXPIRED', 'GRACE_PERIOD');

-- CreateEnum
CREATE TYPE "P2PBaseAsset" AS ENUM ('PCS', 'USD');

-- CreateEnum
CREATE TYPE "P2PQuoteAsset" AS ENUM ('USD', 'PCS', 'USDT');

-- CreateEnum
CREATE TYPE "P2POfferStatus" AS ENUM ('OPEN', 'PAUSED', 'FILLED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "P2PTradeStatus" AS ENUM ('PENDING', 'RESERVED', 'SETTLED', 'REVERSED', 'FAILED', 'EXPIRED');

-- CreateEnum
CREATE TYPE "P2PFlowKind" AS ENUM ('OFFCHAIN', 'ONCHAIN_IN');

-- CreateEnum
CREATE TYPE "DeploymentSide" AS ENUM ('ATTACK', 'REINFORCE');

-- CreateEnum
CREATE TYPE "ActiveMissionStatus" AS ENUM ('OPEN', 'CLOSED');

-- CreateEnum
CREATE TYPE "ActiveMissionCloseReason" AS ENUM ('TAKE_PROFIT', 'STOP_LOSS', 'LIQUIDATION', 'MANUAL', 'SIGNAL_CLOSE');

-- CreateEnum
CREATE TYPE "MissionMode" AS ENUM ('MARKET', 'MISSION');

-- CreateEnum
CREATE TYPE "DeploymentType" AS ENUM ('MARKET', 'LIMIT');

-- CreateEnum
CREATE TYPE "DeploymentStatus" AS ENUM ('PENDING', 'FILLED', 'CANCELED');

-- CreateEnum
CREATE TYPE "FriendRequestStatus" AS ENUM ('PENDING', 'ACCEPTED', 'REJECTED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "RoomVisibility" AS ENUM ('PRIVATE', 'PUBLIC');

-- CreateEnum
CREATE TYPE "RoomInviteStatus" AS ENUM ('PENDING', 'ACCEPTED', 'DECLINED');

-- CreateEnum
CREATE TYPE "RoomStatus" AS ENUM ('ACTIVE', 'RUNNING', 'SCORED', 'FINISHED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "StoreItemBidStatus" AS ENUM ('PLACED', 'PENDING', 'ACCEPTED', 'REJECTED', 'SOLDOUT', 'CANCELLED');

-- CreateEnum
CREATE TYPE "StoreItemStatus" AS ENUM ('ACTIVE', 'SOLD', 'CANCELLED');

-- CreateEnum
CREATE TYPE "PaymentProvider" AS ENUM ('APPLE', 'GOOGLE');

-- CreateEnum
CREATE TYPE "Platform" AS ENUM ('IOS', 'ANDROID', 'WEB');

-- CreateEnum
CREATE TYPE "PurchaseType" AS ENUM ('TOPUP', 'ITEM', 'PACK');

-- CreateEnum
CREATE TYPE "PurchaseStatus" AS ENUM ('PENDING', 'COMPLETED', 'FAILED', 'REFUNDED', 'CANCELED');

-- CreateEnum
CREATE TYPE "RefundReason" AS ENUM ('GOOGLE_VOIDED', 'APPLE_REFUND', 'CHARGEBACK', 'ADMIN_MANUAL');

-- CreateEnum
CREATE TYPE "Currency" AS ENUM ('USD', 'PCS', 'USDT', 'PIX');

-- CreateEnum
CREATE TYPE "GameCurrency" AS ENUM ('P1X', 'GOLD');

-- CreateEnum
CREATE TYPE "MemoryCorePool" AS ENUM ('MAIN', 'ACTIVITY', 'TERMINAL', 'MARKET');

-- CreateEnum
CREATE TYPE "StrategyMode" AS ENUM ('BARBELL', 'MISSION_FOLLOW');

-- CreateEnum
CREATE TYPE "MemoryCoreMode" AS ENUM ('CROSS', 'ISOLATED');

-- CreateEnum
CREATE TYPE "MemoryCoreDistributionType" AS ENUM ('MANUAL', 'AUTOMATIC');

-- CreateEnum
CREATE TYPE "UserItemReservationStatus" AS ENUM ('ACTIVE', 'SOLDOUT', 'CANCELLED');

-- CreateEnum
CREATE TYPE "ProductType" AS ENUM ('CONSUMABLE', 'NON_CONSUMABLE', 'SUBSCRIPTION');

-- CreateEnum
CREATE TYPE "StoreProductStatus" AS ENUM ('ACTIVE', 'INACTIVE');

-- CreateEnum
CREATE TYPE "CaravanItemStatus" AS ENUM ('ACTIVE', 'SCHEDULED', 'CANCELED', 'ENDED');

-- CreateEnum
CREATE TYPE "PushPlatform" AS ENUM ('ANDROID', 'IOS', 'WEB');

-- CreateEnum
CREATE TYPE "CampaignType" AS ENUM ('ONE_OFF', 'SCHEDULED', 'RECURRING');

-- CreateEnum
CREATE TYPE "CampaignStatus" AS ENUM ('DRAFT', 'SCHEDULED', 'RUNNING', 'PAUSED', 'COMPLETED', 'CANCELLED', 'FAILED');

-- CreateEnum
CREATE TYPE "DeliveryStatus" AS ENUM ('QUEUED', 'SENDING', 'SENT', 'DELIVERED', 'OPENED', 'FAILED', 'SUPPRESSED', 'UNREGISTERED', 'UNAUTHORIZED');

-- CreateEnum
CREATE TYPE "NotificationTopic" AS ENUM ('SYSTEM', 'MARKETPLACE', 'TRADE', 'MARKETING', 'SOCIAL', 'SIGNAL');

-- CreateEnum
CREATE TYPE "ParticipantStatus" AS ENUM ('ACTIVE', 'LEFT', 'FINISHED');

-- CreateEnum
CREATE TYPE "DeploymentSource" AS ENUM ('MARKETPLACE', 'MISSION');

-- CreateEnum
CREATE TYPE "NetworkQuoteAsset" AS ENUM ('P1X', 'ITEM');

-- CreateEnum
CREATE TYPE "TechNetworkStatus" AS ENUM ('ACTIVE', 'PAUSED', 'DEPRECATED');

-- CreateEnum
CREATE TYPE "MarketDeploymentSide" AS ENUM ('BUY', 'SELL');

-- CreateEnum
CREATE TYPE "MarketDeploymentType" AS ENUM ('LIMIT', 'MARKET');

-- CreateEnum
CREATE TYPE "MarketDeploymentStatus" AS ENUM ('OPEN', 'PARTIAL', 'FILLED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "MarketItemReservationStatus" AS ENUM ('ACTIVE', 'CONSUMED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "BotStrategy" AS ENUM ('MARKET_MAKER', 'RANDOM_TRADER', 'TREND_FOLLOWER', 'VALUE_HUNTER', 'ARBITRAGEUR');

-- CreateEnum
CREATE TYPE "ExperimentStatus" AS ENUM ('DRAFT', 'RUNNING', 'STOPPED');

-- CreateTable
CREATE TABLE "Configuration" (
    "id" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "data" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Configuration_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RefinementConfig" (
    "id" TEXT NOT NULL,
    "maxStandardLevel" INTEGER NOT NULL DEFAULT 10,
    "copyItemMaxLevelUsage" INTEGER NOT NULL DEFAULT 9,
    "paragonBaseChance" DOUBLE PRECISION NOT NULL DEFAULT 25.0,
    "paragonP1xAmount" INTEGER NOT NULL DEFAULT 10000,
    "paragonGoldAmount" INTEGER NOT NULL DEFAULT 1,
    "paragonCanDrop" BOOLEAN NOT NULL DEFAULT true,
    "paragonMinLevel" INTEGER NOT NULL DEFAULT 10,
    "paragonLevelsPerStandard" INTEGER NOT NULL DEFAULT 10,
    "boostItemCode" TEXT NOT NULL DEFAULT 'REFINEMENT_BOOST_SCROLL',
    "boostMaxPerAttempt" INTEGER NOT NULL DEFAULT 5,
    "copyScrollItemCode" TEXT NOT NULL DEFAULT 'REFINEMENT_COPY_SCROLL',
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "RefinementConfig_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RefinementLevelConfig" (
    "id" TEXT NOT NULL,
    "refinementConfigId" TEXT NOT NULL,
    "targetLevel" INTEGER NOT NULL,
    "chance" DOUBLE PRECISION NOT NULL,
    "p1xAmount" INTEGER NOT NULL DEFAULT 0,
    "goldAmount" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "RefinementLevelConfig_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "User" (
    "id" TEXT NOT NULL,
    "username" TEXT NOT NULL,
    "email" TEXT,
    "name" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "lastLoginAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "identities" JSONB NOT NULL,
    "provider" TEXT NOT NULL,
    "platform" TEXT NOT NULL,
    "avatarUrl" TEXT,
    "showcase" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "showcaseSlotBonus" INTEGER NOT NULL DEFAULT 0,
    "nameColor" TEXT,
    "status" TEXT NOT NULL,
    "isVerified" BOOLEAN NOT NULL DEFAULT false,
    "isSuspended" BOOLEAN NOT NULL DEFAULT false,
    "suspendedAt" TIMESTAMP(3),
    "isBot" BOOLEAN NOT NULL DEFAULT false,
    "birthDate" TIMESTAMP(3),
    "isGuest" BOOLEAN NOT NULL DEFAULT false,
    "linkedAt" TIMESTAMP(3),
    "identityNamedAt" TIMESTAMP(3),
    "renameCount" INTEGER NOT NULL DEFAULT 0,

    "chatBannedUntil" TIMESTAMP(3),

    CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MemoryCore" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "mode" "MemoryCoreMode" NOT NULL DEFAULT 'CROSS',
    "distributionType" "MemoryCoreDistributionType" NOT NULL DEFAULT 'MANUAL',
    "strategyMode" "StrategyMode" NOT NULL DEFAULT 'BARBELL',
    "p1xBalance" DECIMAL(36,0) NOT NULL DEFAULT 3000,
    "p1xReserved" DECIMAL(36,0) NOT NULL DEFAULT 0,
    "lastTycoonClaimAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "MemoryCore_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MemoryCoreTransaction" (
    "id" TEXT NOT NULL,
    "memoryCoreId" TEXT NOT NULL,
    "amount" DECIMAL(36,18) NOT NULL,
    "currency" "GameCurrency" NOT NULL,
    "type" "MemoryCoreTransactionType" NOT NULL,
    "status" "MemoryCoreTransactionStatus" NOT NULL DEFAULT 'COMPLETED',
    "referenceId" TEXT,
    "referenceType" TEXT,
    "description" TEXT,
    "balanceBefore" DECIMAL(36,18) NOT NULL,
    "balanceAfter" DECIMAL(36,18) NOT NULL,
    "pool" "MemoryCorePool",
    "meta" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "MemoryCoreTransaction_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MemoryCoreSnapshot" (
    "id" TEXT NOT NULL,
    "memoryCoreId" TEXT NOT NULL,
    "p1xBalance" DECIMAL(36,0) NOT NULL,
    "inventoryP1xValue" DECIMAL(36,2) NOT NULL DEFAULT 0,
    "totalNetWorthP1x" DECIMAL(36,2) NOT NULL DEFAULT 0,
    "snapshotDate" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "MemoryCoreSnapshot_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Role" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Role_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "UserRole" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "roleId" TEXT NOT NULL,
    "assignedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "assignedBy" TEXT,
    "status" TEXT,

    CONSTRAINT "UserRole_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Permission" (
    "id" TEXT NOT NULL,
    "resourceName" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Permission_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RolePermission" (
    "roleId" TEXT NOT NULL,
    "permissionId" TEXT NOT NULL,

    CONSTRAINT "RolePermission_pkey" PRIMARY KEY ("roleId","permissionId")
);

-- CreateTable
CREATE TABLE "Item" (
    "id" TEXT NOT NULL,
    "parentId" TEXT,
    "gameId" TEXT,
    "categoryId" TEXT,
    "name" TEXT NOT NULL,
    "imageUrl" TEXT NOT NULL,
    "itemCode" TEXT NOT NULL,
    "consumable" BOOLEAN NOT NULL DEFAULT false,
    "description" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "status" TEXT NOT NULL,
    "metadata" JSONB,
    "totalSupply" BIGINT NOT NULL DEFAULT 0,
    "circulatingSupply" BIGINT NOT NULL DEFAULT 0,
    "lastSupplyUpdateAt" TIMESTAMP(3),

    CONSTRAINT "Item_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Category" (
    "id" TEXT NOT NULL,
    "gameId" TEXT,
    "name" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Category_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "UserItem" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "itemId" TEXT NOT NULL,
    "quantity" INTEGER NOT NULL DEFAULT 1,
    "origin" TEXT NOT NULL DEFAULT 'EARNED',
    "level" INTEGER NOT NULL DEFAULT 0,
    "masteryCount" INTEGER NOT NULL DEFAULT 0,
    "gildedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "UserItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "UserItemEquipment" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "userItemId" TEXT NOT NULL,
    "gameSlug" TEXT NOT NULL,
    "slot" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "UserItemEquipment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Game" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "slug" TEXT,
    "description" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "icon" TEXT NOT NULL,
    "gameCode" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Game_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "StoreProduct" (
    "id" TEXT NOT NULL,
    "internalId" TEXT,
    "googleProductId" TEXT NOT NULL,
    "appleProductId" TEXT NOT NULL,
    "productType" "ProductType" NOT NULL DEFAULT 'CONSUMABLE',
    "managementName" TEXT,
    "status" "StoreProductStatus" NOT NULL DEFAULT 'ACTIVE',
    "priceTier" TEXT NOT NULL,
    "defaultPrice" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "defaultPriceCurrency" TEXT NOT NULL DEFAULT 'USD',

    CONSTRAINT "StoreProduct_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TopUp" (
    "id" TEXT NOT NULL,
    "storeProductId" TEXT NOT NULL,
    "currency" TEXT NOT NULL,
    "amount" DECIMAL(20,0) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TopUp_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CaravanItem" (
    "id" TEXT NOT NULL,
    "storeProductId" TEXT NOT NULL,
    "itemId" TEXT NOT NULL,
    "startsAt" TIMESTAMP(3) NOT NULL,
    "endsAt" TIMESTAMP(3) NOT NULL,
    "status" "CaravanItemStatus" NOT NULL DEFAULT 'SCHEDULED',
    "liveEventId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CaravanItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PurchaseArchive" (
    "id" TEXT NOT NULL,
    "transactionId" TEXT NOT NULL,
    "originalTransactionId" TEXT,
    "provider" "PaymentProvider" NOT NULL,
    "productRef" TEXT,
    "type" "PurchaseType" NOT NULL,
    "status" "PurchaseStatus" NOT NULL,
    "priceUsd" DECIMAL(10,2),
    "localPrice" DECIMAL(12,2),
    "localCurrency" TEXT,
    "isTest" BOOLEAN,
    "purchasedAt" TIMESTAMP(3) NOT NULL,
    "archivedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "reason" TEXT NOT NULL,

    CONSTRAINT "PurchaseArchive_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PurchaseIncident" (
    "id" TEXT NOT NULL,
    "userId" TEXT,
    "provider" "PaymentProvider" NOT NULL,
    "transactionId" TEXT NOT NULL,
    "originalTransactionId" TEXT,
    "productRef" TEXT,
    "stage" TEXT NOT NULL,
    "errorCode" TEXT,
    "errorMessage" TEXT,
    "payloadJson" JSONB,
    "resolvedAt" TIMESTAMP(3),
    "resolutionNote" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PurchaseIncident_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Purchase" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "provider" "PaymentProvider" NOT NULL,
    "transactionId" TEXT NOT NULL,
    "originalTransactionId" TEXT,
    "receipt" TEXT,
    "status" "PurchaseStatus" NOT NULL DEFAULT 'PENDING',
    "type" "PurchaseType" NOT NULL,
    "caravanItemId" TEXT,
    "topupId" TEXT,
    "packId" TEXT,
    "priceUsd" DECIMAL(10,2),
    "isTest" BOOLEAN,
    "localPrice" DECIMAL(12,2),
    "localCurrency" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "validatedAt" TIMESTAMP(3),
    "processedAt" TIMESTAMP(3),

    CONSTRAINT "Purchase_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "StoreItem" (
    "id" TEXT NOT NULL,
    "userItemId" TEXT NOT NULL,
    "sellerId" TEXT NOT NULL,
    "currency" "GameCurrency" NOT NULL,
    "price" DECIMAL(36,2) NOT NULL,
    "soldPrice" DECIMAL(36,2),
    "quantity" INTEGER NOT NULL DEFAULT 1,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "soldAt" TIMESTAMP(3),
    "status" "StoreItemStatus" NOT NULL DEFAULT 'ACTIVE',
    "itemId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "imageUrl" TEXT NOT NULL,
    "note" TEXT,

    CONSTRAINT "StoreItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "UserItemReservation" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "itemId" TEXT NOT NULL,
    "userItemId" TEXT NOT NULL,
    "storeItemId" TEXT NOT NULL,
    "quantity" INTEGER NOT NULL,
    "consumedQuantity" INTEGER NOT NULL DEFAULT 0,
    "status" "UserItemReservationStatus" NOT NULL DEFAULT 'ACTIVE',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "UserItemReservation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "StoreItemBid" (
    "id" TEXT NOT NULL,
    "storeItemId" TEXT NOT NULL,
    "bidderId" TEXT NOT NULL,
    "bid" DECIMAL(36,2) NOT NULL,
    "currency" "GameCurrency" NOT NULL,
    "note" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "status" "StoreItemBidStatus" NOT NULL DEFAULT 'PLACED',

    CONSTRAINT "StoreItemBid_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PreRegistrationRequest" (
    "id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "status" "PreRegistrationRequestStatus" NOT NULL DEFAULT 'PENDING',
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "source" TEXT,

    CONSTRAINT "PreRegistrationRequest_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PreRegistration" (
    "id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "source" TEXT,

    CONSTRAINT "PreRegistration_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "StoreSale" (
    "id" TEXT NOT NULL,
    "sellerId" TEXT,
    "buyerId" TEXT,
    "storeItemId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "StoreSale_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Room" (
    "id" TEXT NOT NULL,
    "hostId" TEXT NOT NULL,
    "gameId" TEXT NOT NULL,
    "photonRoomId" TEXT NOT NULL,
    "maxPlayers" INTEGER NOT NULL DEFAULT 4,
    "status" "RoomStatus" NOT NULL DEFAULT 'ACTIVE',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "cancelledAt" TIMESTAMP(3),
    "runningAt" TIMESTAMP(3),
    "scoredAt" TIMESTAMP(3),
    "score" INTEGER,
    "finishedAt" TIMESTAMP(3),
    "tier" TEXT NOT NULL DEFAULT 'TIER_1',
    "dimension" INTEGER NOT NULL DEFAULT 1,
    "visibility" "RoomVisibility" NOT NULL DEFAULT 'PRIVATE',
    "depth" INTEGER NOT NULL DEFAULT 1,

    CONSTRAINT "Room_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Participant" (
    "id" TEXT NOT NULL,
    "photonRoomId" TEXT NOT NULL,
    "actorNumber" INTEGER NOT NULL,
    "userId" TEXT NOT NULL,
    "status" "ParticipantStatus" NOT NULL DEFAULT 'ACTIVE',
    "leftAt" TIMESTAMP(3),
    "finishedAt" TIMESTAMP(3),
    "personalScore" INTEGER,
    "rankInRoom" INTEGER,
    "lastMinedAt" TIMESTAMP(3),
    "comboCount" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Participant_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RoomInvite" (
    "id" TEXT NOT NULL,
    "photonRoomId" TEXT NOT NULL,
    "fromUserId" TEXT NOT NULL,
    "toUserId" TEXT NOT NULL,
    "status" "RoomInviteStatus" NOT NULL DEFAULT 'PENDING',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "respondedAt" TIMESTAMP(3),

    CONSTRAINT "RoomInvite_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RiftKey" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "tier" TEXT NOT NULL,
    "earnedIn" TEXT NOT NULL,
    "earnedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "RiftKey_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ParticipantEquipmentItem" (
    "id" TEXT NOT NULL,
    "participantId" TEXT NOT NULL,
    "userItemId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ParticipantEquipmentItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ApiKey" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "salt" TEXT NOT NULL,
    "saltLookup" TEXT NOT NULL,
    "keyHash" TEXT NOT NULL,
    "fingerprint" TEXT NOT NULL,
    "scopes" TEXT[],
    "owner" TEXT NOT NULL,
    "revokedAt" TIMESTAMP(3),
    "expiresAt" TIMESTAMP(3),
    "lastUsedAt" TIMESTAMP(3),
    "usageCount" BIGINT NOT NULL DEFAULT 0,
    "rateLimitPerMin" INTEGER NOT NULL DEFAULT 0,
    "metadata" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ApiKey_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FriendRequest" (
    "id" TEXT NOT NULL,
    "requesterId" TEXT NOT NULL,
    "addresseeId" TEXT NOT NULL,
    "status" "FriendRequestStatus" NOT NULL DEFAULT 'PENDING',
    "actedAt" TIMESTAMP(3),
    "actedId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "FriendRequest_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Friend" (
    "ownerId" TEXT NOT NULL,
    "friendId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Friend_pkey" PRIMARY KEY ("ownerId","friendId")
);

-- CreateTable
CREATE TABLE "Deployment" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "symbol" TEXT NOT NULL,
    "side" "DeploymentSide" NOT NULL,
    "type" "DeploymentType" NOT NULL,
    "status" "DeploymentStatus" NOT NULL DEFAULT 'PENDING',
    "price" DECIMAL(36,2),
    "baseEnergy" DECIMAL(36,2) NOT NULL,
    "energyP1x" DECIMAL(36,2) NOT NULL,
    "fee" INTEGER NOT NULL DEFAULT 0,
    "powerMultiplier" INTEGER NOT NULL DEFAULT 1,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "triggeredAt" TIMESTAMP(3),
    "canceledAt" TIMESTAMP(3),
    "filledPrice" DECIMAL(36,6),
    "mode" "MissionMode" NOT NULL DEFAULT 'MARKET',
    "source" "DeploymentSource" NOT NULL DEFAULT 'MARKETPLACE',
    "failureThreshold" DECIMAL(36,6) NOT NULL DEFAULT 0,
    "sideSemantics" TEXT,

    CONSTRAINT "Deployment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ActiveMission" (
    "id" TEXT NOT NULL,
    "orderId" TEXT,
    "missionSessionId" TEXT,
    "userId" TEXT NOT NULL,
    "symbol" TEXT NOT NULL,
    "side" "DeploymentSide" NOT NULL,
    "powerMultiplier" INTEGER NOT NULL DEFAULT 1,
    "keyboardLevel" INTEGER,
    "fee" INTEGER NOT NULL DEFAULT 0,
    "deploymentIndex" DECIMAL(36,6) NOT NULL,
    "energyP1x" DECIMAL(36,6) NOT NULL,
    "baseEnergy" DECIMAL(36,6) NOT NULL,
    "craftedP1x" DECIMAL(36,6) NOT NULL DEFAULT 0,
    "status" "ActiveMissionStatus" NOT NULL DEFAULT 'OPEN',
    "failureThreshold" DECIMAL(36,6),
    "takeProfit" DECIMAL(36,6),
    "stopLoss" DECIMAL(36,6),
    "settledP1x" DECIMAL(36,6) NOT NULL DEFAULT 0,
    "closePrice" DECIMAL(36,6),
    "closeReason" "ActiveMissionCloseReason",
    "openedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "closedAt" TIMESTAMP(3),
    "mode" "MissionMode" NOT NULL DEFAULT 'MARKET',
    "source" "DeploymentSource" NOT NULL DEFAULT 'MARKETPLACE',
    "missionLocked" BOOLEAN NOT NULL DEFAULT false,
    "actioned" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "ActiveMission_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FavoriteCoin" (
    "userId" TEXT NOT NULL,
    "coin" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "FavoriteCoin_pkey" PRIMARY KEY ("userId","coin")
);

-- CreateTable
CREATE TABLE "Mission" (
    "id" TEXT NOT NULL,
    "truePositionLabel" TEXT,
    "warningLabel" TEXT,
    "reasoning" TEXT,
    "currentMarket" TEXT NOT NULL,
    "marketTrend" TEXT NOT NULL,
    "trendValue" DOUBLE PRECISION NOT NULL,
    "mediumTermProbability" TEXT NOT NULL,
    "mtpiValue" DOUBLE PRECISION NOT NULL,
    "longTermProbability" TEXT NOT NULL,
    "ltpiValue" DOUBLE PRECISION NOT NULL,
    "description" TEXT NOT NULL,
    "executeAllowed" BOOLEAN NOT NULL DEFAULT true,
    "executeRules" JSONB NOT NULL DEFAULT '[]',
    "executeCount" INTEGER NOT NULL DEFAULT 0,
    "reactionCount" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Mission_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MissionCycle" (
    "id" TEXT NOT NULL,
    "signalHash" TEXT NOT NULL,
    "missionId" TEXT,
    "startSignalId" TEXT NOT NULL,
    "endSignalId" TEXT,
    "startedAt" TIMESTAMP(3) NOT NULL,
    "endedAt" TIMESTAMP(3),
    "status" "MissionCycleStatus" NOT NULL DEFAULT 'OPEN',
    "reasoning" TEXT,
    "totalReturnPercent" DECIMAL(36,6),
    "totalReturnP1x" DECIMAL(36,6),
    "durationDays" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "MissionCycle_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MissionCycleAsset" (
    "id" TEXT NOT NULL,
    "cycleId" TEXT NOT NULL,
    "symbol" TEXT NOT NULL,
    "percentage" DOUBLE PRECISION NOT NULL,
    "officialEntryPrice" DECIMAL(36,6) NOT NULL,
    "officialExitPrice" DECIMAL(36,6),

    CONSTRAINT "MissionCycleAsset_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "UserMissionSession" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "cycleId" TEXT NOT NULL,
    "status" "UserMissionSessionStatus" NOT NULL DEFAULT 'OPEN',
    "playerEntryAt" TIMESTAMP(3) NOT NULL,
    "playerExitAt" TIMESTAMP(3),
    "officialEntryAt" TIMESTAMP(3) NOT NULL,
    "officialExitAt" TIMESTAMP(3),
    "contributionP1x" DECIMAL(36,6) NOT NULL DEFAULT 0,
    "lastTargetAppliedUsd" DECIMAL(36,6) NOT NULL DEFAULT 0,
    "realizedCraftP1x" DECIMAL(36,6) NOT NULL DEFAULT 0,
    "officialPnlPercent" DECIMAL(36,6),
    "playerPnlPercent" DECIMAL(36,6),
    "deviatedAt" TIMESTAMP(3),
    "lastSeenSignalId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "UserMissionSession_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MissionAsset" (
    "id" TEXT NOT NULL,
    "symbol" TEXT NOT NULL,
    "percentage" DOUBLE PRECISION NOT NULL,
    "missionId" TEXT NOT NULL,

    CONSTRAINT "MissionAsset_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MissionReaction" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "missionId" TEXT NOT NULL,
    "emoji" VARCHAR(8) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "MissionReaction_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "UserMissionProgress" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "currentStreak" INTEGER NOT NULL DEFAULT 0,
    "longestStreak" INTEGER NOT NULL DEFAULT 0,
    "lastActiveDate" TIMESTAMP(3),
    "totalExecutions" INTEGER NOT NULL DEFAULT 0,
    "signalLevel" INTEGER NOT NULL DEFAULT 1,
    "signalXp" INTEGER NOT NULL DEFAULT 0,
    "paidTier" INTEGER NOT NULL DEFAULT 0,
    "currentChainCount" INTEGER NOT NULL DEFAULT 0,
    "longestChainCount" INTEGER NOT NULL DEFAULT 0,
    "dailyChainCount" INTEGER NOT NULL DEFAULT 0,
    "dailyChainDate" TIMESTAMP(3),
    "bestPeakAps" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "UserMissionProgress_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MissionCycleSnapshot" (
    "id" TEXT NOT NULL,
    "cycleId" TEXT NOT NULL,
    "assets" JSONB NOT NULL,
    "executeRules" JSONB,
    "warningLabel" TEXT,
    "description" TEXT,
    "marketTrend" TEXT,
    "trendValue" DOUBLE PRECISION,
    "mtpiValue" DOUBLE PRECISION,
    "ltpiValue" DOUBLE PRECISION,
    "executeCountAtSnapshot" INTEGER NOT NULL DEFAULT 0,
    "reactionCountAtSnapshot" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "MissionCycleSnapshot_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DeviceToken" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "token" TEXT NOT NULL,
    "platform" "PushPlatform" NOT NULL,
    "locale" TEXT NOT NULL,
    "timezone" TEXT NOT NULL,
    "appVersion" TEXT,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "revokedAt" TIMESTAMP(3),
    "lastSeenAt" TIMESTAMP(3) DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "DeviceToken_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "UserNotificationPreference" (
    "userId" TEXT NOT NULL,
    "pushEnabled" BOOLEAN NOT NULL DEFAULT true,
    "locale" TEXT,
    "timezone" TEXT,
    "allowedTopics" "NotificationTopic"[] DEFAULT ARRAY['SYSTEM', 'MARKETPLACE', 'TRADE', 'SOCIAL', 'SIGNAL']::"NotificationTopic"[],
    "quietStartMin" INTEGER,
    "quietEndMin" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "UserNotificationPreference_pkey" PRIMARY KEY ("userId")
);

-- CreateTable
CREATE TABLE "NotificationTemplate" (
    "id" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "data" JSONB,
    "deepLink" TEXT,
    "imageUrl" TEXT,
    "sound" TEXT,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "NotificationTemplate_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TemplateVariant" (
    "id" TEXT NOT NULL,
    "templateId" TEXT NOT NULL,
    "locale" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "data" JSONB,
    "deepLink" TEXT,
    "imageUrl" TEXT,
    "sound" TEXT,

    CONSTRAINT "TemplateVariant_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "NotificationCampaign" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "type" "CampaignType" NOT NULL DEFAULT 'ONE_OFF',
    "status" "CampaignStatus" NOT NULL DEFAULT 'SCHEDULED',
    "scheduledAt" TIMESTAMP(3),
    "cron" TEXT,
    "tz" TEXT,
    "audienceFilter" JSONB,
    "includeTopics" "NotificationTopic"[] DEFAULT ARRAY['MARKETING']::"NotificationTopic"[],
    "excludeTopics" "NotificationTopic"[] DEFAULT ARRAY[]::"NotificationTopic"[],
    "templateId" TEXT,
    "titleOverride" TEXT,
    "bodyOverride" TEXT,
    "data" JSONB,
    "deepLink" TEXT,
    "imageUrl" TEXT,
    "sound" TEXT,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "startedAt" TIMESTAMP(3),
    "completedAt" TIMESTAMP(3),
    "cancelledAt" TIMESTAMP(3),
    "lastError" TEXT,

    CONSTRAINT "NotificationCampaign_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CampaignRun" (
    "id" TEXT NOT NULL,
    "campaignId" TEXT NOT NULL,
    "plannedAt" TIMESTAMP(3) NOT NULL,
    "startedAt" TIMESTAMP(3),
    "completedAt" TIMESTAMP(3),
    "status" "CampaignStatus" NOT NULL DEFAULT 'SCHEDULED',
    "targetCount" INTEGER,
    "sentCount" INTEGER,
    "successCount" INTEGER,
    "failCount" INTEGER,
    "lastError" TEXT,
    "audienceSnapshot" JSONB,

    CONSTRAINT "CampaignRun_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "NotificationDelivery" (
    "id" TEXT NOT NULL,
    "campaignId" TEXT,
    "campaignRunId" TEXT,
    "userId" TEXT,
    "deviceTokenId" TEXT,
    "topic" "NotificationTopic",
    "locale" TEXT,
    "timezone" TEXT,
    "title" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "textByLang" JSONB,
    "dataJson" JSONB,
    "deepLink" TEXT,
    "imageUrl" TEXT,
    "sound" TEXT,
    "status" "DeliveryStatus" NOT NULL DEFAULT 'QUEUED',
    "providerMsgId" TEXT,
    "errorCode" TEXT,
    "errorMessage" TEXT,
    "queuedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "sendingAt" TIMESTAMP(3),
    "sentAt" TIMESTAMP(3),
    "deliveredAt" TIMESTAMP(3),
    "openedAt" TIMESTAMP(3),
    "dedupeKey" TEXT,
    "ttlSeconds" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "NotificationDelivery_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "P2POffer" (
    "id" TEXT NOT NULL,
    "ownerId" TEXT NOT NULL,
    "baseAsset" "P2PBaseAsset" NOT NULL,
    "quoteAsset" "P2PQuoteAsset" NOT NULL,
    "unitPrice" DECIMAL(65,30) NOT NULL,
    "totalQty" DECIMAL(65,30) NOT NULL,
    "remainingQty" DECIMAL(65,30) NOT NULL,
    "pendingQty" DECIMAL(65,30) NOT NULL DEFAULT 0,
    "flow" "P2PFlowKind" NOT NULL,
    "status" "P2POfferStatus" NOT NULL DEFAULT 'OPEN',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "P2POffer_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "P2PTrade" (
    "id" TEXT NOT NULL,
    "offerId" TEXT NOT NULL,
    "buyerId" TEXT NOT NULL,
    "flow" "P2PFlowKind" NOT NULL,
    "baseAsset" "P2PBaseAsset" NOT NULL,
    "quoteAsset" "P2PQuoteAsset" NOT NULL,
    "unitPrice" DECIMAL(65,30) NOT NULL,
    "qty" DECIMAL(65,30) NOT NULL,
    "grossQuoteAmount" DECIMAL(65,30) NOT NULL,
    "status" "P2PTradeStatus" NOT NULL DEFAULT 'PENDING',
    "dedupeKey" TEXT,
    "debitEntryId" TEXT,
    "creditEntryId" TEXT,
    "expiresAt" TIMESTAMP(3),
    "cancelReason" TEXT,
    "amountRaw" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "P2PTrade_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SubscriptionPlan" (
    "id" TEXT NOT NULL,
    "storeProductId" TEXT,
    "name" TEXT NOT NULL,
    "duration" "SubscriptionDuration" NOT NULL DEFAULT 'MONTHLY',
    "roleToAssignId" TEXT NOT NULL,
    "tierLevel" INTEGER NOT NULL DEFAULT 1,

    CONSTRAINT "SubscriptionPlan_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "UserSubscription" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "subscriptionPlanId" TEXT NOT NULL,
    "storeProductId" TEXT,
    "originalTransactionId" TEXT,
    "latestTransactionId" TEXT,
    "latestPurchaseAt" TIMESTAMP(3),
    "platform" "PaymentProvider" NOT NULL,
    "status" "SubscriptionStatus" NOT NULL DEFAULT 'ACTIVE',
    "startsAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiresAt" TIMESTAMP(3),
    "cancelledAt" TIMESTAMP(3),
    "graceStartedAt" TIMESTAMP(3),
    "grantAnchorAt" TIMESTAMP(3),
    "isAutoRenewing" BOOLEAN NOT NULL DEFAULT true,
    "isTest" BOOLEAN,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "UserSubscription_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SubscriptionGrantLog" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "subscriptionId" TEXT NOT NULL,
    "reason" "SubscriptionGrantReason" NOT NULL,
    "monthIndex" INTEGER NOT NULL,
    "tierLevel" INTEGER NOT NULL,
    "grantedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "priceMilliunits" INTEGER,
    "priceCurrency" TEXT,
    "revokedAt" TIMESTAMP(3),

    CONSTRAINT "SubscriptionGrantLog_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FightArena" (
    "id" TEXT NOT NULL,
    "gameId" TEXT,
    "symbol" TEXT NOT NULL,
    "status" "FightArenaStatus" NOT NULL DEFAULT 'ACTIVE',
    "hostId" TEXT NOT NULL,
    "winnerId" TEXT,
    "slotCount" INTEGER NOT NULL DEFAULT 6,
    "startedAt" TIMESTAMP(3),
    "completedAt" TIMESTAMP(3),
    "cancelledAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "FightArena_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FightArenaParticipant" (
    "id" TEXT NOT NULL,
    "fightArenaId" TEXT NOT NULL,
    "actorNumber" INTEGER NOT NULL DEFAULT 0,
    "userId" TEXT NOT NULL,
    "status" "FightArenaParticipantStatus" NOT NULL DEFAULT 'JOINED',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "FightArenaParticipant_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Mergefall" (
    "id" TEXT NOT NULL,
    "gameId" TEXT NOT NULL,
    "status" "MergefallStatus" NOT NULL DEFAULT 'ACTIVE',
    "userId" TEXT NOT NULL,
    "score" INTEGER NOT NULL DEFAULT 0,
    "scoreSnapshot" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "finishedAt" TIMESTAMP(3),
    "cancelledAt" TIMESTAMP(3),

    CONSTRAINT "Mergefall_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MineriftLeaderboard" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "periodType" "LeaderboardPeriodType" NOT NULL,
    "periodStart" TIMESTAMP(3) NOT NULL,
    "bestScoreMs" INTEGER NOT NULL,
    "bestScoredAt" TIMESTAMP(3) NOT NULL,
    "bestRankInRoom" INTEGER NOT NULL,
    "bestRoomId" TEXT NOT NULL,
    "playCount" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "MineriftLeaderboard_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FightArenaLeaderboard" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "periodType" "LeaderboardPeriodType" NOT NULL,
    "periodStart" TIMESTAMP(3) NOT NULL,
    "wins" INTEGER NOT NULL DEFAULT 0,
    "losses" INTEGER NOT NULL DEFAULT 0,
    "matches" INTEGER NOT NULL DEFAULT 0,
    "winRate" DECIMAL(10,4) NOT NULL DEFAULT 0,
    "lastMatchAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "FightArenaLeaderboard_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MergefallLeaderboard" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "periodType" "LeaderboardPeriodType" NOT NULL,
    "periodStart" TIMESTAMP(3) NOT NULL,
    "bestScore" INTEGER NOT NULL DEFAULT 0,
    "bestRunId" TEXT,
    "bestFinishedAt" TIMESTAMP(3),
    "playCount" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "MergefallLeaderboard_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MarketLeaderboard" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "periodType" "LeaderboardPeriodType" NOT NULL,
    "periodStart" TIMESTAMP(3) NOT NULL,
    "positionsCount" INTEGER NOT NULL DEFAULT 0,
    "sumPnlPercent" DECIMAL(36,4) NOT NULL DEFAULT 0,
    "avgPnlPercent" DECIMAL(36,4) NOT NULL DEFAULT 0,
    "lastPositionClosedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "MarketLeaderboard_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LfaLeaderboard" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "periodType" "LeaderboardPeriodType" NOT NULL,
    "periodStart" TIMESTAMP(3) NOT NULL,
    "bestScore" INTEGER NOT NULL DEFAULT 0,
    "mr" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "bestScoredAt" TIMESTAMP(3),
    "playCount" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "LfaLeaderboard_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RewardCampaign" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "type" "RewardCampaignType" NOT NULL DEFAULT 'NEW_USER_DAILY',
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "durationDays" INTEGER NOT NULL DEFAULT 30,
    "totalPotentialRewardUsd" DECIMAL(36,2) NOT NULL DEFAULT 0,
    "maxParticipants" INTEGER,
    "currentParticipants" INTEGER NOT NULL DEFAULT 0,
    "description" TEXT,
    "rewards" JSONB,
    "startsAt" TIMESTAMP(3),
    "endsAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "RewardCampaign_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RewardDailyTask" (
    "id" TEXT NOT NULL,
    "campaignId" TEXT NOT NULL,
    "dayIndex" INTEGER NOT NULL,
    "taskType" "RewardTaskType" NOT NULL,
    "taskParams" JSONB,
    "rewardUsd" DECIMAL(36,2) NOT NULL DEFAULT 0,
    "rewards" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "RewardDailyTask_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "UserRewardCampaign" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "campaignId" TEXT NOT NULL,
    "status" "UserRewardStatus" NOT NULL DEFAULT 'ACTIVE',
    "startDate" TIMESTAMP(3) NOT NULL,
    "endDate" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "UserRewardCampaign_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "UserRewardProgress" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "campaignId" TEXT NOT NULL,
    "userCampaignId" TEXT NOT NULL,
    "dayIndex" INTEGER NOT NULL,
    "date" TIMESTAMP(3) NOT NULL,
    "taskCompleted" BOOLEAN NOT NULL DEFAULT false,
    "completedAt" TIMESTAMP(3),
    "claimedAt" TIMESTAMP(3),
    "claimedAmountUsd" DECIMAL(36,2) NOT NULL DEFAULT 0,
    "meta" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "UserRewardProgress_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LFAScoreEntry" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "score" INTEGER NOT NULL,
    "mr" DOUBLE PRECISION NOT NULL,
    "scoredAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "LFAScoreEntry_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AppInfo" (
    "id" TEXT NOT NULL,
    "platform" "Platform" NOT NULL,
    "minVersion" TEXT NOT NULL,
    "currentVersion" TEXT NOT NULL,

    CONSTRAINT "AppInfo_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EarlyUserReward" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "segment" "EarlyUserSegment" NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "EarlyUserReward_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EarlyUserGrantAnchor" (
    "id" TEXT NOT NULL,
    "emailHash" TEXT NOT NULL,
    "segment" "EarlyUserSegment" NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "EarlyUserGrantAnchor_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Refund" (
    "id" TEXT NOT NULL,
    "purchaseId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "type" "PurchaseType" NOT NULL,
    "reason" "RefundReason" NOT NULL,
    "amount" DECIMAL(36,0),
    "currency" TEXT,
    "itemId" TEXT,
    "itemQuantity" INTEGER NOT NULL DEFAULT 1,
    "reversedAt" TIMESTAMP(3),
    "resultedInSuspension" BOOLEAN NOT NULL DEFAULT false,
    "balanceAfterRefund" DECIMAL(36,0),
    "quantityAfterRefund" INTEGER,
    "googleOrderId" TEXT,
    "notificationType" INTEGER,
    "processedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Refund_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MemoryCorePoolBalance" (
    "id" TEXT NOT NULL,
    "memoryCoreId" TEXT NOT NULL,
    "pool" "MemoryCorePool" NOT NULL,
    "p1xBalance" DECIMAL(36,0) NOT NULL DEFAULT 0,
    "p1xReserved" DECIMAL(36,0) NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "MemoryCorePoolBalance_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MemoryCoreDistribution" (
    "id" TEXT NOT NULL,
    "memoryCoreId" TEXT NOT NULL,
    "pool" "MemoryCorePool" NOT NULL,
    "percentage" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "MemoryCoreDistribution_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "UiErrorLog" (
    "id" TEXT NOT NULL,
    "userId" TEXT,
    "message" TEXT NOT NULL,
    "stack" TEXT,
    "url" TEXT,
    "userAgent" TEXT,
    "appVersion" TEXT,
    "locale" TEXT,
    "meta" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "UiErrorLog_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TechNetwork" (
    "id" TEXT NOT NULL,
    "baseItemId" TEXT NOT NULL,
    "quoteAsset" "NetworkQuoteAsset" NOT NULL,
    "quoteItemId" TEXT,
    "status" "TechNetworkStatus" NOT NULL DEFAULT 'ACTIVE',
    "minQuantity" INTEGER NOT NULL DEFAULT 1,
    "pricePrecision" INTEGER NOT NULL DEFAULT 2,
    "lastPrice" DECIMAL(36,6),
    "volume24h" DECIMAL(36,2) NOT NULL DEFAULT 0,
    "priceChange24h" DECIMAL(36,4) NOT NULL DEFAULT 0,
    "high24h" DECIMAL(36,6),
    "low24h" DECIMAL(36,6),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TechNetwork_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MarketDeployment" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "techNetworkId" TEXT NOT NULL,
    "side" "MarketDeploymentSide" NOT NULL,
    "type" "MarketDeploymentType" NOT NULL,
    "status" "MarketDeploymentStatus" NOT NULL DEFAULT 'OPEN',
    "price" DECIMAL(36,6),
    "quantity" INTEGER NOT NULL,
    "filledQuantity" INTEGER NOT NULL DEFAULT 0,
    "remainingQty" INTEGER NOT NULL,
    "expiresAt" TIMESTAMP(3),
    "reservedItemId" TEXT,
    "reservedAmount" DECIMAL(36,2),
    "maxPrice" DECIMAL(36,6),
    "minPrice" DECIMAL(36,6),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "filledAt" TIMESTAMP(3),
    "cancelledAt" TIMESTAMP(3),

    CONSTRAINT "MarketDeployment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MarketExchange" (
    "id" TEXT NOT NULL,
    "techNetworkId" TEXT NOT NULL,
    "buyOrderId" TEXT NOT NULL,
    "sellOrderId" TEXT NOT NULL,
    "buyerId" TEXT NOT NULL,
    "sellerId" TEXT NOT NULL,
    "price" DECIMAL(36,6) NOT NULL,
    "quantity" INTEGER NOT NULL,
    "totalAmount" DECIMAL(36,2) NOT NULL,
    "executedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "MarketExchange_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MarketItemReservation" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "itemId" TEXT NOT NULL,
    "userItemId" TEXT NOT NULL,
    "marketOrderId" TEXT NOT NULL,
    "quantity" INTEGER NOT NULL,
    "consumedQuantity" INTEGER NOT NULL DEFAULT 0,
    "status" "MarketItemReservationStatus" NOT NULL DEFAULT 'ACTIVE',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "MarketItemReservation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TradingBot" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "strategy" "BotStrategy" NOT NULL DEFAULT 'RANDOM_TRADER',
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "lastTradeAt" TIMESTAMP(3),
    "tradeCount" INTEGER NOT NULL DEFAULT 0,
    "config" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "targetItemId" TEXT,
    "targetAction" TEXT,
    "targetQuantity" INTEGER,
    "currentStep" TEXT,
    "planJson" JSONB,
    "lastGoalAt" TIMESTAMP(3),

    CONSTRAINT "TradingBot_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LeaderboardRewardConfig" (
    "id" TEXT NOT NULL,
    "leaderboardId" TEXT NOT NULL,
    "periodType" "LeaderboardPeriodType" NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "LeaderboardRewardConfig_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LeaderboardRewardTier" (
    "id" TEXT NOT NULL,
    "configId" TEXT NOT NULL,
    "minRank" INTEGER NOT NULL,
    "maxRank" INTEGER NOT NULL,
    "rewards" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "LeaderboardRewardTier_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LeaderboardRewardDistribution" (
    "id" TEXT NOT NULL,
    "leaderboardId" TEXT NOT NULL,
    "periodType" "LeaderboardPeriodType" NOT NULL,
    "periodStart" TIMESTAMP(3) NOT NULL,
    "processedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "status" TEXT NOT NULL,
    "meta" JSONB,

    CONSTRAINT "LeaderboardRewardDistribution_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "UserBadge" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "slot" INTEGER NOT NULL,
    "paragon" INTEGER NOT NULL DEFAULT 1000,
    "sourceItemIds" TEXT[],
    "selectedPassive" TEXT,
    "dormantNoticedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "UserBadge_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MemoryCoreLedger" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "operation" TEXT NOT NULL,
    "amount" DECIMAL(36,0) NOT NULL,
    "balanceAfter" DECIMAL(36,0) NOT NULL,
    "meta" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "MemoryCoreLedger_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ExchangeOrder" (
    "id" TEXT NOT NULL,
    "sellerId" TEXT NOT NULL,
    "buyerId" TEXT,
    "userItemId" TEXT NOT NULL,
    "itemId" TEXT NOT NULL,
    "priceP1x" INTEGER NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'LISTED',
    "listedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "soldAt" TIMESTAMP(3),

    CONSTRAINT "ExchangeOrder_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Prompt" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "technology" TEXT NOT NULL,
    "directive" TEXT NOT NULL,
    "baseEnergy" DECIMAL(36,0) NOT NULL,
    "keyboard" TEXT,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Prompt_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ActivePrompt" (
    "id" TEXT NOT NULL,
    "promptId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "blockchain" TEXT NOT NULL,
    "craftedP1x" DECIMAL(36,6) NOT NULL DEFAULT 0,
    "energyP1x" DECIMAL(36,6) NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'ACTIVE',
    "openedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "closedAt" TIMESTAMP(3),

    CONSTRAINT "ActivePrompt_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DailyMarketOffer" (
    "id" TEXT NOT NULL,
    "coin" TEXT NOT NULL,
    "side" TEXT NOT NULL,
    "sizeP1x" DECIMAL(36,6) NOT NULL,
    "leverage" INTEGER NOT NULL,
    "note" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "createdBy" TEXT,

    CONSTRAINT "DailyMarketOffer_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FeatureFlag" (
    "id" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT false,
    "rolloutPercent" INTEGER NOT NULL DEFAULT 100,
    "payload" JSONB,
    "description" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "FeatureFlag_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AnalyticsEvent" (
    "id" TEXT NOT NULL,
    "userId" TEXT,
    "name" TEXT NOT NULL,
    "props" JSONB,
    "sessionId" TEXT,
    "installId" TEXT,
    "platform" TEXT,
    "appVersion" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AnalyticsEvent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Experiment" (
    "id" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "status" "ExperimentStatus" NOT NULL DEFAULT 'DRAFT',
    "salt" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Experiment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ExperimentVariant" (
    "id" TEXT NOT NULL,
    "experimentId" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "weight" INTEGER NOT NULL,

    CONSTRAINT "ExperimentVariant_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "UserExperiment" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "experimentId" TEXT NOT NULL,
    "variantKey" TEXT NOT NULL,
    "assignedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "UserExperiment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "UserSegment" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "spendVelocityFlag" BOOLEAN NOT NULL DEFAULT false,
    "lifetimeSpendUsd" DECIMAL(20,2) NOT NULL DEFAULT 0,
    "lastActiveAt" TIMESTAMP(3),
    "computedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "UserSegment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EconomyMutation" (
    "id" TEXT NOT NULL,
    "idempotencyKey" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "source" TEXT NOT NULL,
    "deltaP1x" DECIMAL(36,6) NOT NULL DEFAULT 0,
    "deltaGold" INTEGER NOT NULL DEFAULT 0,
    "itemsJson" JSONB,
    "refId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deltaKeyUnits" BIGINT NOT NULL DEFAULT 0,

    CONSTRAINT "EconomyMutation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "UserTrialGrant" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "tierLevel" INTEGER NOT NULL,
    "usesTotal" INTEGER NOT NULL,
    "usesRemaining" INTEGER NOT NULL,
    "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "endsAt" TIMESTAMP(3),
    "completedAt" TIMESTAMP(3),
    "mutationId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "UserTrialGrant_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PackDefinition" (
    "id" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "appleProductId" TEXT NOT NULL,
    "googleProductId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "gold" INTEGER NOT NULL DEFAULT 0,
    "itemsJson" JSONB,
    "priceUsd" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "active" BOOLEAN NOT NULL DEFAULT false,
    "founderWindowHours" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PackDefinition_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DailyReturnClaim" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "dayKeyUtc" TIMESTAMP(3) NOT NULL,
    "cycleDay" INTEGER NOT NULL,
    "streak" INTEGER NOT NULL,
    "gold" INTEGER NOT NULL DEFAULT 0,
    "itemsJson" JSONB,
    "mutationId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "DailyReturnClaim_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DailyReturnSlot" (
    "id" TEXT NOT NULL,
    "day" INTEGER NOT NULL,
    "gold" INTEGER NOT NULL DEFAULT 0,
    "itemsJson" JSONB,
    "milestone" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "DailyReturnSlot_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "OfferTemplate" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "line" TEXT,
    "payloadJson" JSONB,
    "priority" INTEGER NOT NULL DEFAULT 100,
    "active" BOOLEAN NOT NULL DEFAULT false,
    "windowHours" INTEGER,
    "segmentJson" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "OfferTemplate_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "UserOfferState" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "templateId" TEXT NOT NULL,
    "firstShownAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastShownAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "impressions" INTEGER NOT NULL DEFAULT 1,
    "endsAt" TIMESTAMP(3),
    "purchasedAt" TIMESTAMP(3),

    CONSTRAINT "UserOfferState_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "OfferEvent" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "templateCode" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "OfferEvent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "QuestDefinition" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "line" TEXT,
    "metric" TEXT NOT NULL,
    "target" INTEGER NOT NULL,
    "rewardGold" INTEGER NOT NULL DEFAULT 0,
    "rewardItemsJson" JSONB,
    "cadence" TEXT NOT NULL DEFAULT 'DAILY',
    "active" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "QuestDefinition_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "UserQuestAssignment" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "questId" TEXT NOT NULL,
    "dayKeyUtc" TIMESTAMP(3) NOT NULL,
    "progress" INTEGER NOT NULL DEFAULT 0,
    "target" INTEGER NOT NULL,
    "completedAt" TIMESTAMP(3),
    "claimedAt" TIMESTAMP(3),
    "mutationId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "UserQuestAssignment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FightArenaRun" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "kataId" TEXT NOT NULL,
    "chartVersion" INTEGER NOT NULL,
    "dayKeyUtc" TIMESTAMP(3) NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "tapeJson" JSONB,
    "score" INTEGER NOT NULL DEFAULT 0,
    "scorePercent" INTEGER NOT NULL DEFAULT 0,
    "band" TEXT,
    "perfects" INTEGER NOT NULL DEFAULT 0,
    "hits" INTEGER NOT NULL DEFAULT 0,
    "misses" INTEGER NOT NULL DEFAULT 0,
    "rewardGold" INTEGER NOT NULL DEFAULT 0,
    "rewardSlot" INTEGER,
    "mutationId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "finishedAt" TIMESTAMP(3),

    CONSTRAINT "FightArenaRun_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FightKataProgress" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "kataId" TEXT NOT NULL,
    "bestScore" INTEGER NOT NULL DEFAULT 0,
    "bestBand" TEXT,
    "bestTapeJson" JSONB,
    "clears" INTEGER NOT NULL DEFAULT 0,
    "firstClearAt" TIMESTAMP(3),
    "playCount" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "FightKataProgress_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SeasonDefinition" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'SCHEDULED',
    "active" BOOLEAN NOT NULL DEFAULT false,
    "startsAt" TIMESTAMP(3) NOT NULL,
    "endsAt" TIMESTAMP(3) NOT NULL,
    "xpPerTier" INTEGER NOT NULL DEFAULT 400,
    "maxTier" INTEGER NOT NULL DEFAULT 50,
    "premiumPackKey" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SeasonDefinition_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SeasonRewardTier" (
    "id" TEXT NOT NULL,
    "seasonId" TEXT NOT NULL,
    "tier" INTEGER NOT NULL,
    "track" TEXT NOT NULL,
    "deltaGold" INTEGER NOT NULL DEFAULT 0,
    "itemsJson" JSONB,
    "label" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SeasonRewardTier_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "UserSeasonProgress" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "seasonId" TEXT NOT NULL,
    "xp" INTEGER NOT NULL DEFAULT 0,
    "premium" BOOLEAN NOT NULL DEFAULT false,
    "premiumTxId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "UserSeasonProgress_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "UserSeasonRewardClaim" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "seasonId" TEXT NOT NULL,
    "tier" INTEGER NOT NULL,
    "track" TEXT NOT NULL,
    "mutationId" TEXT,
    "claimedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "UserSeasonRewardClaim_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SeasonXpEvent" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "seasonId" TEXT NOT NULL,
    "metric" TEXT NOT NULL,
    "xp" INTEGER NOT NULL,
    "dayKeyUtc" TIMESTAMP(3) NOT NULL,
    "dedupeKey" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SeasonXpEvent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LiveEvent" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "theme" TEXT,
    "type" TEXT NOT NULL,
    "scoreMetric" TEXT,
    "status" TEXT NOT NULL DEFAULT 'SCHEDULED',
    "active" BOOLEAN NOT NULL DEFAULT false,
    "startsAt" TIMESTAMP(3) NOT NULL,
    "endsAt" TIMESTAMP(3) NOT NULL,
    "rewardConfigJson" JSONB,
    "goalTarget" INTEGER,
    "settledAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "LiveEvent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "UserLiveEventEntry" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "eventId" TEXT NOT NULL,
    "score" INTEGER NOT NULL DEFAULT 0,
    "enrolledAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "settledRank" INTEGER,
    "mutationId" TEXT,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "UserLiveEventEntry_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "VipTierConfig" (
    "id" TEXT NOT NULL,
    "tier" INTEGER NOT NULL,
    "name" TEXT NOT NULL,
    "minPoints" INTEGER NOT NULL,
    "frameMotif" TEXT,
    "color" TEXT,
    "monthlyStipendGold" INTEGER NOT NULL DEFAULT 0,
    "active" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "VipTierConfig_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "UserVipStatus" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "lifetimePoints" INTEGER NOT NULL DEFAULT 0,
    "tier" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "UserVipStatus_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "VipPointsLedger" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "points" INTEGER NOT NULL,
    "source" TEXT NOT NULL,
    "refId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "VipPointsLedger_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "VipPerkGrantLog" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "perkType" TEXT NOT NULL,
    "periodKey" TEXT NOT NULL,
    "gold" INTEGER NOT NULL DEFAULT 0,
    "mutationId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "VipPerkGrantLog_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "OrderContribution" (
    "id" TEXT NOT NULL,
    "order" TEXT NOT NULL,
    "weekKey" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "points" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "OrderContribution_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "OrderFeedEvent" (
    "id" TEXT NOT NULL,
    "order" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "username" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "OrderFeedEvent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "OrderConvergenceResult" (
    "id" TEXT NOT NULL,
    "weekKey" TEXT NOT NULL,
    "winningOrder" TEXT NOT NULL,
    "winningPerCapita" INTEGER NOT NULL DEFAULT 0,
    "memberCount" INTEGER NOT NULL DEFAULT 0,
    "rewardedCount" INTEGER NOT NULL DEFAULT 0,
    "settledAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "OrderConvergenceResult_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "UserOrderCrest" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "weekKey" TEXT NOT NULL,
    "order" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "UserOrderCrest_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "OrderMembership" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "order" TEXT NOT NULL,
    "joinedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "OrderMembership_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TmeState" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "streakDays" INTEGER NOT NULL DEFAULT 1,
    "willDays" INTEGER NOT NULL DEFAULT 1,
    "sessionTarget" INTEGER NOT NULL DEFAULT 1,
    "extraTarget" INTEGER NOT NULL DEFAULT 1,
    "crestRun" INTEGER NOT NULL DEFAULT 0,
    "crestLifetime" INTEGER NOT NULL DEFAULT 0,
    "debt" INTEGER NOT NULL DEFAULT 0,
    "mindScore" INTEGER NOT NULL DEFAULT 1,
    "league" INTEGER NOT NULL DEFAULT 1,
    "peakLeague" INTEGER NOT NULL DEFAULT 1,
    "leagueSlipping" BOOLEAN NOT NULL DEFAULT false,
    "dayAnchorHourUtc" INTEGER,
    "currentDayKeyUtc" TIMESTAMP(3),
    "nextRollAt" TIMESTAMP(3),
    "lastRollDayUtc" TIMESTAMP(3),
    "standLifetime" INTEGER NOT NULL DEFAULT 0,
    "standRun" INTEGER NOT NULL DEFAULT 0,
    "standPeak" INTEGER NOT NULL DEFAULT 0,
    "lastStandAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TmeState_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TmeDay" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "dayKeyUtc" TIMESTAMP(3) NOT NULL,
    "planVolume" INTEGER NOT NULL,
    "sessionsToday" INTEGER NOT NULL,
    "sessionTargetSnap" INTEGER NOT NULL,
    "extraTargetSnap" INTEGER NOT NULL,
    "movements" INTEGER NOT NULL DEFAULT 0,
    "extras" INTEGER NOT NULL DEFAULT 0,
    "sittingStartedAt" TIMESTAMP(3),
    "sittingVolume" INTEGER NOT NULL DEFAULT 0,
    "sittingSteps" INTEGER NOT NULL DEFAULT 0,
    "sittingReached" BOOLEAN NOT NULL DEFAULT false,
    "sittingQualified" BOOLEAN NOT NULL DEFAULT false,
    "sittingsReached" INTEGER NOT NULL DEFAULT 0,
    "sittingsQualified" INTEGER NOT NULL DEFAULT 0,
    "crestDay" INTEGER NOT NULL DEFAULT 0,
    "crestVolumeDay" INTEGER NOT NULL DEFAULT 0,
    "gathered" BOOLEAN NOT NULL DEFAULT false,
    "gatheredHeld" BOOLEAN NOT NULL DEFAULT false,
    "planMet" BOOLEAN NOT NULL DEFAULT false,
    "debtWritten" INTEGER NOT NULL DEFAULT 0,
    "debtPaid" INTEGER NOT NULL DEFAULT 0,
    "lastMovementAt" TIMESTAMP(3),
    "standProofs" INTEGER NOT NULL DEFAULT 0,
    "closedAt" TIMESTAMP(3),

    CONSTRAINT "TmeDay_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TmeStandAttempt" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "techNetworkId" TEXT NOT NULL,
    "sourceKind" TEXT NOT NULL,
    "sourceId" TEXT NOT NULL,
    "openedAt" TIMESTAMP(3) NOT NULL,
    "price" DECIMAL(36,6),
    "refPrice" DECIMAL(36,6),
    "sane" BOOLEAN NOT NULL DEFAULT false,
    "outcome" TEXT NOT NULL DEFAULT 'PENDING',
    "heldMs" INTEGER NOT NULL DEFAULT 0,
    "resolvedAt" TIMESTAMP(3),
    "chainIndex" INTEGER NOT NULL DEFAULT 1,
    "chainedAt" TIMESTAMP(3),
    "creditedAt" TIMESTAMP(3),
    "dayKeyUtc" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TmeStandAttempt_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TmeSealGrant" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "sealCode" TEXT NOT NULL,
    "dayKeyUtc" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TmeSealGrant_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ContentTranslation" (
    "id" TEXT NOT NULL,
    "entityType" TEXT NOT NULL,
    "entityId" TEXT NOT NULL,
    "locale" TEXT NOT NULL,
    "field" TEXT NOT NULL,
    "value" TEXT NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ContentTranslation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MarketingConsent" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "grantedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "textVersion" TEXT NOT NULL,
    "source" TEXT NOT NULL,
    "iysUploadedAt" TIMESTAMP(3),
    "revokedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "MarketingConsent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ChatMessage" (
    "id" TEXT NOT NULL,
    "channel" TEXT NOT NULL,
    "senderId" TEXT NOT NULL,
    "body" VARCHAR(300) NOT NULL,
    "hiddenAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ChatMessage_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ChatRead" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "channel" TEXT NOT NULL,
    "lastReadAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ChatRead_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "UserBlock" (
    "id" TEXT NOT NULL,
    "blockerId" TEXT NOT NULL,
    "blockedId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "UserBlock_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ChatReport" (
    "id" TEXT NOT NULL,
    "messageId" TEXT NOT NULL,
    "reporterId" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ChatReport_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Barter" (
    "id" TEXT NOT NULL,
    "fromUserId" TEXT NOT NULL,
    "toUserId" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "fromLocked" BOOLEAN NOT NULL DEFAULT false,
    "toLocked" BOOLEAN NOT NULL DEFAULT false,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "completedAt" TIMESTAMP(3),

    CONSTRAINT "Barter_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BarterItem" (
    "id" TEXT NOT NULL,
    "barterId" TEXT NOT NULL,
    "ownerId" TEXT NOT NULL,
    "userItemId" TEXT NOT NULL,
    "itemId" TEXT NOT NULL,
    "quantity" INTEGER NOT NULL,

    CONSTRAINT "BarterItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Clash" (
    "id" TEXT NOT NULL,
    "playerAId" TEXT NOT NULL,
    "playerBId" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "seed" TEXT NOT NULL,
    "turn" INTEGER NOT NULL DEFAULT 1,
    "raises" INTEGER NOT NULL DEFAULT 0,
    "aRaised" BOOLEAN NOT NULL DEFAULT false,
    "bRaised" BOOLEAN NOT NULL DEFAULT false,
    "aSubmitted" INTEGER NOT NULL DEFAULT 0,
    "bSubmitted" INTEGER NOT NULL DEFAULT 0,
    "aRetreatedAt" TIMESTAMP(3),
    "bRetreatedAt" TIMESTAMP(3),
    "winnerId" TEXT,
    "stakeAwarded" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "completedAt" TIMESTAMP(3),

    CONSTRAINT "Clash_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ClashPlay" (
    "id" TEXT NOT NULL,
    "clashId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "turn" INTEGER NOT NULL,
    "cardKey" TEXT NOT NULL,
    "slot" INTEGER NOT NULL,
    "cost" INTEGER NOT NULL,
    "power" INTEGER NOT NULL,

    CONSTRAINT "ClashPlay_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ClashQueue" (
    "userId" TEXT NOT NULL,
    "joinedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "points" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "ClashQueue_pkey" PRIMARY KEY ("userId")
);

-- CreateTable
CREATE TABLE "ClashRank" (
    "userId" TEXT NOT NULL,
    "points" INTEGER NOT NULL DEFAULT 0,
    "wins" INTEGER NOT NULL DEFAULT 0,
    "losses" INTEGER NOT NULL DEFAULT 0,
    "draws" INTEGER NOT NULL DEFAULT 0,
    "retreats" INTEGER NOT NULL DEFAULT 0,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ClashRank_pkey" PRIMARY KEY ("userId")
);

-- CreateIndex
CREATE UNIQUE INDEX "Configuration_key_key" ON "Configuration"("key");

-- CreateIndex
CREATE INDEX "RefinementLevelConfig_refinementConfigId_idx" ON "RefinementLevelConfig"("refinementConfigId");

-- CreateIndex
CREATE UNIQUE INDEX "RefinementLevelConfig_refinementConfigId_targetLevel_key" ON "RefinementLevelConfig"("refinementConfigId", "targetLevel");

-- CreateIndex
CREATE UNIQUE INDEX "User_username_key" ON "User"("username");

-- CreateIndex
CREATE UNIQUE INDEX "User_email_key" ON "User"("email");

-- CreateIndex
CREATE INDEX "User_isGuest_idx" ON "User"("isGuest");

-- CreateIndex
CREATE UNIQUE INDEX "MemoryCore_userId_key" ON "MemoryCore"("userId");

-- CreateIndex
CREATE INDEX "MemoryCoreTransaction_memoryCoreId_type_idx" ON "MemoryCoreTransaction"("memoryCoreId", "type");

-- CreateIndex
CREATE INDEX "MemoryCoreTransaction_referenceId_idx" ON "MemoryCoreTransaction"("referenceId");

-- CreateIndex
CREATE INDEX "MemoryCoreTransaction_createdAt_idx" ON "MemoryCoreTransaction"("createdAt");

-- CreateIndex
CREATE INDEX "MemoryCoreSnapshot_memoryCoreId_idx" ON "MemoryCoreSnapshot"("memoryCoreId");

-- CreateIndex
CREATE UNIQUE INDEX "MemoryCoreSnapshot_memoryCoreId_snapshotDate_key" ON "MemoryCoreSnapshot"("memoryCoreId", "snapshotDate");

-- CreateIndex
CREATE UNIQUE INDEX "Role_name_key" ON "Role"("name");

-- CreateIndex
CREATE UNIQUE INDEX "UserRole_userId_roleId_key" ON "UserRole"("userId", "roleId");

-- CreateIndex
CREATE UNIQUE INDEX "Permission_resourceName_action_key" ON "Permission"("resourceName", "action");

-- CreateIndex
CREATE UNIQUE INDEX "Item_itemCode_key" ON "Item"("itemCode");

-- CreateIndex
CREATE UNIQUE INDEX "Category_name_key" ON "Category"("name");

-- CreateIndex
CREATE INDEX "idx_useritem_user_item" ON "UserItem"("userId", "itemId");

-- CreateIndex
CREATE UNIQUE INDEX "UserItem_userId_itemId_level_key" ON "UserItem"("userId", "itemId", "level");

-- CreateIndex
CREATE INDEX "UserItemEquipment_userId_gameSlug_idx" ON "UserItemEquipment"("userId", "gameSlug");

-- CreateIndex
CREATE UNIQUE INDEX "UserItemEquipment_userId_gameSlug_slot_key" ON "UserItemEquipment"("userId", "gameSlug", "slot");

-- CreateIndex
CREATE UNIQUE INDEX "UserItemEquipment_userItemId_gameSlug_key" ON "UserItemEquipment"("userItemId", "gameSlug");

-- CreateIndex
CREATE UNIQUE INDEX "Game_slug_key" ON "Game"("slug");

-- CreateIndex
CREATE UNIQUE INDEX "Game_gameCode_key" ON "Game"("gameCode");

-- CreateIndex
CREATE UNIQUE INDEX "StoreProduct_internalId_key" ON "StoreProduct"("internalId");

-- CreateIndex
CREATE UNIQUE INDEX "StoreProduct_googleProductId_key" ON "StoreProduct"("googleProductId");

-- CreateIndex
CREATE UNIQUE INDEX "StoreProduct_appleProductId_key" ON "StoreProduct"("appleProductId");

-- CreateIndex
CREATE UNIQUE INDEX "TopUp_storeProductId_key" ON "TopUp"("storeProductId");

-- CreateIndex
CREATE INDEX "CaravanItem_storeProductId_startsAt_idx" ON "CaravanItem"("storeProductId", "startsAt");

-- CreateIndex
CREATE INDEX "CaravanItem_startsAt_endsAt_idx" ON "CaravanItem"("startsAt", "endsAt");

-- CreateIndex
CREATE INDEX "CaravanItem_liveEventId_idx" ON "CaravanItem"("liveEventId");

-- CreateIndex
CREATE UNIQUE INDEX "CaravanItem_itemId_startsAt_endsAt_key" ON "CaravanItem"("itemId", "startsAt", "endsAt");

-- CreateIndex
CREATE INDEX "PurchaseArchive_originalTransactionId_idx" ON "PurchaseArchive"("originalTransactionId");

-- CreateIndex
CREATE INDEX "PurchaseArchive_transactionId_idx" ON "PurchaseArchive"("transactionId");

-- CreateIndex
CREATE INDEX "PurchaseArchive_archivedAt_idx" ON "PurchaseArchive"("archivedAt");

-- CreateIndex
CREATE INDEX "PurchaseIncident_transactionId_idx" ON "PurchaseIncident"("transactionId");

-- CreateIndex
CREATE INDEX "PurchaseIncident_userId_createdAt_idx" ON "PurchaseIncident"("userId", "createdAt");

-- CreateIndex
CREATE INDEX "PurchaseIncident_resolvedAt_idx" ON "PurchaseIncident"("resolvedAt");

-- CreateIndex
CREATE INDEX "Purchase_userId_idx" ON "Purchase"("userId");

-- CreateIndex
CREATE INDEX "Purchase_caravanItemId_idx" ON "Purchase"("caravanItemId");

-- CreateIndex
CREATE INDEX "Purchase_topupId_idx" ON "Purchase"("topupId");

-- CreateIndex
CREATE INDEX "Purchase_packId_idx" ON "Purchase"("packId");

-- CreateIndex
CREATE INDEX "Purchase_status_idx" ON "Purchase"("status");

-- CreateIndex
CREATE INDEX "Purchase_status_createdAt_idx" ON "Purchase"("status", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "Purchase_provider_transactionId_key" ON "Purchase"("provider", "transactionId");

-- CreateIndex
CREATE INDEX "idx_storeitem_createdAt_id" ON "StoreItem"("createdAt", "id");

-- CreateIndex
CREATE INDEX "idx_storeitem_soldAt_id" ON "StoreItem"("soldAt", "id");

-- CreateIndex
CREATE INDEX "idx_storeitem_userItemId" ON "StoreItem"("userItemId");

-- CreateIndex
CREATE INDEX "idx_storeitem_seller_createdAt_id" ON "StoreItem"("sellerId", "createdAt", "id");

-- CreateIndex
CREATE INDEX "idx_storeitem_status_createdAt_id" ON "StoreItem"("status", "createdAt", "id");

-- CreateIndex
CREATE INDEX "UserItemReservation_userId_itemId_status_idx" ON "UserItemReservation"("userId", "itemId", "status");

-- CreateIndex
CREATE INDEX "UserItemReservation_storeItemId_idx" ON "UserItemReservation"("storeItemId");

-- CreateIndex
CREATE INDEX "idx_useritemreservation_useritem_status" ON "UserItemReservation"("userItemId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "UserItemReservation_storeItemId_key" ON "UserItemReservation"("storeItemId");

-- CreateIndex
CREATE UNIQUE INDEX "StoreItemBid_storeItemId_bidderId_key" ON "StoreItemBid"("storeItemId", "bidderId");

-- CreateIndex
CREATE UNIQUE INDEX "PreRegistrationRequest_email_key" ON "PreRegistrationRequest"("email");

-- CreateIndex
CREATE UNIQUE INDEX "PreRegistrationRequest_tokenHash_key" ON "PreRegistrationRequest"("tokenHash");

-- CreateIndex
CREATE INDEX "PreRegistrationRequest_email_idx" ON "PreRegistrationRequest"("email");

-- CreateIndex
CREATE INDEX "PreRegistrationRequest_tokenHash_idx" ON "PreRegistrationRequest"("tokenHash");

-- CreateIndex
CREATE UNIQUE INDEX "PreRegistration_email_key" ON "PreRegistration"("email");

-- CreateIndex
CREATE INDEX "StoreSale_sellerId_createdAt_idx" ON "StoreSale"("sellerId", "createdAt");

-- CreateIndex
CREATE INDEX "StoreSale_buyerId_createdAt_idx" ON "StoreSale"("buyerId", "createdAt");

-- CreateIndex
CREATE INDEX "idx_storesales_createdAt_id" ON "StoreSale"("createdAt", "id");

-- CreateIndex
CREATE UNIQUE INDEX "StoreSale_storeItemId_key" ON "StoreSale"("storeItemId");

-- CreateIndex
CREATE UNIQUE INDEX "StoreSale_sellerId_buyerId_storeItemId_key" ON "StoreSale"("sellerId", "buyerId", "storeItemId");

-- CreateIndex
CREATE UNIQUE INDEX "Room_photonRoomId_key" ON "Room"("photonRoomId");

-- CreateIndex
CREATE INDEX "Room_status_idx" ON "Room"("status");

-- CreateIndex
CREATE INDEX "Room_gameId_idx" ON "Room"("gameId");

-- CreateIndex
CREATE UNIQUE INDEX "Participant_photonRoomId_userId_key" ON "Participant"("photonRoomId", "userId");

-- CreateIndex
CREATE UNIQUE INDEX "Participant_photonRoomId_actorNumber_key" ON "Participant"("photonRoomId", "actorNumber");

-- CreateIndex
CREATE INDEX "RoomInvite_toUserId_status_idx" ON "RoomInvite"("toUserId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "RoomInvite_photonRoomId_toUserId_key" ON "RoomInvite"("photonRoomId", "toUserId");

-- CreateIndex
CREATE INDEX "RiftKey_userId_idx" ON "RiftKey"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "RiftKey_userId_tier_key" ON "RiftKey"("userId", "tier");

-- CreateIndex
CREATE UNIQUE INDEX "ParticipantEquipmentItem_participantId_userItemId_key" ON "ParticipantEquipmentItem"("participantId", "userItemId");

-- CreateIndex
CREATE UNIQUE INDEX "ApiKey_saltLookup_key" ON "ApiKey"("saltLookup");

-- CreateIndex
CREATE INDEX "FriendRequest_requesterId_status_idx" ON "FriendRequest"("requesterId", "status");

-- CreateIndex
CREATE INDEX "FriendRequest_addresseeId_status_idx" ON "FriendRequest"("addresseeId", "status");

-- CreateIndex
CREATE INDEX "FriendRequest_createdAt_id_idx" ON "FriendRequest"("createdAt", "id");

-- CreateIndex
CREATE INDEX "FriendRequest_addresseeId_status_createdAt_id_idx" ON "FriendRequest"("addresseeId", "status", "createdAt", "id");

-- CreateIndex
CREATE INDEX "FriendRequest_requesterId_status_createdAt_id_idx" ON "FriendRequest"("requesterId", "status", "createdAt", "id");

-- CreateIndex
CREATE UNIQUE INDEX "FriendRequest_requesterId_addresseeId_key" ON "FriendRequest"("requesterId", "addresseeId");

-- CreateIndex
CREATE INDEX "Deployment_userId_status_idx" ON "Deployment"("userId", "status");

-- CreateIndex
CREATE INDEX "Deployment_symbol_status_idx" ON "Deployment"("symbol", "status");

-- CreateIndex
CREATE INDEX "ActiveMission_userId_status_idx" ON "ActiveMission"("userId", "status");

-- CreateIndex
CREATE INDEX "ActiveMission_symbol_status_idx" ON "ActiveMission"("symbol", "status");

-- CreateIndex
CREATE INDEX "ActiveMission_userId_status_actioned_idx" ON "ActiveMission"("userId", "status", "actioned");

-- CreateIndex
CREATE UNIQUE INDEX "ActiveMission_orderId_key" ON "ActiveMission"("orderId");

-- CreateIndex
CREATE INDEX "FavoriteCoin_userId_idx" ON "FavoriteCoin"("userId");

-- CreateIndex
CREATE INDEX "FavoriteCoin_userId_createdAt_idx" ON "FavoriteCoin"("userId", "createdAt");

-- CreateIndex
CREATE INDEX "MissionCycle_missionId_idx" ON "MissionCycle"("missionId");

-- CreateIndex
CREATE INDEX "MissionCycle_status_startedAt_idx" ON "MissionCycle"("status", "startedAt");

-- CreateIndex
CREATE UNIQUE INDEX "MissionCycleAsset_cycleId_symbol_key" ON "MissionCycleAsset"("cycleId", "symbol");

-- CreateIndex
CREATE INDEX "UserMissionSession_userId_status_playerEntryAt_idx" ON "UserMissionSession"("userId", "status", "playerEntryAt");

-- CreateIndex
CREATE UNIQUE INDEX "UserMissionSession_userId_cycleId_key" ON "UserMissionSession"("userId", "cycleId");

-- CreateIndex
CREATE INDEX "MissionReaction_missionId_idx" ON "MissionReaction"("missionId");

-- CreateIndex
CREATE UNIQUE INDEX "MissionReaction_userId_missionId_key" ON "MissionReaction"("userId", "missionId");

-- CreateIndex
CREATE UNIQUE INDEX "UserMissionProgress_userId_key" ON "UserMissionProgress"("userId");

-- CreateIndex
CREATE INDEX "UserMissionProgress_currentStreak_idx" ON "UserMissionProgress"("currentStreak");

-- CreateIndex
CREATE INDEX "UserMissionProgress_longestStreak_idx" ON "UserMissionProgress"("longestStreak");

-- CreateIndex
CREATE INDEX "MissionCycleSnapshot_cycleId_idx" ON "MissionCycleSnapshot"("cycleId");

-- CreateIndex
CREATE UNIQUE INDEX "DeviceToken_token_key" ON "DeviceToken"("token");

-- CreateIndex
CREATE INDEX "DeviceToken_userId_idx" ON "DeviceToken"("userId");

-- CreateIndex
CREATE INDEX "DeviceToken_platform_idx" ON "DeviceToken"("platform");

-- CreateIndex
CREATE UNIQUE INDEX "NotificationTemplate_key_key" ON "NotificationTemplate"("key");

-- CreateIndex
CREATE UNIQUE INDEX "TemplateVariant_templateId_locale_key" ON "TemplateVariant"("templateId", "locale");

-- CreateIndex
CREATE INDEX "NotificationCampaign_status_scheduledAt_idx" ON "NotificationCampaign"("status", "scheduledAt");

-- CreateIndex
CREATE INDEX "CampaignRun_campaignId_idx" ON "CampaignRun"("campaignId");

-- CreateIndex
CREATE INDEX "CampaignRun_plannedAt_idx" ON "CampaignRun"("plannedAt");

-- CreateIndex
CREATE INDEX "NotificationDelivery_userId_idx" ON "NotificationDelivery"("userId");

-- CreateIndex
CREATE INDEX "NotificationDelivery_deviceTokenId_idx" ON "NotificationDelivery"("deviceTokenId");

-- CreateIndex
CREATE INDEX "NotificationDelivery_status_queuedAt_idx" ON "NotificationDelivery"("status", "queuedAt");

-- CreateIndex
CREATE INDEX "NotificationDelivery_sentAt_idx" ON "NotificationDelivery"("sentAt");

-- CreateIndex
CREATE UNIQUE INDEX "notification_dedupe_unique" ON "NotificationDelivery"("dedupeKey");

-- CreateIndex
CREATE INDEX "P2POffer_ownerId_status_idx" ON "P2POffer"("ownerId", "status");

-- CreateIndex
CREATE INDEX "P2POffer_baseAsset_quoteAsset_status_idx" ON "P2POffer"("baseAsset", "quoteAsset", "status");

-- CreateIndex
CREATE INDEX "P2PTrade_offerId_status_idx" ON "P2PTrade"("offerId", "status");

-- CreateIndex
CREATE INDEX "P2PTrade_buyerId_status_idx" ON "P2PTrade"("buyerId", "status");

-- CreateIndex
CREATE INDEX "P2PTrade_flow_status_idx" ON "P2PTrade"("flow", "status");

-- CreateIndex
CREATE UNIQUE INDEX "P2PTrade_dedupeKey_key" ON "P2PTrade"("dedupeKey");

-- CreateIndex
CREATE UNIQUE INDEX "SubscriptionPlan_storeProductId_key" ON "SubscriptionPlan"("storeProductId");

-- CreateIndex
CREATE UNIQUE INDEX "UserSubscription_originalTransactionId_key" ON "UserSubscription"("originalTransactionId");

-- CreateIndex
CREATE INDEX "UserSubscription_userId_status_idx" ON "UserSubscription"("userId", "status");

-- CreateIndex
CREATE INDEX "UserSubscription_expiresAt_idx" ON "UserSubscription"("expiresAt");

-- CreateIndex
CREATE INDEX "UserSubscription_subscriptionPlanId_idx" ON "UserSubscription"("subscriptionPlanId");

-- CreateIndex
CREATE INDEX "SubscriptionGrantLog_userId_idx" ON "SubscriptionGrantLog"("userId");

-- CreateIndex
CREATE INDEX "SubscriptionGrantLog_grantedAt_idx" ON "SubscriptionGrantLog"("grantedAt");

-- CreateIndex
CREATE UNIQUE INDEX "SubscriptionGrantLog_subscriptionId_reason_monthIndex_key" ON "SubscriptionGrantLog"("subscriptionId", "reason", "monthIndex");

-- CreateIndex
CREATE INDEX "FightArena_status_idx" ON "FightArena"("status");

-- CreateIndex
CREATE INDEX "FightArena_winnerId_idx" ON "FightArena"("winnerId");

-- CreateIndex
CREATE INDEX "FightArena_symbol_status_idx" ON "FightArena"("symbol", "status");

-- CreateIndex
CREATE UNIQUE INDEX "FightArenaParticipant_fightArenaId_userId_key" ON "FightArenaParticipant"("fightArenaId", "userId");

-- CreateIndex
CREATE UNIQUE INDEX "FightArenaParticipant_fightArenaId_actorNumber_key" ON "FightArenaParticipant"("fightArenaId", "actorNumber");

-- CreateIndex
CREATE INDEX "Mergefall_userId_status_idx" ON "Mergefall"("userId", "status");

-- CreateIndex
CREATE INDEX "MineriftLeaderboard_periodType_periodStart_idx" ON "MineriftLeaderboard"("periodType", "periodStart");

-- CreateIndex
CREATE INDEX "MineriftLeaderboard_bestScoreMs_bestScoredAt_idx" ON "MineriftLeaderboard"("bestScoreMs", "bestScoredAt");

-- CreateIndex
CREATE UNIQUE INDEX "MineriftLeaderboard_userId_periodType_periodStart_key" ON "MineriftLeaderboard"("userId", "periodType", "periodStart");

-- CreateIndex
CREATE INDEX "FightArenaLeaderboard_periodType_periodStart_idx" ON "FightArenaLeaderboard"("periodType", "periodStart");

-- CreateIndex
CREATE INDEX "FightArenaLeaderboard_winRate_matches_idx" ON "FightArenaLeaderboard"("winRate", "matches");

-- CreateIndex
CREATE UNIQUE INDEX "FightArenaLeaderboard_userId_periodType_periodStart_key" ON "FightArenaLeaderboard"("userId", "periodType", "periodStart");

-- CreateIndex
CREATE INDEX "MergefallLeaderboard_periodType_periodStart_idx" ON "MergefallLeaderboard"("periodType", "periodStart");

-- CreateIndex
CREATE INDEX "MergefallLeaderboard_bestScore_idx" ON "MergefallLeaderboard"("bestScore");

-- CreateIndex
CREATE UNIQUE INDEX "MergefallLeaderboard_userId_periodType_periodStart_key" ON "MergefallLeaderboard"("userId", "periodType", "periodStart");

-- CreateIndex
CREATE INDEX "MarketLeaderboard_periodType_periodStart_idx" ON "MarketLeaderboard"("periodType", "periodStart");

-- CreateIndex
CREATE INDEX "MarketLeaderboard_avgPnlPercent_positionsCount_idx" ON "MarketLeaderboard"("avgPnlPercent", "positionsCount");

-- CreateIndex
CREATE UNIQUE INDEX "MarketLeaderboard_userId_periodType_periodStart_key" ON "MarketLeaderboard"("userId", "periodType", "periodStart");

-- CreateIndex
CREATE INDEX "LfaLeaderboard_periodType_periodStart_idx" ON "LfaLeaderboard"("periodType", "periodStart");

-- CreateIndex
CREATE INDEX "LfaLeaderboard_bestScore_idx" ON "LfaLeaderboard"("bestScore");

-- CreateIndex
CREATE UNIQUE INDEX "LfaLeaderboard_userId_periodType_periodStart_key" ON "LfaLeaderboard"("userId", "periodType", "periodStart");

-- CreateIndex
CREATE INDEX "RewardCampaign_isActive_type_idx" ON "RewardCampaign"("isActive", "type");

-- CreateIndex
CREATE INDEX "RewardDailyTask_campaignId_dayIndex_idx" ON "RewardDailyTask"("campaignId", "dayIndex");

-- CreateIndex
CREATE UNIQUE INDEX "RewardDailyTask_campaignId_dayIndex_key" ON "RewardDailyTask"("campaignId", "dayIndex");

-- CreateIndex
CREATE INDEX "UserRewardCampaign_userId_status_idx" ON "UserRewardCampaign"("userId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "UserRewardCampaign_userId_campaignId_key" ON "UserRewardCampaign"("userId", "campaignId");

-- CreateIndex
CREATE INDEX "UserRewardProgress_userId_date_idx" ON "UserRewardProgress"("userId", "date");

-- CreateIndex
CREATE UNIQUE INDEX "UserRewardProgress_userId_campaignId_dayIndex_key" ON "UserRewardProgress"("userId", "campaignId", "dayIndex");

-- CreateIndex
CREATE INDEX "LFAScoreEntry_userId_scoredAt_idx" ON "LFAScoreEntry"("userId", "scoredAt");

-- CreateIndex
CREATE INDEX "LFAScoreEntry_userId_score_mr_idx" ON "LFAScoreEntry"("userId", "score", "mr");

-- CreateIndex
CREATE UNIQUE INDEX "EarlyUserReward_userId_key" ON "EarlyUserReward"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "EarlyUserGrantAnchor_emailHash_key" ON "EarlyUserGrantAnchor"("emailHash");

-- CreateIndex
CREATE INDEX "Refund_userId_idx" ON "Refund"("userId");

-- CreateIndex
CREATE INDEX "Refund_purchaseId_idx" ON "Refund"("purchaseId");

-- CreateIndex
CREATE INDEX "Refund_googleOrderId_idx" ON "Refund"("googleOrderId");

-- CreateIndex
CREATE INDEX "MemoryCorePoolBalance_memoryCoreId_idx" ON "MemoryCorePoolBalance"("memoryCoreId");

-- CreateIndex
CREATE UNIQUE INDEX "MemoryCorePoolBalance_memoryCoreId_pool_key" ON "MemoryCorePoolBalance"("memoryCoreId", "pool");

-- CreateIndex
CREATE UNIQUE INDEX "MemoryCoreDistribution_memoryCoreId_pool_key" ON "MemoryCoreDistribution"("memoryCoreId", "pool");

-- CreateIndex
CREATE INDEX "UiErrorLog_createdAt_idx" ON "UiErrorLog"("createdAt");

-- CreateIndex
CREATE INDEX "UiErrorLog_userId_createdAt_idx" ON "UiErrorLog"("userId", "createdAt");

-- CreateIndex
CREATE INDEX "UiErrorLog_message_createdAt_idx" ON "UiErrorLog"("message", "createdAt");

-- CreateIndex
CREATE INDEX "TechNetwork_status_idx" ON "TechNetwork"("status");

-- CreateIndex
CREATE UNIQUE INDEX "TechNetwork_baseItemId_quoteAsset_quoteItemId_key" ON "TechNetwork"("baseItemId", "quoteAsset", "quoteItemId");

-- CreateIndex
CREATE INDEX "MarketDeployment_techNetworkId_side_status_price_idx" ON "MarketDeployment"("techNetworkId", "side", "status", "price");

-- CreateIndex
CREATE INDEX "MarketDeployment_userId_status_idx" ON "MarketDeployment"("userId", "status");

-- CreateIndex
CREATE INDEX "MarketDeployment_status_createdAt_idx" ON "MarketDeployment"("status", "createdAt");

-- CreateIndex
CREATE INDEX "MarketDeployment_type_status_expiresAt_idx" ON "MarketDeployment"("type", "status", "expiresAt");

-- CreateIndex
CREATE INDEX "MarketExchange_techNetworkId_executedAt_idx" ON "MarketExchange"("techNetworkId", "executedAt");

-- CreateIndex
CREATE INDEX "MarketExchange_buyerId_executedAt_idx" ON "MarketExchange"("buyerId", "executedAt");

-- CreateIndex
CREATE INDEX "MarketExchange_sellerId_executedAt_idx" ON "MarketExchange"("sellerId", "executedAt");

-- CreateIndex
CREATE UNIQUE INDEX "MarketItemReservation_marketOrderId_key" ON "MarketItemReservation"("marketOrderId");

-- CreateIndex
CREATE INDEX "MarketItemReservation_userId_itemId_status_idx" ON "MarketItemReservation"("userId", "itemId", "status");

-- CreateIndex
CREATE INDEX "MarketItemReservation_userItemId_status_idx" ON "MarketItemReservation"("userItemId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "TradingBot_userId_key" ON "TradingBot"("userId");

-- CreateIndex
CREATE INDEX "TradingBot_isActive_idx" ON "TradingBot"("isActive");

-- CreateIndex
CREATE INDEX "TradingBot_strategy_idx" ON "TradingBot"("strategy");

-- CreateIndex
CREATE INDEX "TradingBot_targetItemId_idx" ON "TradingBot"("targetItemId");

-- CreateIndex
CREATE UNIQUE INDEX "LeaderboardRewardConfig_leaderboardId_periodType_key" ON "LeaderboardRewardConfig"("leaderboardId", "periodType");

-- CreateIndex
CREATE INDEX "LeaderboardRewardTier_configId_idx" ON "LeaderboardRewardTier"("configId");

-- CreateIndex
CREATE UNIQUE INDEX "LeaderboardRewardDistribution_leaderboardId_periodType_peri_key" ON "LeaderboardRewardDistribution"("leaderboardId", "periodType", "periodStart");

-- CreateIndex
CREATE UNIQUE INDEX "UserBadge_userId_slot_key" ON "UserBadge"("userId", "slot");

-- CreateIndex
CREATE INDEX "MemoryCoreLedger_userId_createdAt_idx" ON "MemoryCoreLedger"("userId", "createdAt");

-- CreateIndex
CREATE INDEX "MemoryCoreLedger_userId_operation_idx" ON "MemoryCoreLedger"("userId", "operation");

-- CreateIndex
CREATE INDEX "ExchangeOrder_status_idx" ON "ExchangeOrder"("status");

-- CreateIndex
CREATE INDEX "ExchangeOrder_sellerId_idx" ON "ExchangeOrder"("sellerId");

-- CreateIndex
CREATE INDEX "ExchangeOrder_itemId_status_idx" ON "ExchangeOrder"("itemId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "ActivePrompt_promptId_key" ON "ActivePrompt"("promptId");

-- CreateIndex
CREATE INDEX "ActivePrompt_userId_status_idx" ON "ActivePrompt"("userId", "status");

-- CreateIndex
CREATE INDEX "DailyMarketOffer_createdAt_idx" ON "DailyMarketOffer"("createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "FeatureFlag_key_key" ON "FeatureFlag"("key");

-- CreateIndex
CREATE INDEX "AnalyticsEvent_name_createdAt_idx" ON "AnalyticsEvent"("name", "createdAt");

-- CreateIndex
CREATE INDEX "AnalyticsEvent_userId_createdAt_idx" ON "AnalyticsEvent"("userId", "createdAt");

-- CreateIndex
CREATE INDEX "AnalyticsEvent_installId_createdAt_idx" ON "AnalyticsEvent"("installId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "Experiment_key_key" ON "Experiment"("key");

-- CreateIndex
CREATE UNIQUE INDEX "ExperimentVariant_experimentId_key_key" ON "ExperimentVariant"("experimentId", "key");

-- CreateIndex
CREATE INDEX "UserExperiment_experimentId_variantKey_idx" ON "UserExperiment"("experimentId", "variantKey");

-- CreateIndex
CREATE UNIQUE INDEX "UserExperiment_userId_experimentId_key" ON "UserExperiment"("userId", "experimentId");

-- CreateIndex
CREATE UNIQUE INDEX "UserSegment_userId_key" ON "UserSegment"("userId");

-- CreateIndex
CREATE INDEX "UserSegment_spendVelocityFlag_idx" ON "UserSegment"("spendVelocityFlag");

-- CreateIndex
CREATE UNIQUE INDEX "EconomyMutation_idempotencyKey_key" ON "EconomyMutation"("idempotencyKey");

-- CreateIndex
CREATE INDEX "EconomyMutation_userId_createdAt_idx" ON "EconomyMutation"("userId", "createdAt");

-- CreateIndex
CREATE INDEX "EconomyMutation_source_createdAt_idx" ON "EconomyMutation"("source", "createdAt");

-- CreateIndex
CREATE INDEX "UserTrialGrant_userId_completedAt_idx" ON "UserTrialGrant"("userId", "completedAt");

-- CreateIndex
CREATE UNIQUE INDEX "UserTrialGrant_userId_kind_key" ON "UserTrialGrant"("userId", "kind");

-- CreateIndex
CREATE UNIQUE INDEX "PackDefinition_key_key" ON "PackDefinition"("key");

-- CreateIndex
CREATE UNIQUE INDEX "PackDefinition_appleProductId_key" ON "PackDefinition"("appleProductId");

-- CreateIndex
CREATE UNIQUE INDEX "PackDefinition_googleProductId_key" ON "PackDefinition"("googleProductId");

-- CreateIndex
CREATE INDEX "DailyReturnClaim_userId_dayKeyUtc_idx" ON "DailyReturnClaim"("userId", "dayKeyUtc" DESC);

-- CreateIndex
CREATE UNIQUE INDEX "DailyReturnClaim_userId_dayKeyUtc_key" ON "DailyReturnClaim"("userId", "dayKeyUtc");

-- CreateIndex
CREATE UNIQUE INDEX "DailyReturnSlot_day_key" ON "DailyReturnSlot"("day");

-- CreateIndex
CREATE UNIQUE INDEX "OfferTemplate_code_key" ON "OfferTemplate"("code");

-- CreateIndex
CREATE INDEX "UserOfferState_userId_idx" ON "UserOfferState"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "UserOfferState_userId_templateId_key" ON "UserOfferState"("userId", "templateId");

-- CreateIndex
CREATE INDEX "OfferEvent_userId_createdAt_idx" ON "OfferEvent"("userId", "createdAt");

-- CreateIndex
CREATE INDEX "OfferEvent_templateCode_type_idx" ON "OfferEvent"("templateCode", "type");

-- CreateIndex
CREATE UNIQUE INDEX "OfferEvent_userId_templateCode_type_key" ON "OfferEvent"("userId", "templateCode", "type");

-- CreateIndex
CREATE UNIQUE INDEX "QuestDefinition_code_key" ON "QuestDefinition"("code");

-- CreateIndex
CREATE INDEX "UserQuestAssignment_userId_dayKeyUtc_idx" ON "UserQuestAssignment"("userId", "dayKeyUtc");

-- CreateIndex
CREATE UNIQUE INDEX "UserQuestAssignment_userId_questId_dayKeyUtc_key" ON "UserQuestAssignment"("userId", "questId", "dayKeyUtc");

-- CreateIndex
CREATE INDEX "FightArenaRun_userId_dayKeyUtc_idx" ON "FightArenaRun"("userId", "dayKeyUtc");

-- CreateIndex
CREATE INDEX "FightArenaRun_userId_kataId_idx" ON "FightArenaRun"("userId", "kataId");

-- CreateIndex
CREATE INDEX "FightKataProgress_userId_idx" ON "FightKataProgress"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "FightKataProgress_userId_kataId_key" ON "FightKataProgress"("userId", "kataId");

-- CreateIndex
CREATE UNIQUE INDEX "SeasonDefinition_code_key" ON "SeasonDefinition"("code");

-- CreateIndex
CREATE UNIQUE INDEX "SeasonDefinition_premiumPackKey_key" ON "SeasonDefinition"("premiumPackKey");

-- CreateIndex
CREATE INDEX "SeasonDefinition_status_active_idx" ON "SeasonDefinition"("status", "active");

-- CreateIndex
CREATE INDEX "SeasonRewardTier_seasonId_idx" ON "SeasonRewardTier"("seasonId");

-- CreateIndex
CREATE UNIQUE INDEX "SeasonRewardTier_seasonId_tier_track_key" ON "SeasonRewardTier"("seasonId", "tier", "track");

-- CreateIndex
CREATE INDEX "UserSeasonProgress_seasonId_idx" ON "UserSeasonProgress"("seasonId");

-- CreateIndex
CREATE UNIQUE INDEX "UserSeasonProgress_userId_seasonId_key" ON "UserSeasonProgress"("userId", "seasonId");

-- CreateIndex
CREATE INDEX "UserSeasonRewardClaim_userId_seasonId_idx" ON "UserSeasonRewardClaim"("userId", "seasonId");

-- CreateIndex
CREATE UNIQUE INDEX "UserSeasonRewardClaim_userId_seasonId_tier_track_key" ON "UserSeasonRewardClaim"("userId", "seasonId", "tier", "track");

-- CreateIndex
CREATE UNIQUE INDEX "SeasonXpEvent_dedupeKey_key" ON "SeasonXpEvent"("dedupeKey");

-- CreateIndex
CREATE INDEX "SeasonXpEvent_userId_seasonId_dayKeyUtc_idx" ON "SeasonXpEvent"("userId", "seasonId", "dayKeyUtc");

-- CreateIndex
CREATE INDEX "SeasonXpEvent_userId_dayKeyUtc_metric_idx" ON "SeasonXpEvent"("userId", "dayKeyUtc", "metric");

-- CreateIndex
CREATE UNIQUE INDEX "LiveEvent_code_key" ON "LiveEvent"("code");

-- CreateIndex
CREATE INDEX "LiveEvent_status_active_idx" ON "LiveEvent"("status", "active");

-- CreateIndex
CREATE INDEX "LiveEvent_startsAt_idx" ON "LiveEvent"("startsAt");

-- CreateIndex
CREATE INDEX "UserLiveEventEntry_eventId_score_idx" ON "UserLiveEventEntry"("eventId", "score");

-- CreateIndex
CREATE UNIQUE INDEX "UserLiveEventEntry_userId_eventId_key" ON "UserLiveEventEntry"("userId", "eventId");

-- CreateIndex
CREATE UNIQUE INDEX "VipTierConfig_tier_key" ON "VipTierConfig"("tier");

-- CreateIndex
CREATE UNIQUE INDEX "UserVipStatus_userId_key" ON "UserVipStatus"("userId");

-- CreateIndex
CREATE INDEX "UserVipStatus_tier_idx" ON "UserVipStatus"("tier");

-- CreateIndex
CREATE INDEX "VipPointsLedger_userId_createdAt_idx" ON "VipPointsLedger"("userId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "VipPointsLedger_source_refId_key" ON "VipPointsLedger"("source", "refId");

-- CreateIndex
CREATE INDEX "VipPerkGrantLog_userId_idx" ON "VipPerkGrantLog"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "VipPerkGrantLog_userId_perkType_periodKey_key" ON "VipPerkGrantLog"("userId", "perkType", "periodKey");

-- CreateIndex
CREATE INDEX "OrderContribution_order_weekKey_idx" ON "OrderContribution"("order", "weekKey");

-- CreateIndex
CREATE INDEX "OrderContribution_weekKey_userId_idx" ON "OrderContribution"("weekKey", "userId");

-- CreateIndex
CREATE UNIQUE INDEX "OrderContribution_order_weekKey_userId_key" ON "OrderContribution"("order", "weekKey", "userId");

-- CreateIndex
CREATE INDEX "OrderFeedEvent_order_createdAt_idx" ON "OrderFeedEvent"("order", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "OrderConvergenceResult_weekKey_key" ON "OrderConvergenceResult"("weekKey");

-- CreateIndex
CREATE INDEX "UserOrderCrest_userId_idx" ON "UserOrderCrest"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "UserOrderCrest_userId_weekKey_key" ON "UserOrderCrest"("userId", "weekKey");

-- CreateIndex
CREATE UNIQUE INDEX "OrderMembership_userId_key" ON "OrderMembership"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "TmeState_userId_key" ON "TmeState"("userId");

-- CreateIndex
CREATE INDEX "TmeState_mindScore_userId_idx" ON "TmeState"("mindScore" DESC, "userId" ASC);

-- CreateIndex
CREATE INDEX "TmeState_league_mindScore_idx" ON "TmeState"("league", "mindScore");

-- CreateIndex
CREATE INDEX "TmeState_nextRollAt_idx" ON "TmeState"("nextRollAt");

-- CreateIndex
CREATE INDEX "TmeDay_userId_dayKeyUtc_idx" ON "TmeDay"("userId", "dayKeyUtc" DESC);

-- CreateIndex
CREATE UNIQUE INDEX "TmeDay_userId_dayKeyUtc_key" ON "TmeDay"("userId", "dayKeyUtc");

-- CreateIndex
CREATE INDEX "TmeStandAttempt_userId_techNetworkId_openedAt_idx" ON "TmeStandAttempt"("userId", "techNetworkId", "openedAt" DESC);

-- CreateIndex
CREATE INDEX "TmeStandAttempt_userId_dayKeyUtc_idx" ON "TmeStandAttempt"("userId", "dayKeyUtc");

-- CreateIndex
CREATE UNIQUE INDEX "TmeStandAttempt_sourceKind_sourceId_key" ON "TmeStandAttempt"("sourceKind", "sourceId");

-- CreateIndex
CREATE INDEX "TmeSealGrant_userId_createdAt_idx" ON "TmeSealGrant"("userId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "TmeSealGrant_userId_sealCode_key" ON "TmeSealGrant"("userId", "sealCode");

-- CreateIndex
CREATE INDEX "ContentTranslation_entityType_locale_idx" ON "ContentTranslation"("entityType", "locale");

-- CreateIndex
CREATE UNIQUE INDEX "ContentTranslation_entityType_entityId_locale_field_key" ON "ContentTranslation"("entityType", "entityId", "locale", "field");

-- CreateIndex
CREATE UNIQUE INDEX "MarketingConsent_userId_key" ON "MarketingConsent"("userId");

-- CreateIndex
CREATE INDEX "MarketingConsent_revokedAt_idx" ON "MarketingConsent"("revokedAt");

-- CreateIndex
CREATE INDEX "MarketingConsent_iysUploadedAt_idx" ON "MarketingConsent"("iysUploadedAt");

-- CreateIndex
CREATE INDEX "ChatMessage_channel_createdAt_idx" ON "ChatMessage"("channel", "createdAt");

-- CreateIndex
CREATE INDEX "ChatMessage_senderId_createdAt_idx" ON "ChatMessage"("senderId", "createdAt");

-- CreateIndex
CREATE INDEX "ChatRead_userId_idx" ON "ChatRead"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "ChatRead_userId_channel_key" ON "ChatRead"("userId", "channel");

-- CreateIndex
CREATE INDEX "UserBlock_blockedId_idx" ON "UserBlock"("blockedId");

-- CreateIndex
CREATE UNIQUE INDEX "UserBlock_blockerId_blockedId_key" ON "UserBlock"("blockerId", "blockedId");

-- CreateIndex
CREATE INDEX "ChatReport_messageId_idx" ON "ChatReport"("messageId");

-- CreateIndex
CREATE UNIQUE INDEX "ChatReport_messageId_reporterId_key" ON "ChatReport"("messageId", "reporterId");

-- CreateIndex
CREATE INDEX "Barter_fromUserId_status_idx" ON "Barter"("fromUserId", "status");

-- CreateIndex
CREATE INDEX "Barter_toUserId_status_idx" ON "Barter"("toUserId", "status");

-- CreateIndex
CREATE INDEX "Barter_status_expiresAt_idx" ON "Barter"("status", "expiresAt");

-- CreateIndex
CREATE INDEX "BarterItem_barterId_ownerId_idx" ON "BarterItem"("barterId", "ownerId");

-- CreateIndex
CREATE UNIQUE INDEX "BarterItem_barterId_userItemId_key" ON "BarterItem"("barterId", "userItemId");

-- CreateIndex
CREATE INDEX "Clash_playerAId_status_idx" ON "Clash"("playerAId", "status");

-- CreateIndex
CREATE INDEX "Clash_playerBId_status_idx" ON "Clash"("playerBId", "status");

-- CreateIndex
CREATE INDEX "ClashPlay_clashId_turn_idx" ON "ClashPlay"("clashId", "turn");

-- CreateIndex
CREATE UNIQUE INDEX "ClashPlay_clashId_userId_cardKey_key" ON "ClashPlay"("clashId", "userId", "cardKey");

-- CreateIndex
CREATE INDEX "ClashQueue_joinedAt_idx" ON "ClashQueue"("joinedAt");

-- CreateIndex
CREATE INDEX "ClashRank_points_idx" ON "ClashRank"("points" DESC);

-- AddForeignKey
ALTER TABLE "RefinementLevelConfig" ADD CONSTRAINT "RefinementLevelConfig_refinementConfigId_fkey" FOREIGN KEY ("refinementConfigId") REFERENCES "RefinementConfig"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MemoryCore" ADD CONSTRAINT "MemoryCore_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MemoryCoreTransaction" ADD CONSTRAINT "MemoryCoreTransaction_memoryCoreId_fkey" FOREIGN KEY ("memoryCoreId") REFERENCES "MemoryCore"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MemoryCoreSnapshot" ADD CONSTRAINT "MemoryCoreSnapshot_memoryCoreId_fkey" FOREIGN KEY ("memoryCoreId") REFERENCES "MemoryCore"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UserRole" ADD CONSTRAINT "UserRole_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UserRole" ADD CONSTRAINT "UserRole_roleId_fkey" FOREIGN KEY ("roleId") REFERENCES "Role"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RolePermission" ADD CONSTRAINT "RolePermission_roleId_fkey" FOREIGN KEY ("roleId") REFERENCES "Role"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RolePermission" ADD CONSTRAINT "RolePermission_permissionId_fkey" FOREIGN KEY ("permissionId") REFERENCES "Permission"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Item" ADD CONSTRAINT "Item_parentId_fkey" FOREIGN KEY ("parentId") REFERENCES "Item"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Item" ADD CONSTRAINT "Item_gameId_fkey" FOREIGN KEY ("gameId") REFERENCES "Game"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Item" ADD CONSTRAINT "Item_categoryId_fkey" FOREIGN KEY ("categoryId") REFERENCES "Category"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Category" ADD CONSTRAINT "Category_gameId_fkey" FOREIGN KEY ("gameId") REFERENCES "Game"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UserItem" ADD CONSTRAINT "UserItem_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UserItem" ADD CONSTRAINT "UserItem_itemId_fkey" FOREIGN KEY ("itemId") REFERENCES "Item"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UserItemEquipment" ADD CONSTRAINT "UserItemEquipment_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UserItemEquipment" ADD CONSTRAINT "UserItemEquipment_userItemId_fkey" FOREIGN KEY ("userItemId") REFERENCES "UserItem"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TopUp" ADD CONSTRAINT "TopUp_storeProductId_fkey" FOREIGN KEY ("storeProductId") REFERENCES "StoreProduct"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CaravanItem" ADD CONSTRAINT "CaravanItem_storeProductId_fkey" FOREIGN KEY ("storeProductId") REFERENCES "StoreProduct"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CaravanItem" ADD CONSTRAINT "CaravanItem_itemId_fkey" FOREIGN KEY ("itemId") REFERENCES "Item"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CaravanItem" ADD CONSTRAINT "CaravanItem_liveEventId_fkey" FOREIGN KEY ("liveEventId") REFERENCES "LiveEvent"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Purchase" ADD CONSTRAINT "Purchase_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Purchase" ADD CONSTRAINT "Purchase_caravanItemId_fkey" FOREIGN KEY ("caravanItemId") REFERENCES "CaravanItem"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Purchase" ADD CONSTRAINT "Purchase_topupId_fkey" FOREIGN KEY ("topupId") REFERENCES "TopUp"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Purchase" ADD CONSTRAINT "Purchase_packId_fkey" FOREIGN KEY ("packId") REFERENCES "PackDefinition"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StoreItem" ADD CONSTRAINT "StoreItem_userItemId_fkey" FOREIGN KEY ("userItemId") REFERENCES "UserItem"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StoreItem" ADD CONSTRAINT "StoreItem_sellerId_fkey" FOREIGN KEY ("sellerId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StoreItem" ADD CONSTRAINT "StoreItem_itemId_fkey" FOREIGN KEY ("itemId") REFERENCES "Item"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UserItemReservation" ADD CONSTRAINT "UserItemReservation_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UserItemReservation" ADD CONSTRAINT "UserItemReservation_itemId_fkey" FOREIGN KEY ("itemId") REFERENCES "Item"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UserItemReservation" ADD CONSTRAINT "UserItemReservation_userItemId_fkey" FOREIGN KEY ("userItemId") REFERENCES "UserItem"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UserItemReservation" ADD CONSTRAINT "UserItemReservation_storeItemId_fkey" FOREIGN KEY ("storeItemId") REFERENCES "StoreItem"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StoreItemBid" ADD CONSTRAINT "StoreItemBid_storeItemId_fkey" FOREIGN KEY ("storeItemId") REFERENCES "StoreItem"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StoreItemBid" ADD CONSTRAINT "StoreItemBid_bidderId_fkey" FOREIGN KEY ("bidderId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StoreSale" ADD CONSTRAINT "StoreSale_sellerId_fkey" FOREIGN KEY ("sellerId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StoreSale" ADD CONSTRAINT "StoreSale_buyerId_fkey" FOREIGN KEY ("buyerId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StoreSale" ADD CONSTRAINT "StoreSale_storeItemId_fkey" FOREIGN KEY ("storeItemId") REFERENCES "StoreItem"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Room" ADD CONSTRAINT "Room_hostId_fkey" FOREIGN KEY ("hostId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Room" ADD CONSTRAINT "Room_gameId_fkey" FOREIGN KEY ("gameId") REFERENCES "Game"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Participant" ADD CONSTRAINT "Participant_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Participant" ADD CONSTRAINT "Participant_photonRoomId_fkey" FOREIGN KEY ("photonRoomId") REFERENCES "Room"("photonRoomId") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RoomInvite" ADD CONSTRAINT "RoomInvite_photonRoomId_fkey" FOREIGN KEY ("photonRoomId") REFERENCES "Room"("photonRoomId") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RoomInvite" ADD CONSTRAINT "RoomInvite_fromUserId_fkey" FOREIGN KEY ("fromUserId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RoomInvite" ADD CONSTRAINT "RoomInvite_toUserId_fkey" FOREIGN KEY ("toUserId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RiftKey" ADD CONSTRAINT "RiftKey_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ParticipantEquipmentItem" ADD CONSTRAINT "ParticipantEquipmentItem_participantId_fkey" FOREIGN KEY ("participantId") REFERENCES "Participant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ParticipantEquipmentItem" ADD CONSTRAINT "ParticipantEquipmentItem_userItemId_fkey" FOREIGN KEY ("userItemId") REFERENCES "UserItem"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FriendRequest" ADD CONSTRAINT "FriendRequest_requesterId_fkey" FOREIGN KEY ("requesterId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FriendRequest" ADD CONSTRAINT "FriendRequest_addresseeId_fkey" FOREIGN KEY ("addresseeId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FriendRequest" ADD CONSTRAINT "FriendRequest_actedId_fkey" FOREIGN KEY ("actedId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Friend" ADD CONSTRAINT "Friend_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Friend" ADD CONSTRAINT "Friend_friendId_fkey" FOREIGN KEY ("friendId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Deployment" ADD CONSTRAINT "Deployment_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ActiveMission" ADD CONSTRAINT "ActiveMission_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ActiveMission" ADD CONSTRAINT "ActiveMission_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "Deployment"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ActiveMission" ADD CONSTRAINT "ActiveMission_missionSessionId_fkey" FOREIGN KEY ("missionSessionId") REFERENCES "UserMissionSession"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FavoriteCoin" ADD CONSTRAINT "FavoriteCoin_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MissionCycle" ADD CONSTRAINT "MissionCycle_missionId_fkey" FOREIGN KEY ("missionId") REFERENCES "Mission"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MissionCycleAsset" ADD CONSTRAINT "MissionCycleAsset_cycleId_fkey" FOREIGN KEY ("cycleId") REFERENCES "MissionCycle"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UserMissionSession" ADD CONSTRAINT "UserMissionSession_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UserMissionSession" ADD CONSTRAINT "UserMissionSession_cycleId_fkey" FOREIGN KEY ("cycleId") REFERENCES "MissionCycle"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MissionAsset" ADD CONSTRAINT "MissionAsset_missionId_fkey" FOREIGN KEY ("missionId") REFERENCES "Mission"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MissionReaction" ADD CONSTRAINT "MissionReaction_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MissionReaction" ADD CONSTRAINT "MissionReaction_missionId_fkey" FOREIGN KEY ("missionId") REFERENCES "Mission"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UserMissionProgress" ADD CONSTRAINT "UserMissionProgress_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MissionCycleSnapshot" ADD CONSTRAINT "MissionCycleSnapshot_cycleId_fkey" FOREIGN KEY ("cycleId") REFERENCES "MissionCycle"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DeviceToken" ADD CONSTRAINT "DeviceToken_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UserNotificationPreference" ADD CONSTRAINT "UserNotificationPreference_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TemplateVariant" ADD CONSTRAINT "TemplateVariant_templateId_fkey" FOREIGN KEY ("templateId") REFERENCES "NotificationTemplate"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CampaignRun" ADD CONSTRAINT "CampaignRun_campaignId_fkey" FOREIGN KEY ("campaignId") REFERENCES "NotificationCampaign"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "NotificationDelivery" ADD CONSTRAINT "NotificationDelivery_campaignId_fkey" FOREIGN KEY ("campaignId") REFERENCES "NotificationCampaign"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "NotificationDelivery" ADD CONSTRAINT "NotificationDelivery_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "NotificationDelivery" ADD CONSTRAINT "NotificationDelivery_deviceTokenId_fkey" FOREIGN KEY ("deviceTokenId") REFERENCES "DeviceToken"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "NotificationDelivery" ADD CONSTRAINT "NotificationDelivery_campaignRunId_fkey" FOREIGN KEY ("campaignRunId") REFERENCES "CampaignRun"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "P2PTrade" ADD CONSTRAINT "P2PTrade_offerId_fkey" FOREIGN KEY ("offerId") REFERENCES "P2POffer"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SubscriptionPlan" ADD CONSTRAINT "SubscriptionPlan_roleToAssignId_fkey" FOREIGN KEY ("roleToAssignId") REFERENCES "Role"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SubscriptionPlan" ADD CONSTRAINT "SubscriptionPlan_storeProductId_fkey" FOREIGN KEY ("storeProductId") REFERENCES "StoreProduct"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UserSubscription" ADD CONSTRAINT "UserSubscription_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UserSubscription" ADD CONSTRAINT "UserSubscription_storeProductId_fkey" FOREIGN KEY ("storeProductId") REFERENCES "StoreProduct"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UserSubscription" ADD CONSTRAINT "UserSubscription_subscriptionPlanId_fkey" FOREIGN KEY ("subscriptionPlanId") REFERENCES "SubscriptionPlan"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SubscriptionGrantLog" ADD CONSTRAINT "SubscriptionGrantLog_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SubscriptionGrantLog" ADD CONSTRAINT "SubscriptionGrantLog_subscriptionId_fkey" FOREIGN KEY ("subscriptionId") REFERENCES "UserSubscription"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FightArena" ADD CONSTRAINT "FightArena_winnerId_fkey" FOREIGN KEY ("winnerId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FightArena" ADD CONSTRAINT "FightArena_hostId_fkey" FOREIGN KEY ("hostId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FightArena" ADD CONSTRAINT "FightArena_gameId_fkey" FOREIGN KEY ("gameId") REFERENCES "Game"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FightArenaParticipant" ADD CONSTRAINT "FightArenaParticipant_fightArenaId_fkey" FOREIGN KEY ("fightArenaId") REFERENCES "FightArena"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FightArenaParticipant" ADD CONSTRAINT "FightArenaParticipant_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Mergefall" ADD CONSTRAINT "Mergefall_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Mergefall" ADD CONSTRAINT "Mergefall_gameId_fkey" FOREIGN KEY ("gameId") REFERENCES "Game"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MineriftLeaderboard" ADD CONSTRAINT "MineriftLeaderboard_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FightArenaLeaderboard" ADD CONSTRAINT "FightArenaLeaderboard_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MergefallLeaderboard" ADD CONSTRAINT "MergefallLeaderboard_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MarketLeaderboard" ADD CONSTRAINT "MarketLeaderboard_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LfaLeaderboard" ADD CONSTRAINT "LfaLeaderboard_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RewardDailyTask" ADD CONSTRAINT "RewardDailyTask_campaignId_fkey" FOREIGN KEY ("campaignId") REFERENCES "RewardCampaign"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UserRewardCampaign" ADD CONSTRAINT "UserRewardCampaign_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UserRewardCampaign" ADD CONSTRAINT "UserRewardCampaign_campaignId_fkey" FOREIGN KEY ("campaignId") REFERENCES "RewardCampaign"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UserRewardProgress" ADD CONSTRAINT "UserRewardProgress_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UserRewardProgress" ADD CONSTRAINT "UserRewardProgress_campaignId_fkey" FOREIGN KEY ("campaignId") REFERENCES "RewardCampaign"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UserRewardProgress" ADD CONSTRAINT "UserRewardProgress_userCampaignId_fkey" FOREIGN KEY ("userCampaignId") REFERENCES "UserRewardCampaign"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LFAScoreEntry" ADD CONSTRAINT "LFAScoreEntry_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EarlyUserReward" ADD CONSTRAINT "EarlyUserReward_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Refund" ADD CONSTRAINT "Refund_purchaseId_fkey" FOREIGN KEY ("purchaseId") REFERENCES "Purchase"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Refund" ADD CONSTRAINT "Refund_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MemoryCorePoolBalance" ADD CONSTRAINT "MemoryCorePoolBalance_memoryCoreId_fkey" FOREIGN KEY ("memoryCoreId") REFERENCES "MemoryCore"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MemoryCoreDistribution" ADD CONSTRAINT "MemoryCoreDistribution_memoryCoreId_fkey" FOREIGN KEY ("memoryCoreId") REFERENCES "MemoryCore"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TechNetwork" ADD CONSTRAINT "TechNetwork_baseItemId_fkey" FOREIGN KEY ("baseItemId") REFERENCES "Item"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TechNetwork" ADD CONSTRAINT "TechNetwork_quoteItemId_fkey" FOREIGN KEY ("quoteItemId") REFERENCES "Item"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MarketDeployment" ADD CONSTRAINT "MarketDeployment_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MarketDeployment" ADD CONSTRAINT "MarketDeployment_techNetworkId_fkey" FOREIGN KEY ("techNetworkId") REFERENCES "TechNetwork"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MarketExchange" ADD CONSTRAINT "MarketExchange_techNetworkId_fkey" FOREIGN KEY ("techNetworkId") REFERENCES "TechNetwork"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MarketExchange" ADD CONSTRAINT "MarketExchange_buyOrderId_fkey" FOREIGN KEY ("buyOrderId") REFERENCES "MarketDeployment"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MarketExchange" ADD CONSTRAINT "MarketExchange_sellOrderId_fkey" FOREIGN KEY ("sellOrderId") REFERENCES "MarketDeployment"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MarketItemReservation" ADD CONSTRAINT "MarketItemReservation_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MarketItemReservation" ADD CONSTRAINT "MarketItemReservation_itemId_fkey" FOREIGN KEY ("itemId") REFERENCES "Item"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MarketItemReservation" ADD CONSTRAINT "MarketItemReservation_userItemId_fkey" FOREIGN KEY ("userItemId") REFERENCES "UserItem"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MarketItemReservation" ADD CONSTRAINT "MarketItemReservation_marketOrderId_fkey" FOREIGN KEY ("marketOrderId") REFERENCES "MarketDeployment"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TradingBot" ADD CONSTRAINT "TradingBot_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LeaderboardRewardTier" ADD CONSTRAINT "LeaderboardRewardTier_configId_fkey" FOREIGN KEY ("configId") REFERENCES "LeaderboardRewardConfig"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UserBadge" ADD CONSTRAINT "UserBadge_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MemoryCoreLedger" ADD CONSTRAINT "MemoryCoreLedger_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ExchangeOrder" ADD CONSTRAINT "ExchangeOrder_sellerId_fkey" FOREIGN KEY ("sellerId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ExchangeOrder" ADD CONSTRAINT "ExchangeOrder_buyerId_fkey" FOREIGN KEY ("buyerId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ExchangeOrder" ADD CONSTRAINT "ExchangeOrder_itemId_fkey" FOREIGN KEY ("itemId") REFERENCES "Item"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Prompt" ADD CONSTRAINT "Prompt_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ActivePrompt" ADD CONSTRAINT "ActivePrompt_promptId_fkey" FOREIGN KEY ("promptId") REFERENCES "Prompt"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ActivePrompt" ADD CONSTRAINT "ActivePrompt_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ExperimentVariant" ADD CONSTRAINT "ExperimentVariant_experimentId_fkey" FOREIGN KEY ("experimentId") REFERENCES "Experiment"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UserExperiment" ADD CONSTRAINT "UserExperiment_experimentId_fkey" FOREIGN KEY ("experimentId") REFERENCES "Experiment"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DailyReturnClaim" ADD CONSTRAINT "DailyReturnClaim_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UserOfferState" ADD CONSTRAINT "UserOfferState_templateId_fkey" FOREIGN KEY ("templateId") REFERENCES "OfferTemplate"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UserQuestAssignment" ADD CONSTRAINT "UserQuestAssignment_questId_fkey" FOREIGN KEY ("questId") REFERENCES "QuestDefinition"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SeasonRewardTier" ADD CONSTRAINT "SeasonRewardTier_seasonId_fkey" FOREIGN KEY ("seasonId") REFERENCES "SeasonDefinition"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UserSeasonRewardClaim" ADD CONSTRAINT "UserSeasonRewardClaim_userId_seasonId_fkey" FOREIGN KEY ("userId", "seasonId") REFERENCES "UserSeasonProgress"("userId", "seasonId") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UserLiveEventEntry" ADD CONSTRAINT "UserLiveEventEntry_eventId_fkey" FOREIGN KEY ("eventId") REFERENCES "LiveEvent"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TmeState" ADD CONSTRAINT "TmeState_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TmeDay" ADD CONSTRAINT "TmeDay_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TmeStandAttempt" ADD CONSTRAINT "TmeStandAttempt_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TmeSealGrant" ADD CONSTRAINT "TmeSealGrant_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MarketingConsent" ADD CONSTRAINT "MarketingConsent_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ChatMessage" ADD CONSTRAINT "ChatMessage_senderId_fkey" FOREIGN KEY ("senderId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ChatRead" ADD CONSTRAINT "ChatRead_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UserBlock" ADD CONSTRAINT "UserBlock_blockerId_fkey" FOREIGN KEY ("blockerId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UserBlock" ADD CONSTRAINT "UserBlock_blockedId_fkey" FOREIGN KEY ("blockedId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ChatReport" ADD CONSTRAINT "ChatReport_messageId_fkey" FOREIGN KEY ("messageId") REFERENCES "ChatMessage"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ChatReport" ADD CONSTRAINT "ChatReport_reporterId_fkey" FOREIGN KEY ("reporterId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Barter" ADD CONSTRAINT "Barter_fromUserId_fkey" FOREIGN KEY ("fromUserId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Barter" ADD CONSTRAINT "Barter_toUserId_fkey" FOREIGN KEY ("toUserId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BarterItem" ADD CONSTRAINT "BarterItem_barterId_fkey" FOREIGN KEY ("barterId") REFERENCES "Barter"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BarterItem" ADD CONSTRAINT "BarterItem_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BarterItem" ADD CONSTRAINT "BarterItem_userItemId_fkey" FOREIGN KEY ("userItemId") REFERENCES "UserItem"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Clash" ADD CONSTRAINT "Clash_playerAId_fkey" FOREIGN KEY ("playerAId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Clash" ADD CONSTRAINT "Clash_playerBId_fkey" FOREIGN KEY ("playerBId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Clash" ADD CONSTRAINT "Clash_winnerId_fkey" FOREIGN KEY ("winnerId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ClashPlay" ADD CONSTRAINT "ClashPlay_clashId_fkey" FOREIGN KEY ("clashId") REFERENCES "Clash"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ClashPlay" ADD CONSTRAINT "ClashPlay_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ClashQueue" ADD CONSTRAINT "ClashQueue_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ClashRank" ADD CONSTRAINT "ClashRank_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- ═══════════════════════════════════════════════════════════════════════════
-- 🔴 PRISMA ŞEMASININ İFADE EDEMEDİĞİ KORUMALAR (2026-08-30, M-2 squash)
--
-- Taban `prisma migrate diff --from-schema-datamodel` ile üretildi ve o araç
-- SQL'i ŞEMADAN türetir. Kısmi (WHERE'li) unique index şemada ifade EDİLEMEZ
-- ⇒ üretilen tabanda YOKTULAR. Yani sıfırdan kurulan bir veritabanı, iki
-- CANLI para korumasından yoksun doğardı.
--
-- 🪞 VE BUNU BEN GÖRMEDİM, KAPI GÖRDÜ. "Şema ↔ DB farkı yok" kanıtım
-- şemaya göre doğruydu ama ŞEMA BÜTÜN GERÇEK DEĞİLDİ. Tam süit iki testi
-- kırdı (tek-acik-pozisyon · geri-alinmis-iadeden-sonra-yeni-iade) ve
-- eksiği o söyledi. Üstelik `20260829110000` migration'ının kendi yorumu
-- bunu ÖNGÖRMÜŞTÜ: "test index'in gerçekten zorladığını ölçtüğü için
-- sessizce kaybolamaz."
--
-- ⚠ Arşivin tamamı çok satırlı olarak tarandı (kısmi index · trigger ·
-- function · view · extension): şemadışı artefakt TAM İKİ TANE, ikisi de
-- aşağıda. (İlk taramam tek-satırlık grep'ti ve WHERE alt satırda olduğu
-- için HİÇBİRİNİ bulamamıştı — sayının 0 çıkması temizlik değil KÖRLÜKTÜ.)
-- ═══════════════════════════════════════════════════════════════════════════

-- §9b-4 / K-16 — bir oyuncu, bir sembolde AYNI ANDA tek MISSION pozisyonu.
-- Kapsam bilerek DAR: MARKETPLACE kaynaklı pozisyonlar meşru biçimde çoklu.
CREATE UNIQUE INDEX "ActiveMission_mission_tek_acik_pozisyon"
  ON "ActiveMission" ("userId", "symbol")
  WHERE "status" = 'OPEN' AND "source" = 'MISSION';

-- K-4 — bir satın alma için AYNI ANDA tek YÜRÜRLÜKTEKİ iade.
-- Geri alınmış iade (`reversedAt` dolu) yeni bir iadeyi engellemez; şemanın
-- kendi vaadini şemanın kısıtı çürütüyordu.
CREATE UNIQUE INDEX "Refund_purchase_tek_yururlukte"
  ON "Refund" ("purchaseId")
  WHERE "reversedAt" IS NULL;

-- ═══ UserRecord (20.46 · 2026-09-06) ═════════════════════════════════════
-- Kullanıcı başına MONOTONİK yüksek-su işareti. Oyuncunun tüm-zamanlar rekoru
-- 20.33'e kadar YALNIZ telefonda duruyordu; telefon değişince kayboluyordu.
-- ⚠ M-2 SÖZLEŞMESİ: şemaya giren her model TABANA da girer, yoksa "sıfırdan
-- kurulabilir" iddiası sessizce yalan olur (`tests/ops/kurulum-tabani.test.ts`).
-- Artımlı göç (`20260906140000_user_record`) MEVCUT veritabanları içindir ve
-- `IF NOT EXISTS` ile yazılmıştır: taze zincirde burada doğar, orada no-op olur.
CREATE TABLE "UserRecord" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "value" DECIMAL(40,0) NOT NULL,
    "source" TEXT NOT NULL DEFAULT 'server',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "UserRecord_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "UserRecord_key_value_idx" ON "UserRecord"("key", "value");

CREATE UNIQUE INDEX "UserRecord_userId_key_key" ON "UserRecord"("userId", "key");

ALTER TABLE "UserRecord" ADD CONSTRAINT "UserRecord_userId_fkey"
  FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- 20.34 — TELEMETRİ TEKRAR GÖNDERİMİ (2026-09-06)
--
-- Ölçüldü (prod, 21.660 funnel satırı): 84 satır BİREBİR ÖZDEŞ bir ikizin
-- kopyasıydı (`lfa_session_end` 21 · `auth_step` 42 · `lfa_session_start` 8 …).
-- Props'un `mem_free`/`mem_used` alanları bile aynıydı ⇒ iki AYRI emit değil,
-- AYNI gövdenin İKİ KEZ GÖNDERİLMESİ: istemci kuyruğu `error != nil` / 5xx
-- gördüğünde satırı kuyrukta bırakıyor, ama sunucu onu ZATEN yazmış olabilir
-- (at-least-once). Aralıklar bunu doğruluyor: 48 tanesi 0 sn, 30 tanesi ≤35 sn
-- (istemcinin 30 sn geri çekilmesi), 6 tanesi çok sonra (kuyruk ertesi gün boşaldı).
--
-- ÇÖZÜM SAYMA DEĞİL YAPIDIR: istemci her olaya bir `eid` (UUID) koyar; bu KISMİ
-- UNIQUE index ikinci yazımı VERİTABANI seviyesinde imkânsız kılar. Okuyucuların
-- "eid'e göre tekille" diye HATIRLAMASI gerekmez.
-- ⚠ KISMİ: `eid` taşımayan eski satırlar (ve eski istemciler) etkilenmez.

CREATE UNIQUE INDEX "UiErrorLog_eid_tekil"
  ON "UiErrorLog" ((meta->>'eid'))
  WHERE meta->>'eid' IS NOT NULL;

-- ═══ OrderSalute (Tanıklık · 2026-09-10) ══════════════════════════════════
-- M-2 SÖZLEŞMESİ: şemaya giren her model TABANA da girer; artımlı göç
-- (`20260910090000_order_salute`) MEVCUT veritabanları içindir ve IF NOT
-- EXISTS ile yazılmıştır — taze zincirde burada doğar, orada no-op olur.
-- FK'lar (`20260911003000_order_salute_user_fk`): hesap silinince tanıklık
-- satırı da silinir — geride kimlik KALMAZ (fksiz-tablo-kapsami nöbeti).
CREATE TABLE "OrderSalute" (
    "id" TEXT NOT NULL,
    "feedEventId" TEXT NOT NULL,
    "fromUserId" TEXT NOT NULL,
    "toUserId" TEXT NOT NULL,
    "order" TEXT NOT NULL,
    "dayKeyUtc" TIMESTAMP(3) NOT NULL,
    "slot" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "OrderSalute_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "OrderSalute_feedEventId_fromUserId_key" ON "OrderSalute"("feedEventId", "fromUserId");
CREATE UNIQUE INDEX "OrderSalute_fromUserId_dayKeyUtc_slot_key" ON "OrderSalute"("fromUserId", "dayKeyUtc", "slot");
CREATE INDEX "OrderSalute_feedEventId_idx" ON "OrderSalute"("feedEventId");
CREATE INDEX "OrderSalute_toUserId_createdAt_idx" ON "OrderSalute"("toUserId", "createdAt");

ALTER TABLE "OrderSalute" ADD CONSTRAINT "OrderSalute_fromUserId_fkey"
  FOREIGN KEY ("fromUserId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "OrderSalute" ADD CONSTRAINT "OrderSalute_toUserId_fkey"
  FOREIGN KEY ("toUserId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- ═══ THE ROAD (F04 §5 · 2026-09-10) ═══════════════════════════════════════
-- Artımlı göç: `20260910170000_streak_road` (idempotent). Para kolonu YOK.
ALTER TABLE "UserMissionProgress"
  ADD COLUMN "lastBrokenAt" TIMESTAMP(3),
  ADD COLUMN "lastBrokenFrom" INTEGER,
  ADD COLUMN "brokenNoticeSeenAt" TIMESTAMP(3);

CREATE TABLE "StreakMilestoneDef" (
    "id" TEXT NOT NULL,
    "day" INTEGER NOT NULL,
    "code" TEXT NOT NULL,
    "markAsset" TEXT NOT NULL,
    "titleEn" TEXT NOT NULL,
    "titleTr" TEXT NOT NULL,
    "rewardClass" TEXT NOT NULL DEFAULT 'MARK',
    "regaliaCode" TEXT,
    "active" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "StreakMilestoneDef_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "StreakMilestoneDef_day_key" ON "StreakMilestoneDef"("day");
CREATE UNIQUE INDEX "StreakMilestoneDef_code_key" ON "StreakMilestoneDef"("code");

CREATE TABLE "UserStreakMilestone" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "day" INTEGER NOT NULL,
    "retro" BOOLEAN NOT NULL DEFAULT false,
    "sealedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "mutationId" TEXT,
    "ceremonyShownAt" TIMESTAMP(3),

    CONSTRAINT "UserStreakMilestone_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "UserStreakMilestone_userId_day_key" ON "UserStreakMilestone"("userId", "day");
CREATE INDEX "UserStreakMilestone_userId_ceremonyShownAt_idx" ON "UserStreakMilestone"("userId", "ceremonyShownAt");

ALTER TABLE "UserStreakMilestone" ADD CONSTRAINT "UserStreakMilestone_userId_fkey"
  FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "UserStreakMilestone" ADD CONSTRAINT "UserStreakMilestone_day_fkey"
  FOREIGN KEY ("day") REFERENCES "StreakMilestoneDef"("day") ON DELETE RESTRICT ON UPDATE CASCADE;

-- ═══ UserItem.cosmeticVariant (22.1 · 2026-09-10) ═════════════════════════
-- Artımlı göç `20260910202309_useritem_cosmetic_variant` IF NOT EXISTS'li; taze
-- zincirde burada doğar. Stat yolu KAPALI (kozmetik-varyant-stat-kapisi nöbeti).
ALTER TABLE "UserItem" ADD COLUMN "cosmeticVariant" TEXT;

-- ═══ SEFER (THE OUTBOUND) · 2026-09-12 ════════════════════════════════════
-- Artımlı göç `20260912010000_sefer_outbound` IF NOT EXISTS'li; taze zincirde
-- tablo BURADA doğar. `acikAnahtar` bir kontrol değil YAPISAL KİLİTTİR: sefer
-- açıkken değeri `userItemId`, toplanınca NULL — UNIQUE indeks sayesinde aynı
-- parça aynı anda iki sefere çıkamaz (Postgres'te NULL'lar çarpışmaz).
CREATE TABLE "Sefer" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "userItemId" TEXT NOT NULL,
    "saat" INTEGER NOT NULL,
    "baslangic" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "donus" TIMESTAMP(3) NOT NULL,
    "kalibrasyonBasamagi" INTEGER NOT NULL DEFAULT 0,
    "kirilim" JSONB NOT NULL,
    "acikAnahtar" TEXT,
    "claimedAt" TIMESTAMP(3),

    CONSTRAINT "Sefer_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "Sefer_acikAnahtar_key" ON "Sefer"("acikAnahtar");
CREATE INDEX "Sefer_userId_claimedAt_idx" ON "Sefer"("userId", "claimedAt");
CREATE INDEX "Sefer_userItemId_idx" ON "Sefer"("userItemId");

ALTER TABLE "Sefer" ADD CONSTRAINT "Sefer_userId_fkey"
  FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "Sefer" ADD CONSTRAINT "Sefer_userItemId_fkey"
  FOREIGN KEY ("userItemId") REFERENCES "UserItem"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AV DEFTERİ (THE HUNT) — beyan edilen hedefin kalıcı kaydı.
--
-- ⚠ SATIR SİLİNMEZ, BOŞALIR: hedef bırakılınca `hedefTuru`/`hedefKodu` NULL'a
--   düşer ama satır kalır — varlığı "bu slot bir kez kullanıldı" demektir ve
--   ilk-bildirim bedelsizliği bir daha doğmaz.
-- ⚠ `@@unique(userId, slot)`: aynı slota iki hedef YAPISAL olarak imkânsız.
CREATE TABLE "UserHunt" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "slot" INTEGER NOT NULL,
    "hedefTuru" TEXT,
    "hedefKodu" TEXT,
    "categoryId" TEXT,
    "ilkMesafe" DECIMAL(65,0),
    "ilanTarihi" TIMESTAMP(3),
    "hakGunu" TEXT,
    "menzilBildirildi" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "UserHunt_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "UserHunt_userId_slot_key" ON "UserHunt"("userId", "slot");
CREATE INDEX "UserHunt_userId_idx" ON "UserHunt"("userId");

ALTER TABLE "UserHunt" ADD CONSTRAINT "UserHunt_userId_fkey"
    FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- SINANMA DEFTERİ — Quantum Reforge'un her zar atışı, ATILDIĞI AN.
-- 🔴 ORAN ONDALIK SAKLANIR: `calcBaseChance` 99'dan 0,0748'lik adımlarla iner;
--   tamsayıya yuvarlamak sessiz bir sayı değişimidir ve bu defterin TEK işi
--   sayıyı DEĞİŞTİRMEDEN saklamaktır.
-- 🔴 GERİYE DÖNÜK YAZIM YASAK: `boostItemsUsed` ve `equalLevelBonus` defter
--   açılmadan önce hiçbir yerde tutulmuyordu, o yüzden eski denemelerin oranı
--   geri hesaplanamaz — hesaplansa GÖSTERİLENDEN DÜŞÜK çıkardı. Defter ilk
--   satırını açıldığı gün yazar ve açılış tarihini ekranda söyler.
CREATE TABLE "UserReforgeAttempt" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "itemCode" TEXT NOT NULL,
    "level" INTEGER NOT NULL,
    "effectiveChance" DECIMAL(7,4) NOT NULL,
    "boostItemsUsed" INTEGER NOT NULL DEFAULT 0,
    "equalLevelBonus" BOOLEAN NOT NULL DEFAULT false,
    "success" BOOLEAN NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "UserReforgeAttempt_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "UserReforgeAttempt_userId_createdAt_idx"
    ON "UserReforgeAttempt"("userId", "createdAt");

ALTER TABLE "UserReforgeAttempt" ADD CONSTRAINT "UserReforgeAttempt_userId_fkey"
    FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- SK (2.0) · M1-C — cüzdan sheet'i + uyanış ilerlemesi (göç
-- `20260924100000_sk_wallet_onboarding`, idempotent) + ilk strike (göç
-- `20260925120000_sk_strike`). Taban sıfırdan kurulumda şemanın tamamını
-- yaratır (`tests/ops/kurulum-tabani.test.ts`); göçler burada no-op olur.
CREATE TYPE "SkWalletProvider" AS ENUM ('APPLE', 'GOOGLE');

CREATE TABLE "SkWallet" (
    "userId" TEXT NOT NULL,
    "provider" "SkWalletProvider",
    "connectedAt" TIMESTAMP(3),
    "deferCount" INTEGER NOT NULL DEFAULT 0,
    "lastDeferredAt" TIMESTAMP(3),
    "keyUnits" BIGINT NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SkWallet_pkey" PRIMARY KEY ("userId")
);

CREATE TABLE "SkOnboarding" (
    "userId" TEXT NOT NULL,
    "lastBeat" TEXT NOT NULL,
    "startedAt" TIMESTAMP(3) NOT NULL,
    "completedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SkOnboarding_pkey" PRIMARY KEY ("userId")
);

ALTER TABLE "SkWallet" ADD CONSTRAINT "SkWallet_userId_fkey"
    FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "SkOnboarding" ADD CONSTRAINT "SkOnboarding_userId_fkey"
    FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- İLK STRIKE — ücret affı YOK (DERSLER KARAR 3 · plan h.30 · KARAR 10).
-- 🔴 TEK AÇIK STRIKE: kısmi tekil indeks şemada ifade edilemez; tabanda da
--   durmalı, yoksa sıfırdan kurulan DB çift açık strike'a izin verir.
CREATE TYPE "SkStrikeDurum" AS ENUM ('OPEN', 'SETTLED', 'VOID');

CREATE TABLE "SkStrike" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "side" TEXT NOT NULL,
    "marketId" TEXT NOT NULL,
    "status" "SkStrikeDurum" NOT NULL DEFAULT 'OPEN',
    "position" JSONB NOT NULL,
    "entryPrice" DOUBLE PRECISION NOT NULL,
    "markAtOpen" DOUBLE PRECISION NOT NULL,
    "margin" DOUBLE PRECISION NOT NULL,
    "leverage" DOUBLE PRECISION NOT NULL,
    "openedAt" TIMESTAMP(3) NOT NULL,
    "endsAt" TIMESTAMP(3) NOT NULL,
    "closedAt" TIMESTAMP(3),
    "closeReason" TEXT,
    "exitPrice" DOUBLE PRECISION,
    "pnlNet" DOUBLE PRECISION,
    "pnlPct" DOUBLE PRECISION,
    "won" BOOLEAN,
    "gold" INTEGER NOT NULL DEFAULT 0,
    "result" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SkStrike_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "SkStrike_userId_openedAt_idx" ON "SkStrike"("userId", "openedAt");
CREATE INDEX "SkStrike_status_closedAt_idx" ON "SkStrike"("status", "closedAt");
CREATE UNIQUE INDEX "SkStrike_one_open_per_user" ON "SkStrike"("userId") WHERE "status" = 'OPEN';

ALTER TABLE "SkStrike" ADD CONSTRAINT "SkStrike_userId_fkey"
    FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- SK (2.0) · M1-C · arcade turu (2026-09-26) — taban aynası
CREATE TYPE "SkArcadeTurDurumu" AS ENUM ('OPEN', 'LOCKED', 'SETTLED', 'VOID');

CREATE TABLE "SkArcadeRound" (
    "id" TEXT NOT NULL,
    "poolId" TEXT NOT NULL DEFAULT 'BTC-1m',
    "market" TEXT NOT NULL,
    "roundMs" INTEGER NOT NULL,
    "openAt" TIMESTAMP(3) NOT NULL,
    "lockAt" TIMESTAMP(3) NOT NULL,
    "closeAt" TIMESTAMP(3) NOT NULL,
    "status" "SkArcadeTurDurumu" NOT NULL DEFAULT 'OPEN',
    "lockPrice" DOUBLE PRECISION,
    "closePrice" DOUBLE PRECISION,
    "poolUp" DOUBLE PRECISION,
    "poolDown" DOUBLE PRECISION,
    "lockedAt" TIMESTAMP(3),
    "settledAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SkArcadeRound_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "SkArcadeRound_status_lockAt_idx" ON "SkArcadeRound"("status", "lockAt");
CREATE INDEX "SkArcadeRound_status_closeAt_idx" ON "SkArcadeRound"("status", "closeAt");
CREATE INDEX "SkArcadeRound_poolId_status_lockAt_idx" ON "SkArcadeRound"("poolId", "status", "lockAt");

CREATE TABLE "SkArcadeEntry" (
    "id" TEXT NOT NULL,
    "roundId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "side" TEXT NOT NULL,
    "stake" DOUBLE PRECISION NOT NULL,
    "entryGold" INTEGER NOT NULL,
    "multiple" DOUBLE PRECISION,
    "outcome" TEXT,
    "winningSide" TEXT,
    "payout" DOUBLE PRECISION,
    "profit" DOUBLE PRECISION,
    "jackpot" BOOLEAN,
    "refundedGold" BOOLEAN NOT NULL DEFAULT false,
    "streakDays" INTEGER,
    "settledAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SkArcadeEntry_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "SkArcadeEntry_roundId_userId_key" ON "SkArcadeEntry"("roundId", "userId");
CREATE INDEX "SkArcadeEntry_userId_createdAt_idx" ON "SkArcadeEntry"("userId", "createdAt");

ALTER TABLE "SkArcadeEntry" ADD CONSTRAINT "SkArcadeEntry_roundId_fkey"
    FOREIGN KEY ("roundId") REFERENCES "SkArcadeRound"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "SkArcadeEntry" ADD CONSTRAINT "SkArcadeEntry_userId_fkey"
    FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- SK (2.0) · M3 · S3-B efsane · konsey · oy · hall (2026-09-28) — taban aynası
CREATE TYPE "SkKeeperDurumu" AS ENUM ('ACTIVE', 'HANDED');

CREATE TYPE "SkOneriDurumu" AS ENUM ('OPEN', 'SETTLED');

CREATE TYPE "SkSezonDurumu" AS ENUM ('LIVE', 'CLOSED');

CREATE TABLE "SkKeeper" (
    "id" TEXT NOT NULL,
    "no" INTEGER NOT NULL,
    "userId" TEXT,
    "since" TIMESTAMP(3) NOT NULL,
    "until" TIMESTAMP(3),
    "how" TEXT NOT NULL,
    "palSerial" INTEGER,
    "paidKeyUnits" BIGINT NOT NULL,
    "shieldKeyUnits" BIGINT NOT NULL DEFAULT 0,
    "protectedUntil" TIMESTAMP(3),
    "lastShieldWindow" TIMESTAMP(3),
    "status" "SkKeeperDurumu" NOT NULL DEFAULT 'ACTIVE',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SkKeeper_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "SkCouncilSeat" (
    "id" TEXT NOT NULL,
    "day" TIMESTAMP(3) NOT NULL,
    "seat" INTEGER NOT NULL,
    "userId" TEXT NOT NULL,
    "streak" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SkCouncilSeat_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "SkProposal" (
    "id" TEXT NOT NULL,
    "topic" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "body" TEXT,
    "weekStart" TIMESTAMP(3) NOT NULL,
    "endsAt" TIMESTAMP(3) NOT NULL,
    "appliedBy" TEXT NOT NULL,
    "authoredBy" TEXT NOT NULL DEFAULT 'reader',
    "kararRef" TEXT NOT NULL,
    "status" "SkOneriDurumu" NOT NULL DEFAULT 'OPEN',
    "winnerOptionId" TEXT,
    "tie" BOOLEAN NOT NULL DEFAULT false,
    "totalWeightKeyUnits" BIGINT,
    "voters" INTEGER,
    "settledAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SkProposal_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "SkProposalOption" (
    "id" TEXT NOT NULL,
    "proposalId" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "detail" TEXT NOT NULL,
    "by" TEXT,
    "order" INTEGER NOT NULL,
    "weightKeyUnits" BIGINT,
    "voters" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SkProposalOption_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "SkVote" (
    "id" TEXT NOT NULL,
    "proposalId" TEXT NOT NULL,
    "optionId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "forgeKeyUnits" BIGINT NOT NULL,
    "lockedKeyUnits" BIGINT NOT NULL,
    "weightKeyUnits" BIGINT NOT NULL,
    "lockedUntil" TIMESTAMP(3) NOT NULL,
    "returnedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SkVote_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "SkSeason" (
    "id" TEXT NOT NULL,
    "no" INTEGER NOT NULL,
    "from" TIMESTAMP(3) NOT NULL,
    "to" TIMESTAMP(3) NOT NULL,
    "status" "SkSezonDurumu" NOT NULL DEFAULT 'LIVE',
    "closedAt" TIMESTAMP(3),
    "championsNote" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SkSeason_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "SkChampion" (
    "id" TEXT NOT NULL,
    "seasonId" TEXT NOT NULL,
    "lane" TEXT NOT NULL,
    "userId" TEXT,
    "score" DOUBLE PRECISION NOT NULL,
    "rank" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SkChampion_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "SkKeeper_no_key" ON "SkKeeper"("no");

CREATE INDEX "SkKeeper_userId_idx" ON "SkKeeper"("userId");

CREATE INDEX "SkKeeper_status_idx" ON "SkKeeper"("status");

CREATE INDEX "SkCouncilSeat_userId_day_idx" ON "SkCouncilSeat"("userId", "day");

CREATE UNIQUE INDEX "SkCouncilSeat_day_seat_key" ON "SkCouncilSeat"("day", "seat");

CREATE UNIQUE INDEX "SkCouncilSeat_day_userId_key" ON "SkCouncilSeat"("day", "userId");

CREATE INDEX "SkProposal_status_endsAt_idx" ON "SkProposal"("status", "endsAt");

CREATE UNIQUE INDEX "SkProposal_weekStart_topic_key" ON "SkProposal"("weekStart", "topic");

CREATE UNIQUE INDEX "SkProposalOption_proposalId_key_key" ON "SkProposalOption"("proposalId", "key");

CREATE INDEX "SkVote_optionId_idx" ON "SkVote"("optionId");

CREATE INDEX "SkVote_lockedUntil_returnedAt_idx" ON "SkVote"("lockedUntil", "returnedAt");

CREATE UNIQUE INDEX "SkVote_proposalId_userId_key" ON "SkVote"("proposalId", "userId");

CREATE UNIQUE INDEX "SkSeason_no_key" ON "SkSeason"("no");

CREATE INDEX "SkSeason_status_to_idx" ON "SkSeason"("status", "to");

CREATE UNIQUE INDEX "SkChampion_seasonId_lane_rank_key" ON "SkChampion"("seasonId", "lane", "rank");

ALTER TABLE "SkKeeper" ADD CONSTRAINT "SkKeeper_userId_fkey"
    FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "SkCouncilSeat" ADD CONSTRAINT "SkCouncilSeat_userId_fkey"
    FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "SkProposalOption" ADD CONSTRAINT "SkProposalOption_proposalId_fkey"
    FOREIGN KEY ("proposalId") REFERENCES "SkProposal"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "SkVote" ADD CONSTRAINT "SkVote_proposalId_fkey"
    FOREIGN KEY ("proposalId") REFERENCES "SkProposal"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "SkVote" ADD CONSTRAINT "SkVote_optionId_fkey"
    FOREIGN KEY ("optionId") REFERENCES "SkProposalOption"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "SkProposal" ADD CONSTRAINT "SkProposal_winnerOptionId_fkey"
    FOREIGN KEY ("winnerOptionId") REFERENCES "SkProposalOption"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "SkVote" ADD CONSTRAINT "SkVote_userId_fkey"
    FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "SkChampion" ADD CONSTRAINT "SkChampion_seasonId_fkey"
    FOREIGN KEY ("seasonId") REFERENCES "SkSeason"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "SkChampion" ADD CONSTRAINT "SkChampion_userId_fkey"
    FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

CREATE UNIQUE INDEX "SkKeeper_one_active" ON "SkKeeper"("status") WHERE "status" = 'ACTIVE';

-- SK (2.0) · M3-S4-B · events parimutuel (2026-09-28) — taban aynası
CREATE TYPE "SkEventDurumu" AS ENUM ('OPEN', 'LOCKED', 'RESOLVED', 'VOID');

CREATE TABLE "SkEventMarket" (
    "id" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "symbol" TEXT NOT NULL,
    "pair" TEXT NOT NULL,
    "line" DOUBLE PRECISION NOT NULL,
    "listPrice" DOUBLE PRECISION NOT NULL,
    "listPriceAt" TIMESTAMP(3) NOT NULL,
    "openAt" TIMESTAMP(3) NOT NULL,
    "lockAt" TIMESTAMP(3) NOT NULL,
    "resolvesAt" TIMESTAMP(3) NOT NULL,
    "status" "SkEventDurumu" NOT NULL DEFAULT 'OPEN',
    "resolvePrice" DOUBLE PRECISION,
    "resolvePriceAt" TIMESTAMP(3),
    "outcome" TEXT,
    "poolYes" INTEGER NOT NULL DEFAULT 0,
    "poolNo" INTEGER NOT NULL DEFAULT 0,
    "createdBy" TEXT NOT NULL DEFAULT 'system',
    "sourceCodes" TEXT[],
    "lockedAt" TIMESTAMP(3),
    "resolvedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SkEventMarket_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "SkEventPosition" (
    "id" TEXT NOT NULL,
    "marketId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "side" TEXT NOT NULL,
    "stake" INTEGER NOT NULL,
    "buys" INTEGER NOT NULL DEFAULT 1,
    "multiple" DOUBLE PRECISION,
    "outcome" TEXT,
    "payout" INTEGER,
    "profit" INTEGER,
    "settledAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SkEventPosition_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "SkEventMarket_status_resolvesAt_idx" ON "SkEventMarket"("status", "resolvesAt");

CREATE INDEX "SkEventMarket_status_lockAt_idx" ON "SkEventMarket"("status", "lockAt");

CREATE INDEX "SkEventMarket_resolvedAt_idx" ON "SkEventMarket"("resolvedAt");

CREATE INDEX "SkEventPosition_userId_createdAt_idx" ON "SkEventPosition"("userId", "createdAt");

CREATE UNIQUE INDEX "SkEventPosition_marketId_userId_side_key" ON "SkEventPosition"("marketId", "userId", "side");

ALTER TABLE "SkEventPosition" ADD CONSTRAINT "SkEventPosition_marketId_fkey"
    FOREIGN KEY ("marketId") REFERENCES "SkEventMarket"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "SkEventPosition" ADD CONSTRAINT "SkEventPosition_userId_fkey"
    FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- SK (2.0) · M3-C · sk-piyasa: manipülasyon + launchpad (2026-09-28) — taban aynası
CREATE TYPE "SkTokenLaunchDurumu" AS ENUM ('ACTIVE', 'GRADUATED', 'RUGGED', 'EXPIRED');
CREATE TYPE "SkTokenIslemYonu" AS ENUM ('BUY', 'SELL');
CREATE TYPE "SkManipEmirDurumu" AS ENUM ('OPEN', 'FILLED', 'CANCELLED');
CREATE TYPE "SkManipPozisyonDurumu" AS ENUM ('OPEN', 'CLOSED', 'LIQUIDATED');
CREATE TABLE "SkTokenLaunch" (
    "id" TEXT NOT NULL,
    "creatorId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "ticker" TEXT NOT NULL,
    "antiSniper" BOOLEAN NOT NULL DEFAULT false,
    "vestPct" INTEGER NOT NULL DEFAULT 0,
    "devBuyP1x" INTEGER NOT NULL DEFAULT 0,
    "glyph" INTEGER NOT NULL DEFAULT 0,
    "curveQuote" DOUBLE PRECISION NOT NULL,
    "curveTokens" DOUBLE PRECISION NOT NULL,
    "curveRaised" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "curveSold" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "curveScale" DOUBLE PRECISION NOT NULL DEFAULT 1,
    "volumeUsd" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "status" "SkTokenLaunchDurumu" NOT NULL DEFAULT 'ACTIVE',
    "graduatedAt" TIMESTAMP(3),
    "ruggedAt" TIMESTAMP(3),
    "expiredAt" TIMESTAMP(3),
    "feeBps" INTEGER NOT NULL DEFAULT 100,
    "creatorFeeUnpaidP1x" INTEGER NOT NULL DEFAULT 0,
    "creatorFeeTotalP1x" INTEGER NOT NULL DEFAULT 0,
    "lastSeq" INTEGER NOT NULL DEFAULT 0,
    "lastTradeAt" TIMESTAMP(3) NOT NULL,
    "peakCapUsd" DOUBLE PRECISION NOT NULL,
    "launchedAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SkTokenLaunch_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "SkTokenTrade" (
    "id" TEXT NOT NULL,
    "launchId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "seq" INTEGER NOT NULL,
    "side" "SkTokenIslemYonu" NOT NULL,
    "kind" TEXT NOT NULL,
    "quoteP1x" INTEGER NOT NULL,
    "tokens" DOUBLE PRECISION NOT NULL,
    "feeP1x" INTEGER NOT NULL DEFAULT 0,
    "priceAfter" DOUBLE PRECISION NOT NULL,
    "dev" BOOLEAN NOT NULL DEFAULT false,
    "refId" TEXT,
    "at" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SkTokenTrade_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "SkTokenBag" (
    "id" TEXT NOT NULL,
    "launchId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "amount" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "devAmount" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "costBasisP1x" INTEGER NOT NULL DEFAULT 0,
    "realizedP1x" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SkTokenBag_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "SkFeeClaim" (
    "id" TEXT NOT NULL,
    "launchId" TEXT NOT NULL,
    "creatorId" TEXT NOT NULL,
    "day" TEXT NOT NULL,
    "amountP1x" INTEGER NOT NULL,
    "claimedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SkFeeClaim_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "SkManipOrder" (
    "id" TEXT NOT NULL,
    "instrument" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "side" "SkTokenIslemYonu" NOT NULL,
    "price" DOUBLE PRECISION NOT NULL,
    "size" DOUBLE PRECISION NOT NULL,
    "filled" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "reservedP1x" INTEGER NOT NULL DEFAULT 0,
    "costBasisP1x" INTEGER NOT NULL DEFAULT 0,
    "status" "SkManipEmirDurumu" NOT NULL DEFAULT 'OPEN',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SkManipOrder_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "SkManipPosition" (
    "id" TEXT NOT NULL,
    "instrument" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "side" TEXT NOT NULL,
    "marginP1x" INTEGER NOT NULL,
    "leverage" DOUBLE PRECISION NOT NULL,
    "qty" DOUBLE PRECISION NOT NULL,
    "entry" DOUBLE PRECISION NOT NULL,
    "liq" DOUBLE PRECISION NOT NULL,
    "gold" INTEGER NOT NULL,
    "status" "SkManipPozisyonDurumu" NOT NULL DEFAULT 'OPEN',
    "openKey" TEXT,
    "openedAt" TIMESTAMP(3) NOT NULL,
    "closedAt" TIMESTAMP(3),
    "closePrice" DOUBLE PRECISION,
    "pnlP1x" INTEGER,
    "keyboardId" TEXT,
    "closeReason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SkManipPosition_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "SkManipRealized" (
    "id" TEXT NOT NULL,
    "instrument" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "refId" TEXT,
    "pnlP1x" INTEGER NOT NULL,
    "day" TEXT NOT NULL,
    "at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SkManipRealized_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "SkManipImpact" (
    "id" TEXT NOT NULL,
    "instrument" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "refId" TEXT,
    "sizeUsd" DOUBLE PRECISION NOT NULL,
    "priceBefore" DOUBLE PRECISION NOT NULL,
    "priceAfter" DOUBLE PRECISION NOT NULL,
    "at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SkManipImpact_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "SkTokenLaunch_ticker_key" ON "SkTokenLaunch"("ticker");
CREATE INDEX "SkTokenLaunch_status_launchedAt_idx" ON "SkTokenLaunch"("status", "launchedAt");
CREATE INDEX "SkTokenLaunch_creatorId_launchedAt_idx" ON "SkTokenLaunch"("creatorId", "launchedAt");
CREATE INDEX "SkTokenTrade_launchId_at_idx" ON "SkTokenTrade"("launchId", "at");
CREATE INDEX "SkTokenTrade_userId_at_idx" ON "SkTokenTrade"("userId", "at");
CREATE UNIQUE INDEX "SkTokenTrade_launchId_seq_key" ON "SkTokenTrade"("launchId", "seq");
CREATE INDEX "SkTokenBag_userId_updatedAt_idx" ON "SkTokenBag"("userId", "updatedAt");
CREATE UNIQUE INDEX "SkTokenBag_launchId_userId_key" ON "SkTokenBag"("launchId", "userId");
CREATE INDEX "SkFeeClaim_creatorId_claimedAt_idx" ON "SkFeeClaim"("creatorId", "claimedAt");
CREATE UNIQUE INDEX "SkFeeClaim_launchId_day_key" ON "SkFeeClaim"("launchId", "day");
CREATE INDEX "SkManipOrder_instrument_status_price_idx" ON "SkManipOrder"("instrument", "status", "price");
CREATE INDEX "SkManipOrder_userId_createdAt_idx" ON "SkManipOrder"("userId", "createdAt");
CREATE UNIQUE INDEX "SkManipPosition_openKey_key" ON "SkManipPosition"("openKey");
CREATE INDEX "SkManipPosition_instrument_status_idx" ON "SkManipPosition"("instrument", "status");
CREATE INDEX "SkManipPosition_userId_status_openedAt_idx" ON "SkManipPosition"("userId", "status", "openedAt");
CREATE INDEX "SkManipPosition_status_keyboardId_idx" ON "SkManipPosition"("status", "keyboardId");
CREATE INDEX "SkManipRealized_day_userId_idx" ON "SkManipRealized"("day", "userId");
CREATE INDEX "SkManipRealized_instrument_at_idx" ON "SkManipRealized"("instrument", "at");
CREATE INDEX "SkManipImpact_instrument_at_idx" ON "SkManipImpact"("instrument", "at");
CREATE INDEX "SkManipImpact_instrument_sizeUsd_idx" ON "SkManipImpact"("instrument", "sizeUsd");
ALTER TABLE "SkTokenLaunch" ADD CONSTRAINT "SkTokenLaunch_creatorId_fkey" FOREIGN KEY ("creatorId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "SkTokenTrade" ADD CONSTRAINT "SkTokenTrade_launchId_fkey" FOREIGN KEY ("launchId") REFERENCES "SkTokenLaunch"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "SkTokenTrade" ADD CONSTRAINT "SkTokenTrade_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "SkTokenBag" ADD CONSTRAINT "SkTokenBag_launchId_fkey" FOREIGN KEY ("launchId") REFERENCES "SkTokenLaunch"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "SkTokenBag" ADD CONSTRAINT "SkTokenBag_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "SkFeeClaim" ADD CONSTRAINT "SkFeeClaim_launchId_fkey" FOREIGN KEY ("launchId") REFERENCES "SkTokenLaunch"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "SkFeeClaim" ADD CONSTRAINT "SkFeeClaim_creatorId_fkey" FOREIGN KEY ("creatorId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "SkManipOrder" ADD CONSTRAINT "SkManipOrder_instrument_fkey" FOREIGN KEY ("instrument") REFERENCES "SkTokenLaunch"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "SkManipOrder" ADD CONSTRAINT "SkManipOrder_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "SkManipPosition" ADD CONSTRAINT "SkManipPosition_instrument_fkey" FOREIGN KEY ("instrument") REFERENCES "SkTokenLaunch"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "SkManipPosition" ADD CONSTRAINT "SkManipPosition_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "SkManipRealized" ADD CONSTRAINT "SkManipRealized_instrument_fkey" FOREIGN KEY ("instrument") REFERENCES "SkTokenLaunch"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "SkManipRealized" ADD CONSTRAINT "SkManipRealized_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "SkManipImpact" ADD CONSTRAINT "SkManipImpact_instrument_fkey" FOREIGN KEY ("instrument") REFERENCES "SkTokenLaunch"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "SkManipImpact" ADD CONSTRAINT "SkManipImpact_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- SK (2.0) · M3-E · davet + hediye (2026-09-28) — taban aynası (göç `20261007120000_sk_m3_buyume`)
CREATE TYPE "SkDavetAsamasi" AS ENUM ('SENT', 'JOINED', 'PLAYING');
CREATE TYPE "SkHediyeDurumu" AS ENUM ('WAITING', 'CLAIMED', 'RETURNED');
CREATE TABLE "SkInviteCode" (
    "userId" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "SkInviteCode_pkey" PRIMARY KEY ("userId")
);
CREATE TABLE "SkInvite" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "inviterId" TEXT NOT NULL,
    "inviteeId" TEXT NOT NULL,
    "stage" "SkDavetAsamasi" NOT NULL DEFAULT 'SENT',
    "acceptedAt" TIMESTAMP(3) NOT NULL,
    "joinedAt" TIMESTAMP(3),
    "playedAt" TIMESTAMP(3),
    "rewardedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "SkInvite_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "SkGift" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "fromId" TEXT NOT NULL,
    "toId" TEXT NOT NULL,
    "itemCode" TEXT NOT NULL,
    "level" INTEGER NOT NULL DEFAULT 0,
    "qty" INTEGER NOT NULL,
    "status" "SkHediyeDurumu" NOT NULL DEFAULT 'WAITING',
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "claimedAt" TIMESTAMP(3),
    "returnedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "SkGift_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "SkInviteCode_code_key" ON "SkInviteCode"("code");
CREATE UNIQUE INDEX "SkInvite_inviteeId_key" ON "SkInvite"("inviteeId");
CREATE INDEX "SkInvite_inviterId_acceptedAt_idx" ON "SkInvite"("inviterId", "acceptedAt");
CREATE INDEX "SkInvite_stage_idx" ON "SkInvite"("stage");
CREATE UNIQUE INDEX "SkGift_code_key" ON "SkGift"("code");
CREATE INDEX "SkGift_status_expiresAt_idx" ON "SkGift"("status", "expiresAt");
CREATE INDEX "SkGift_fromId_createdAt_idx" ON "SkGift"("fromId", "createdAt");
CREATE INDEX "SkGift_toId_status_idx" ON "SkGift"("toId", "status");
ALTER TABLE "SkInviteCode" ADD CONSTRAINT "SkInviteCode_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "SkInvite" ADD CONSTRAINT "SkInvite_inviterId_fkey" FOREIGN KEY ("inviterId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "SkInvite" ADD CONSTRAINT "SkInvite_inviteeId_fkey" FOREIGN KEY ("inviteeId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "SkGift" ADD CONSTRAINT "SkGift_fromId_fkey" FOREIGN KEY ("fromId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "SkGift" ADD CONSTRAINT "SkGift_toId_fkey" FOREIGN KEY ("toId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- SK (2.0) · M3-S4-D · şeffaflık günlük defteri (2026-09-28) — taban aynası
CREATE TABLE "SkTreasuryDaily" (
    "id" TEXT NOT NULL,
    "day" DATE NOT NULL,
    "rows" INTEGER NOT NULL,
    "netP1x" DECIMAL(36,6) NOT NULL,
    "mintedP1x" DECIMAL(36,6) NOT NULL,
    "burnedP1x" DECIMAL(36,6) NOT NULL,
    "arcadeStakedP1x" DECIMAL(36,6) NOT NULL,
    "arcadePaidP1x" DECIMAL(36,6) NOT NULL,
    "arcadeRefundedP1x" DECIMAL(36,6) NOT NULL,
    "positionMarginP1x" DECIMAL(36,6) NOT NULL,
    "positionPaidP1x" DECIMAL(36,6) NOT NULL,
    "eventStakedP1x" DECIMAL(36,6) NOT NULL,
    "eventPaidP1x" DECIMAL(36,6) NOT NULL,
    "launchFeesP1x" DECIMAL(36,6) NOT NULL,
    "keysMintedUnits" BIGINT,
    "h2oPaid" DECIMAL(36,6) NOT NULL,
    "goldPaid" INTEGER NOT NULL,
    "byKind" JSONB NOT NULL,
    "signature" TEXT,
    "signatureKeyId" TEXT,
    "signatureVersion" TEXT,
    "computedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SkTreasuryDaily_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "SkTreasuryDaily_day_key" ON "SkTreasuryDaily"("day");

-- SK (2.0) · M4 · S5-0 · LFK · Merge Fall · Arena (2026-09-29) — taban aynası (göç `20261008120000_sk_m4`)
CREATE TYPE "SkRunStatus" AS ENUM ('OPEN', 'DONE', 'VOID');
CREATE TYPE "SkLfkItemMode" AS ENUM ('REFLEX', 'FOCUS', 'BOTH');
CREATE TYPE "SkLfkRunMode" AS ENUM ('LASER');
CREATE TYPE "SkDuelOutcome" AS ENUM ('A', 'B', 'DRAW', 'FORFEIT_A', 'FORFEIT_B');
CREATE TYPE "SkDuelStatus" AS ENUM ('LIVE', 'DONE', 'VOID');
CREATE TYPE "SkRoyaleStatus" AS ENUM ('LOBBY', 'LIVE', 'DONE', 'CANCELLED');
CREATE TABLE "SkLfkItem" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "baseId" TEXT NOT NULL,
    "rarity" TEXT NOT NULL,
    "roll" DOUBLE PRECISION NOT NULL,
    "affixId" TEXT NOT NULL,
    "affixRoll" DOUBLE PRECISION NOT NULL,
    "plus" INTEGER NOT NULL DEFAULT 0,
    "mode" "SkLfkItemMode" NOT NULL,
    "equipped" BOOLEAN NOT NULL DEFAULT false,
    "nftItemId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "SkLfkItem_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "SkLfkRun" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "mode" "SkLfkRunMode" NOT NULL DEFAULT 'LASER',
    "seed" TEXT NOT NULL,
    "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "finishedAt" TIMESTAMP(3),
    "hitsJson" JSONB,
    "points" INTEGER,
    "quality" DOUBLE PRECISION,
    "grade" TEXT,
    "gold" INTEGER,
    "dropItemId" TEXT,
    "status" "SkRunStatus" NOT NULL DEFAULT 'OPEN',
    "voidReason" TEXT,
    CONSTRAINT "SkLfkRun_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "SkFocusSession" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "durationS" INTEGER NOT NULL,
    "market" TEXT NOT NULL,
    "bankrollP1x" DECIMAL(36,6) NOT NULL,
    "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "endsAt" TIMESTAMP(3) NOT NULL,
    "equityEndP1x" DECIMAL(36,6),
    "pnlPct" DECIMAL(12,6),
    "points" INTEGER,
    "grade" TEXT,
    "gold" INTEGER,
    "dropItemId" TEXT,
    "status" "SkRunStatus" NOT NULL DEFAULT 'OPEN',
    "voidReason" TEXT,
    "clientKey" TEXT,
    CONSTRAINT "SkFocusSession_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "SkMergeFallGame" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "seed" TEXT NOT NULL,
    "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "finishedAt" TIMESTAMP(3),
    "movesJson" JSONB,
    "volSamplesJson" JSONB,
    "score" INTEGER,
    "chainMax" INTEGER,
    "tierMax" INTEGER,
    "gold" INTEGER,
    "dropTier" INTEGER,
    "status" "SkRunStatus" NOT NULL DEFAULT 'OPEN',
    "voidReason" TEXT,
    CONSTRAINT "SkMergeFallGame_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "SkArenaRating" (
    "userId" TEXT NOT NULL,
    "elo" INTEGER NOT NULL DEFAULT 1200,
    "league" TEXT NOT NULL DEFAULT 'copper',
    "wins" INTEGER NOT NULL DEFAULT 0,
    "losses" INTEGER NOT NULL DEFAULT 0,
    "draws" INTEGER NOT NULL DEFAULT 0,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "SkArenaRating_pkey" PRIMARY KEY ("userId")
);
CREATE TABLE "SkArenaQueue" (
    "userId" TEXT NOT NULL,
    "durationS" INTEGER NOT NULL,
    "elo" INTEGER NOT NULL,
    "enqueuedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "SkArenaQueue_pkey" PRIMARY KEY ("userId")
);
CREATE TABLE "SkDuel" (
    "id" TEXT NOT NULL,
    "aUserId" TEXT NOT NULL,
    "bUserId" TEXT NOT NULL,
    "durationS" INTEGER NOT NULL,
    "market" TEXT NOT NULL,
    "bankrollP1x" DECIMAL(36,6) NOT NULL,
    "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "endsAt" TIMESTAMP(3) NOT NULL,
    "aEquityP1x" DECIMAL(36,6),
    "bEquityP1x" DECIMAL(36,6),
    "outcome" "SkDuelOutcome",
    "eloDeltaA" INTEGER,
    "eloDeltaB" INTEGER,
    "goldA" INTEGER,
    "goldB" INTEGER,
    "pointsA" INTEGER,
    "pointsB" INTEGER,
    "status" "SkDuelStatus" NOT NULL DEFAULT 'LIVE',
    "idempotency" TEXT,
    "voidReason" TEXT,
    CONSTRAINT "SkDuel_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "SkRoyale" (
    "id" TEXT NOT NULL,
    "slotAt" TIMESTAMP(3) NOT NULL,
    "lobbyOpenAt" TIMESTAMP(3) NOT NULL,
    "market" TEXT NOT NULL,
    "bankrollP1x" DECIMAL(36,6) NOT NULL,
    "status" "SkRoyaleStatus" NOT NULL DEFAULT 'LOBBY',
    "nextOutAt" TIMESTAMP(3),
    "seatCount" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "SkRoyale_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "SkRoyaleSeat" (
    "royaleId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "joinedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "equityP1x" DECIMAL(36,6),
    "outAt" TIMESTAMP(3),
    "place" INTEGER,
    "gold" INTEGER,
    "points" INTEGER,
    "cosmeticRarity" TEXT,
    "refunded" BOOLEAN NOT NULL DEFAULT false,
    CONSTRAINT "SkRoyaleSeat_pkey" PRIMARY KEY ("royaleId","userId")
);
CREATE INDEX "SkLfkItem_userId_equipped_idx" ON "SkLfkItem"("userId", "equipped");
CREATE INDEX "SkLfkRun_userId_status_idx" ON "SkLfkRun"("userId", "status");
CREATE INDEX "SkLfkRun_status_finishedAt_idx" ON "SkLfkRun"("status", "finishedAt");
CREATE INDEX "SkFocusSession_userId_status_idx" ON "SkFocusSession"("userId", "status");
CREATE INDEX "SkFocusSession_status_endsAt_idx" ON "SkFocusSession"("status", "endsAt");
CREATE UNIQUE INDEX "SkFocusSession_userId_clientKey_key" ON "SkFocusSession"("userId", "clientKey");
CREATE INDEX "SkMergeFallGame_userId_status_idx" ON "SkMergeFallGame"("userId", "status");
CREATE INDEX "SkMergeFallGame_status_finishedAt_idx" ON "SkMergeFallGame"("status", "finishedAt");
CREATE INDEX "SkArenaRating_elo_idx" ON "SkArenaRating"("elo");
CREATE INDEX "SkArenaQueue_durationS_enqueuedAt_idx" ON "SkArenaQueue"("durationS", "enqueuedAt");
CREATE UNIQUE INDEX "SkDuel_idempotency_key" ON "SkDuel"("idempotency");
CREATE INDEX "SkDuel_status_endsAt_idx" ON "SkDuel"("status", "endsAt");
CREATE INDEX "SkDuel_aUserId_startedAt_idx" ON "SkDuel"("aUserId", "startedAt");
CREATE INDEX "SkDuel_bUserId_startedAt_idx" ON "SkDuel"("bUserId", "startedAt");
CREATE UNIQUE INDEX "SkRoyale_slotAt_key" ON "SkRoyale"("slotAt");
CREATE INDEX "SkRoyale_status_slotAt_idx" ON "SkRoyale"("status", "slotAt");
CREATE INDEX "SkRoyaleSeat_userId_joinedAt_idx" ON "SkRoyaleSeat"("userId", "joinedAt");
ALTER TABLE "SkLfkItem" ADD CONSTRAINT "SkLfkItem_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "SkLfkRun" ADD CONSTRAINT "SkLfkRun_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "SkFocusSession" ADD CONSTRAINT "SkFocusSession_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
-- SK (2.0) · M4 · S5-a′ · LFK demirci adalet kaydı (2026-10-02) — taban aynası (göç `20261011170000_sk_lfk_bag`)
CREATE TYPE "SkLfkForgeAction" AS ENUM ('PLUS', 'REFORGE');
CREATE TABLE "SkLfkForgeLog" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "itemId" TEXT NOT NULL,
    "attemptId" TEXT NOT NULL,
    "action" "SkLfkForgeAction" NOT NULL,
    "costGold" INTEGER NOT NULL,
    "chanceBps" INTEGER,
    "success" BOOLEAN NOT NULL,
    "beforeJson" JSONB NOT NULL,
    "afterJson" JSONB NOT NULL,
    "rollIds" TEXT[],
    "resultJson" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "SkLfkForgeLog_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "SkLfkForgeLog_userId_attemptId_key" ON "SkLfkForgeLog"("userId", "attemptId");
CREATE INDEX "SkLfkForgeLog_itemId_createdAt_idx" ON "SkLfkForgeLog"("itemId", "createdAt");
ALTER TABLE "SkLfkForgeLog" ADD CONSTRAINT "SkLfkForgeLog_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "SkLfkForgeLog" ADD CONSTRAINT "SkLfkForgeLog_itemId_fkey" FOREIGN KEY ("itemId") REFERENCES "SkLfkItem"("id") ON DELETE CASCADE ON UPDATE CASCADE;
-- (S5-a′ ayna sonu)
ALTER TABLE "SkMergeFallGame" ADD CONSTRAINT "SkMergeFallGame_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "SkArenaRating" ADD CONSTRAINT "SkArenaRating_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "SkArenaQueue" ADD CONSTRAINT "SkArenaQueue_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "SkDuel" ADD CONSTRAINT "SkDuel_aUserId_fkey" FOREIGN KEY ("aUserId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "SkDuel" ADD CONSTRAINT "SkDuel_bUserId_fkey" FOREIGN KEY ("bUserId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "SkRoyaleSeat" ADD CONSTRAINT "SkRoyaleSeat_royaleId_fkey" FOREIGN KEY ("royaleId") REFERENCES "SkRoyale"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "SkRoyaleSeat" ADD CONSTRAINT "SkRoyaleSeat_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
-- SK (2.0) · M2 çekirdek (2026-09-28) — taban aynası (yeni tablolar; mevcut
-- tablolara eklenen sütunlar ve `ActiveMission.keyboardRef` FK'si `20260928120000_sk_m2`de)
CREATE TYPE "SkForgeKind" AS ENUM ('KEYBOARD', 'MASTER');

CREATE TYPE "SkTier" AS ENUM ('STANDARD', 'PARAGON', 'ANCIENT', 'LEGENDARY', 'ANCIENT_LEGENDARY', 'PRIMAL', 'PAL');

CREATE TYPE "SkKeyboardStatus" AS ENUM ('ACTIVE', 'EMBER');

CREATE TYPE "SkRollPurpose" AS ENUM ('FORGE', 'PACK');

CREATE TYPE "SkPackId" AS ENUM ('SCROLL', 'COSMETIC');

CREATE TYPE "SkPackCurrency" AS ENUM ('GOLD', 'H2O');

CREATE TABLE "SkKeyboard" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "userItemId" TEXT NOT NULL,
    "kind" "SkForgeKind" NOT NULL,
    "tier" "SkTier" NOT NULL DEFAULT 'STANDARD',
    "plus" INTEGER NOT NULL DEFAULT 0,
    "serial" INTEGER NOT NULL,
    "season" INTEGER NOT NULL DEFAULT 1,
    "batteryPlay" INTEGER NOT NULL DEFAULT 3,
    "batteryRanked" INTEGER NOT NULL DEFAULT 3,
    "equipped" BOOLEAN NOT NULL DEFAULT false,
    "trialEndsAt" TIMESTAMP(3),
    "status" "SkKeyboardStatus" NOT NULL DEFAULT 'ACTIVE',
    "keysSpent" DECIMAL(36,0) NOT NULL DEFAULT 0,
    "legend" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SkKeyboard_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "SkSeed" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "serverSeed" TEXT NOT NULL,
    "hash" TEXT NOT NULL,
    "nonceCount" INTEGER NOT NULL DEFAULT 0,
    "rotateAt" INTEGER NOT NULL DEFAULT 20,
    "revealedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SkSeed_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "SkRoll" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "seedId" TEXT NOT NULL,
    "nonce" INTEGER NOT NULL,
    "clientSeed" TEXT NOT NULL,
    "bps" INTEGER NOT NULL,
    "purpose" "SkRollPurpose" NOT NULL,
    "refId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SkRoll_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "SkForgeLog" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "strikeId" TEXT NOT NULL,
    "keyboardId" TEXT NOT NULL,
    "stepIndex" INTEGER NOT NULL,
    "fromTier" "SkTier" NOT NULL,
    "fromPlus" INTEGER NOT NULL,
    "toTier" "SkTier" NOT NULL,
    "toPlus" INTEGER NOT NULL,
    "boost" BOOLEAN NOT NULL DEFAULT false,
    "copy" BOOLEAN NOT NULL DEFAULT false,
    "costGold" INTEGER NOT NULL DEFAULT 0,
    "costP1x" DECIMAL(36,6) NOT NULL DEFAULT 0,
    "costKeys" DECIMAL(36,0) NOT NULL DEFAULT 0,
    "chanceBps" INTEGER NOT NULL,
    "rollId" TEXT NOT NULL,
    "success" BOOLEAN NOT NULL,
    "resultJson" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SkForgeLog_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "SkPackOpening" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "openingId" TEXT NOT NULL,
    "packId" "SkPackId" NOT NULL,
    "currency" "SkPackCurrency" NOT NULL,
    "price" INTEGER NOT NULL,
    "chainFee" INTEGER NOT NULL DEFAULT 0,
    "rollId" TEXT NOT NULL,
    "oddsRowId" TEXT NOT NULL,
    "rewardJson" JSONB NOT NULL,
    "cosmeticRollId" TEXT,
    "buybackUntil" TIMESTAMP(3) NOT NULL,
    "soldBackAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SkPackOpening_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "SkKeyboard_userItemId_key" ON "SkKeyboard"("userItemId");

CREATE INDEX "SkKeyboard_userId_kind_idx" ON "SkKeyboard"("userId", "kind");

CREATE UNIQUE INDEX "SkKeyboard_userId_serial_key" ON "SkKeyboard"("userId", "serial");

CREATE INDEX "SkSeed_userId_createdAt_idx" ON "SkSeed"("userId", "createdAt");

CREATE INDEX "SkRoll_userId_createdAt_idx" ON "SkRoll"("userId", "createdAt");

CREATE UNIQUE INDEX "SkRoll_seedId_nonce_key" ON "SkRoll"("seedId", "nonce");

CREATE UNIQUE INDEX "SkForgeLog_rollId_key" ON "SkForgeLog"("rollId");

CREATE INDEX "SkForgeLog_userId_createdAt_idx" ON "SkForgeLog"("userId", "createdAt");

CREATE UNIQUE INDEX "SkForgeLog_userId_strikeId_key" ON "SkForgeLog"("userId", "strikeId");

CREATE UNIQUE INDEX "SkPackOpening_rollId_key" ON "SkPackOpening"("rollId");

CREATE UNIQUE INDEX "SkPackOpening_cosmeticRollId_key" ON "SkPackOpening"("cosmeticRollId");

CREATE INDEX "SkPackOpening_userId_createdAt_idx" ON "SkPackOpening"("userId", "createdAt");

CREATE UNIQUE INDEX "SkPackOpening_userId_openingId_key" ON "SkPackOpening"("userId", "openingId");

ALTER TABLE "SkKeyboard" ADD CONSTRAINT "SkKeyboard_userId_fkey"
    FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "SkKeyboard" ADD CONSTRAINT "SkKeyboard_userItemId_fkey"
    FOREIGN KEY ("userItemId") REFERENCES "UserItem"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "SkSeed" ADD CONSTRAINT "SkSeed_userId_fkey"
    FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "SkRoll" ADD CONSTRAINT "SkRoll_userId_fkey"
    FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "SkRoll" ADD CONSTRAINT "SkRoll_seedId_fkey"
    FOREIGN KEY ("seedId") REFERENCES "SkSeed"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "SkForgeLog" ADD CONSTRAINT "SkForgeLog_userId_fkey"
    FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "SkForgeLog" ADD CONSTRAINT "SkForgeLog_keyboardId_fkey"
    FOREIGN KEY ("keyboardId") REFERENCES "SkKeyboard"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "SkForgeLog" ADD CONSTRAINT "SkForgeLog_rollId_fkey"
    FOREIGN KEY ("rollId") REFERENCES "SkRoll"("id") ON DELETE NO ACTION ON UPDATE CASCADE;

ALTER TABLE "SkPackOpening" ADD CONSTRAINT "SkPackOpening_userId_fkey"
    FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "SkPackOpening" ADD CONSTRAINT "SkPackOpening_rollId_fkey"
    FOREIGN KEY ("rollId") REFERENCES "SkRoll"("id") ON DELETE NO ACTION ON UPDATE CASCADE;

ALTER TABLE "SkPackOpening" ADD CONSTRAINT "SkPackOpening_cosmeticRollId_fkey"
    FOREIGN KEY ("cosmeticRollId") REFERENCES "SkRoll"("id") ON DELETE NO ACTION ON UPDATE CASCADE;

CREATE UNIQUE INDEX "SkKeyboard_one_equipped_per_user" ON "SkKeyboard"("userId") WHERE "equipped";
CREATE UNIQUE INDEX "SkSeed_one_open_per_user" ON "SkSeed"("userId") WHERE "revealedAt" IS NULL;

-- M3-A · S3-A kesim (2026-09-28) — ayna: `20260930230000_sk_m3_kesim`
CREATE TABLE "SkLaneEntry" (
    "id" TEXT NOT NULL,
    "lane" TEXT NOT NULL,
    "windowStart" TIMESTAMP(3) NOT NULL,
    "userId" TEXT NOT NULL,
    "score" DOUBLE PRECISION NOT NULL,
    "rank" INTEGER NOT NULL,
    "source" TEXT NOT NULL,
    "frozenAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SkLaneEntry_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "SkLaneEntry_lane_windowStart_userId_key" ON "SkLaneEntry"("lane", "windowStart", "userId");
CREATE INDEX "SkLaneEntry_lane_windowStart_rank_idx" ON "SkLaneEntry"("lane", "windowStart", "rank");
CREATE INDEX "SkLaneEntry_userId_windowStart_idx" ON "SkLaneEntry"("userId", "windowStart");

CREATE TABLE "SkCutoff" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "windowStart" TIMESTAMP(3) NOT NULL,
    "cutoffAt" TIMESTAMP(3) NOT NULL,
    "scheduled" BOOLEAN NOT NULL DEFAULT true,
    "lines" JSONB NOT NULL,
    "grossKey" BIGINT NOT NULL DEFAULT 0,
    "rentKey" BIGINT NOT NULL DEFAULT 0,
    "shieldKey" BIGINT NOT NULL DEFAULT 0,
    "totalKey" BIGINT NOT NULL DEFAULT 0,
    "h2oCenti" INTEGER NOT NULL DEFAULT 0,
    "goldQty" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "goldPaid" INTEGER NOT NULL DEFAULT 0,
    "solUsd" DOUBLE PRECISION,
    "craftTrades" INTEGER NOT NULL DEFAULT 0,
    "summary" TEXT NOT NULL,
    "digest" TEXT NOT NULL,
    "signature" TEXT,
    "signatureKeyId" TEXT,
    "signatureVersion" TEXT,
    "mutationId" TEXT,
    "paidAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SkCutoff_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "SkCutoff_userId_windowStart_key" ON "SkCutoff"("userId", "windowStart");
CREATE INDEX "SkCutoff_windowStart_idx" ON "SkCutoff"("windowStart");
CREATE INDEX "SkCutoff_userId_createdAt_idx" ON "SkCutoff"("userId", "createdAt");

ALTER TABLE "SkLaneEntry" ADD CONSTRAINT "SkLaneEntry_userId_fkey"
    FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "SkCutoff" ADD CONSTRAINT "SkCutoff_userId_fkey"
    FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- SK (2.0) · COINS · Kasa takası defteri (2026-09-29, KARAR 27 (a)) — taban aynası.
-- Donduran trigger + fonksiyon göçte (`20260929050000_coin_kasa`); taban yalnız tabloyu kurar.
CREATE TABLE "CoinKasaIslemi" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "coinSymbol" TEXT NOT NULL,
    "side" TEXT NOT NULL,
    "quantityE8" BIGINT NOT NULL,
    "priceP1x" DECIMAL(36,6) NOT NULL,
    "tickAt" TIMESTAMPTZ(3) NOT NULL,
    "exactP1x" DECIMAL(36,8) NOT NULL,
    "grossP1x" BIGINT NOT NULL,
    "feeP1x" BIGINT NOT NULL,
    "netP1x" BIGINT NOT NULL,
    "clientKey" TEXT NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CoinKasaIslemi_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "CoinKasaIslemi_side_kilidi" CHECK ("side" IN ('BUY', 'SELL')),
    CONSTRAINT "CoinKasaIslemi_miktar_kilidi" CHECK ("quantityE8" > 0 AND "priceP1x" > 0 AND "exactP1x" > 0),
    CONSTRAINT "CoinKasaIslemi_ucret_kilidi" CHECK (
      "feeP1x" >= 0 AND "grossP1x" >= 0 AND "netP1x" >= 0
      AND (("side" = 'BUY' AND "netP1x" = "grossP1x" + "feeP1x") OR ("side" = 'SELL' AND "netP1x" = "grossP1x" - "feeP1x"))
    )
);

CREATE UNIQUE INDEX "CoinKasaIslemi_userId_clientKey_key" ON "CoinKasaIslemi"("userId", "clientKey");
CREATE INDEX "CoinKasaIslemi_userId_createdAt_idx" ON "CoinKasaIslemi"("userId", "createdAt");
CREATE INDEX "CoinKasaIslemi_coinSymbol_tickAt_idx" ON "CoinKasaIslemi"("coinSymbol", "tickAt");

-- SK (2.0) · M5 · S6-c · presenter kum havuzu + denetim satırı (2026-10-01) — taban aynası (göç `20261010120000_sk_m5`)
CREATE TYPE "SkSunumEylemi" AS ENUM ('SAAT', 'ZORLA');
CREATE TABLE "SkKumHavuzu" (
    "userId" TEXT NOT NULL,
    "note" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SkKumHavuzu_pkey" PRIMARY KEY ("userId")
);
CREATE TABLE "SkSunumKaydi" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "eylem" "SkSunumEylemi" NOT NULL,
    "tur" TEXT,
    "ortam" TEXT NOT NULL,
    "girdi" JSONB NOT NULL,
    "sonuc" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SkSunumKaydi_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "SkSunumKaydi_userId_createdAt_idx" ON "SkSunumKaydi"("userId", "createdAt");

ALTER TABLE "SkKumHavuzu" ADD CONSTRAINT "SkKumHavuzu_userId_fkey"
    FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "SkSunumKaydi" ADD CONSTRAINT "SkSunumKaydi_userId_fkey"
    FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- SK (2.0) · S2-b' · Fun tahtası gizliliği (2026-10-01) — taban aynası.
-- Göç `20261011120000_sk_terminal_klavye` aynı tabloyu `IF NOT EXISTS` ile kurar (çakışmaz).
CREATE TABLE "SkTerminalPrivacy" (
    "userId" TEXT NOT NULL,
    "hideLive" BOOLEAN NOT NULL DEFAULT false,
    "blockCopy" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SkTerminalPrivacy_pkey" PRIMARY KEY ("userId")
);

ALTER TABLE "SkTerminalPrivacy" ADD CONSTRAINT "SkTerminalPrivacy_userId_fkey"
    FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- SK (2.0) · S6 · sk-ajan · SK·AI izleme/koşul uyarıları + üç an (2026-10-01) — taban aynası (göç `20261011140000_sk_ajan`)
CREATE TYPE "SkAjanKosulYonu" AS ENUM ('ABOVE', 'BELOW');
CREATE TYPE "SkAjanKosulDurumu" AS ENUM ('PENDING', 'FIRED', 'CANCELLED');
CREATE TYPE "SkAjanMesajTuru" AS ENUM ('WATCH_MOVE', 'CONDITION_HIT', 'LIQUIDATION_CLOSE', 'CUTOFF_REWARD', 'CUTOFF_NONE', 'RANK_DROPPED');
CREATE TABLE "SkAgentWatch" (
    "userId" TEXT NOT NULL,
    "market" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SkAgentWatch_pkey" PRIMARY KEY ("userId","market")
);
CREATE TABLE "SkAgentCondition" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "market" TEXT NOT NULL,
    "op" "SkAjanKosulYonu" NOT NULL,
    "price" DECIMAL(36,8) NOT NULL,
    "thenSide" TEXT,
    "status" "SkAjanKosulDurumu" NOT NULL DEFAULT 'PENDING',
    "firedAt" TIMESTAMP(3),
    "firedPrice" DECIMAL(36,8),
    "cancelledAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SkAgentCondition_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "SkAgentMessage" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "kind" "SkAjanMesajTuru" NOT NULL,
    "eventKey" TEXT NOT NULL,
    "notice" BOOLEAN NOT NULL DEFAULT false,
    "data" JSONB NOT NULL,
    "pushedAt" TIMESTAMP(3),
    "readAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SkAgentMessage_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "SkAgentRank" (
    "userId" TEXT NOT NULL,
    "lane" TEXT NOT NULL,
    "windowStart" TIMESTAMP(3) NOT NULL,
    "rank" INTEGER NOT NULL,
    "inTop" BOOLEAN NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SkAgentRank_pkey" PRIMARY KEY ("userId","lane","windowStart")
);
CREATE TABLE "SkAgentPreference" (
    "userId" TEXT NOT NULL,
    "notifyOptIn" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SkAgentPreference_pkey" PRIMARY KEY ("userId")
);
CREATE INDEX "SkAgentWatch_market_idx" ON "SkAgentWatch"("market");
CREATE INDEX "SkAgentCondition_status_market_idx" ON "SkAgentCondition"("status", "market");
CREATE INDEX "SkAgentCondition_userId_status_idx" ON "SkAgentCondition"("userId", "status");
CREATE INDEX "SkAgentMessage_userId_createdAt_idx" ON "SkAgentMessage"("userId", "createdAt");
CREATE INDEX "SkAgentMessage_userId_notice_createdAt_idx" ON "SkAgentMessage"("userId", "notice", "createdAt");
CREATE UNIQUE INDEX "SkAgentMessage_userId_eventKey_key" ON "SkAgentMessage"("userId", "eventKey");
CREATE INDEX "SkAgentRank_lane_windowStart_idx" ON "SkAgentRank"("lane", "windowStart");

ALTER TABLE "SkAgentWatch" ADD CONSTRAINT "SkAgentWatch_userId_fkey"
    FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "SkAgentCondition" ADD CONSTRAINT "SkAgentCondition_userId_fkey"
    FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "SkAgentMessage" ADD CONSTRAINT "SkAgentMessage_userId_fkey"
    FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "SkAgentRank" ADD CONSTRAINT "SkAgentRank_userId_fkey"
    FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "SkAgentPreference" ADD CONSTRAINT "SkAgentPreference_userId_fkey"
    FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- SK (2.0) · TRAIN · TS-0 · sefer · tur · dolum · sinyal · ilerleme (2026-10-02) — taban aynası (göç `20261011160000_sk_train`)
CREATE TYPE "SkTrainSeferDurum" AS ENUM ('ACIK', 'BITTI', 'IFLAS', 'VOID');
CREATE TYPE "SkTrainTurDurum" AS ENUM ('BEKLIYOR', 'ACIK', 'KAPANDI', 'KACIRILDI_GECERLI', 'KACIRILDI_HATA', 'VOID');
CREATE TYPE "SkTrainKapatan" AS ENUM ('OYUNCU', 'SUNUCU');
CREATE TABLE "SkTrainSefer" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "dersId" TEXT NOT NULL,
    "icerikSurumu" INTEGER NOT NULL,
    "durum" "SkTrainSeferDurum" NOT NULL DEFAULT 'ACIK',
    "baslangicP1x" BIGINT NOT NULL,
    "bakiyeP1x" BIGINT NOT NULL,
    "hedefTur" INTEGER,
    "bitenTur" INTEGER NOT NULL DEFAULT 0,
    "acildi" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "bitti" TIMESTAMP(3),
    "karneJson" JSONB,

    CONSTRAINT "SkTrainSefer_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "SkTrainTur" (
    "id" TEXT NOT NULL,
    "seferId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "sira" INTEGER NOT NULL,
    "kalip" TEXT NOT NULL,
    "durum" "SkTrainTurDurum" NOT NULL DEFAULT 'BEKLIYOR',
    "sembol" TEXT NOT NULL,
    "aralik" TEXT NOT NULL,
    "acilisMumMs" BIGINT,
    "kapanisMumMs" BIGINT,
    "kararJson" JSONB NOT NULL,
    "sonucJson" JSONB,
    "netP1x" BIGINT,
    "ucretP1x" BIGINT NOT NULL DEFAULT 0,
    "oyuncuKarari" BOOLEAN NOT NULL,
    "kararAni" TIMESTAMP(3),
    "kapatan" "SkTrainKapatan",
    "sinyalId" TEXT,
    "idemKey" TEXT NOT NULL,
    "olusturuldu" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "kapandi" TIMESTAMP(3),

    CONSTRAINT "SkTrainTur_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "SkTrainDolum" (
    "id" TEXT NOT NULL,
    "turId" TEXT NOT NULL,
    "zaman" TIMESTAMP(3) NOT NULL,
    "fiyat" DECIMAL(36,6) NOT NULL,
    "adet" DECIMAL(36,6) NOT NULL,
    "yon" TEXT NOT NULL,
    "ucretP1x" BIGINT NOT NULL DEFAULT 0,
    "kaynak" TEXT NOT NULL,

    CONSTRAINT "SkTrainDolum_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "SkTrainSinyal" (
    "id" TEXT NOT NULL,
    "dersId" TEXT NOT NULL,
    "sembol" TEXT NOT NULL,
    "aralik" TEXT NOT NULL,
    "mumMs" BIGINT NOT NULL,
    "yon" TEXT NOT NULL,
    "pencereBitis" TIMESTAMP(3) NOT NULL,
    "kuralJson" JSONB NOT NULL,
    "olusturuldu" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SkTrainSinyal_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "SkTrainIlerleme" (
    "userId" TEXT NOT NULL,
    "dersId" TEXT NOT NULL,
    "bitenSefer" INTEGER NOT NULL DEFAULT 0,
    "enIyiKarneJson" JSONB,
    "sonOynama" TIMESTAMP(3),

    CONSTRAINT "SkTrainIlerleme_pkey" PRIMARY KEY ("userId","dersId")
);
CREATE INDEX "SkTrainSefer_userId_dersId_idx" ON "SkTrainSefer"("userId", "dersId");
CREATE INDEX "SkTrainSefer_durum_idx" ON "SkTrainSefer"("durum");
CREATE UNIQUE INDEX "SkTrainTur_idemKey_key" ON "SkTrainTur"("idemKey");
CREATE INDEX "SkTrainTur_durum_idx" ON "SkTrainTur"("durum");
CREATE INDEX "SkTrainTur_userId_olusturuldu_idx" ON "SkTrainTur"("userId", "olusturuldu");
CREATE UNIQUE INDEX "SkTrainTur_seferId_sira_key" ON "SkTrainTur"("seferId", "sira");
CREATE INDEX "SkTrainDolum_turId_zaman_idx" ON "SkTrainDolum"("turId", "zaman");
CREATE INDEX "SkTrainSinyal_pencereBitis_idx" ON "SkTrainSinyal"("pencereBitis");
CREATE UNIQUE INDEX "SkTrainSinyal_dersId_sembol_mumMs_key" ON "SkTrainSinyal"("dersId", "sembol", "mumMs");
CREATE UNIQUE INDEX "SkTrainSefer_tek_acik" ON "SkTrainSefer"("userId", "dersId") WHERE "durum" = 'ACIK';

ALTER TABLE "SkTrainSefer" ADD CONSTRAINT "SkTrainSefer_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "SkTrainTur" ADD CONSTRAINT "SkTrainTur_seferId_fkey" FOREIGN KEY ("seferId") REFERENCES "SkTrainSefer"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "SkTrainTur" ADD CONSTRAINT "SkTrainTur_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "SkTrainTur" ADD CONSTRAINT "SkTrainTur_sinyalId_fkey" FOREIGN KEY ("sinyalId") REFERENCES "SkTrainSinyal"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "SkTrainDolum" ADD CONSTRAINT "SkTrainDolum_turId_fkey" FOREIGN KEY ("turId") REFERENCES "SkTrainTur"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "SkTrainIlerleme" ADD CONSTRAINT "SkTrainIlerleme_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- SK (2.0) · sk-streak-gunler (göç 20261011230000 aynası): Daily Streak gün defteri.
CREATE TABLE "UserStreakDay" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "day" INTEGER NOT NULL,
    "source" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "UserStreakDay_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "UserStreakDay_userId_day_key" ON "UserStreakDay"("userId", "day");
CREATE INDEX "UserStreakDay_day_idx" ON "UserStreakDay"("day");

ALTER TABLE "UserStreakDay" ADD CONSTRAINT "UserStreakDay_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- SEFER KALİBRASYONU (göç 20261023010000 aynası; KARAR 128 · Blok 421).
CREATE TABLE "SeferKalibrasyon" (
    "userId" TEXT NOT NULL,
    "basamak" INTEGER NOT NULL DEFAULT 0,
    "hedefBasamak" INTEGER,
    "taban" INTEGER,
    "yatirildiAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SeferKalibrasyon_pkey" PRIMARY KEY ("userId")
);

ALTER TABLE "SeferKalibrasyon" ADD CONSTRAINT "SeferKalibrasyon_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- S-P12-0 (20261106120000_sk_train_izleme aynası)
CREATE TYPE "SkTrainIzlemeDurum" AS ENUM ('IZLENIYOR', 'TP', 'SL', 'VOID');
CREATE TABLE "SkTrainIzleme" (
    "id" TEXT NOT NULL,
    "turId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "seferId" TEXT NOT NULL,
    "sembol" TEXT NOT NULL,
    "tp" DECIMAL(65,30) NOT NULL,
    "sl" DECIMAL(65,30) NOT NULL,
    "t1Ms" BIGINT NOT NULL,
    "sonIslenenMs" BIGINT NOT NULL,
    "sonra" TEXT,
    "sonraMs" BIGINT,
    "durum" "SkTrainIzlemeDurum" NOT NULL DEFAULT 'IZLENIYOR',
    "olusturuldu" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SkTrainIzleme_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "SkTrainIzleme_turId_key" ON "SkTrainIzleme"("turId");
CREATE INDEX "SkTrainIzleme_durum_idx" ON "SkTrainIzleme"("durum");
CREATE INDEX "SkTrainIzleme_seferId_idx" ON "SkTrainIzleme"("seferId");
ALTER TABLE "SkTrainIzleme" ADD CONSTRAINT "SkTrainIzleme_turId_fkey" FOREIGN KEY ("turId") REFERENCES "SkTrainTur"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "SkTrainIzleme" ADD CONSTRAINT "SkTrainIzleme_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- #204 (K07) · FK / sıralama indeksleri (20261120120000_k07_fk_indeksleri aynası)
CREATE INDEX "Friend_friendId_idx" ON "Friend"("friendId");
CREATE INDEX "MissionAsset_missionId_idx" ON "MissionAsset"("missionId");
CREATE INDEX "Prompt_userId_idx" ON "Prompt"("userId");
CREATE INDEX "Mission_createdAt_idx" ON "Mission"("createdAt");

-- #382 · KARAR 183 (20261127120000_subscription_archive aynası): silinen hesabın abonelik izi (kişisiz).
CREATE TABLE "SubscriptionArchive" (
    "id" TEXT NOT NULL,
    "originalTransactionId" TEXT NOT NULL,
    "latestTransactionId" TEXT,
    "platform" "PaymentProvider" NOT NULL,
    "subscriptionPlanId" TEXT,
    "tierLevel" INTEGER,
    "status" "SubscriptionStatus" NOT NULL,
    "startsAt" TIMESTAMP(3) NOT NULL,
    "expiresAt" TIMESTAMP(3),
    "cancelledAt" TIMESTAMP(3),
    "grantAnchorAt" TIMESTAMP(3),
    "isAutoRenewing" BOOLEAN NOT NULL,
    "isTest" BOOLEAN,
    "firstPurchaseGrantedAt" TIMESTAMP(3),
    "lastMonthlyIndex" INTEGER,
    "archivedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "reason" TEXT NOT NULL,
    "reboundAt" TIMESTAMP(3),

    CONSTRAINT "SubscriptionArchive_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "SubscriptionArchive_platform_originalTransactionId_idx" ON "SubscriptionArchive"("platform", "originalTransactionId");
CREATE INDEX "SubscriptionArchive_archivedAt_idx" ON "SubscriptionArchive"("archivedAt");

-- #533 (20261127130000_subscription_transaction_ledger aynası): abonelik işlem defteri — bir mağaza işlem kimliği en çok bir paket (kişisiz).
CREATE TABLE "SubscriptionTransactionLedger" (
    "id" TEXT NOT NULL,
    "platform" "PaymentProvider" NOT NULL,
    "transactionId" TEXT NOT NULL,
    "originalTransactionId" TEXT NOT NULL,
    "grantReason" "SubscriptionGrantReason",
    "grantMonthIndex" INTEGER,
    "grantTierLevel" INTEGER,
    "grantedAt" TIMESTAMP(3),
    "source" TEXT NOT NULL,
    "seenAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SubscriptionTransactionLedger_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "SubscriptionTransactionLedger_platform_transactionId_key" ON "SubscriptionTransactionLedger"("platform", "transactionId");
CREATE INDEX "SubscriptionTransactionLedger_platform_originalTransactionI_idx" ON "SubscriptionTransactionLedger"("platform", "originalTransactionId");
