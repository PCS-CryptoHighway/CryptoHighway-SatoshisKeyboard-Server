"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
exports.startSeed = startSeed;
const client_1 = require("@prisma/client");
const fs = __importStar(require("fs"));
const path = __importStar(require("path"));
const notification_template_seed_1 = require("./notification-template.seed");
const prisma = new client_1.PrismaClient();
async function startSeed() {
    const categories = JSON.parse(fs.readFileSync(path.resolve(__dirname, 'category.seed.json'), 'utf-8'));
    const games = JSON.parse(fs.readFileSync(path.resolve(__dirname, 'game.seed.json'), 'utf-8'));
    const items = JSON.parse(fs.readFileSync(path.resolve(__dirname, 'item.seed.json'), 'utf-8'));
    const roles = JSON.parse(fs.readFileSync(path.resolve(__dirname, 'role.seed.json'), 'utf-8'));
    const permissions = JSON.parse(fs.readFileSync(path.resolve(__dirname, 'permission.seed.json'), 'utf-8'));
    const rolePermissions = JSON.parse(fs.readFileSync(path.resolve(__dirname, 'rolepermission.seed.json'), 'utf-8'));
    const users = JSON.parse(fs.readFileSync(path.resolve(__dirname, 'user.seed.json'), 'utf-8'));
    const userRoles = JSON.parse(fs.readFileSync(path.resolve(__dirname, 'userrole.seed.json'), 'utf-8'));
    const userItems = JSON.parse(fs.readFileSync(path.resolve(__dirname, 'useritem.seed.json'), 'utf-8'));
    const storeItems = JSON.parse(fs.readFileSync(path.resolve(__dirname, 'storeitem.seed.json'), 'utf-8'));
    const userItemReservations = JSON.parse(fs.readFileSync(path.resolve(__dirname, 'user-item-reservation.seed.json'), 'utf-8'));
    const storeProducts = JSON.parse(fs.readFileSync(path.resolve(__dirname, 'storeproduct.seed.json'), 'utf-8'));
    const topups = JSON.parse(fs.readFileSync(path.resolve(__dirname, 'topup.seed.json'), 'utf-8'));
    const wallets = JSON.parse(fs.readFileSync(path.resolve(__dirname, 'wallet.seed.json'), 'utf-8'));
    for (const game of games) {
        await prisma.game.upsert({
            where: { id: game.id },
            update: {},
            create: {
                ...game,
            },
        });
    }
    for (const category of categories) {
        await prisma.category.upsert({
            where: { id: category.id },
            update: {},
            create: { ...category },
        });
    }
    for (const item of items) {
        await prisma.item.upsert({
            where: { id: item.id },
            update: {},
            create: {
                ...item,
            },
        });
    }
    for (const role of roles) {
        await prisma.role.upsert({
            where: { id: role.id },
            update: {},
            create: {
                ...role,
            },
        });
    }
    for (const permission of permissions) {
        await prisma.permission.upsert({
            where: { id: permission.id },
            update: {},
            create: {
                ...permission,
            },
        });
    }
    for (const rp of rolePermissions) {
        await prisma.rolePermission.upsert({
            where: {
                roleId_permissionId: {
                    roleId: rp.roleId,
                    permissionId: rp.permissionId,
                },
            },
            update: {},
            create: {
                roleId: rp.roleId,
                permissionId: rp.permissionId,
            },
        });
    }
    for (const user of users) {
        await prisma.user.upsert({
            where: { id: user.id },
            update: {},
            create: {
                ...user,
            },
        });
    }
    for (const ur of userRoles) {
        await prisma.userRole.upsert({
            where: {
                userId_roleId: {
                    userId: ur.userId,
                    roleId: ur.roleId,
                },
            },
            update: {},
            create: {
                userId: ur.userId,
                roleId: ur.roleId,
            },
        });
    }
    for (const userItem of userItems) {
        await prisma.userItem.upsert({
            where: { id: userItem.id },
            update: {},
            create: {
                ...userItem,
            },
        });
    }
    for (const storeItem of storeItems) {
        await prisma.storeItem.upsert({
            where: { id: storeItem.id },
            update: {},
            create: { ...storeItem },
        });
    }
    for (const userItemReservation of userItemReservations) {
        await prisma.userItemReservation.upsert({
            where: { id: userItemReservation.id },
            update: {},
            create: { ...userItemReservation },
        });
    }
    for (const storeProduct of storeProducts) {
        await prisma.storeProduct.upsert({
            where: { id: storeProduct.id },
            update: {},
            create: { ...storeProduct },
        });
    }
    for (const topup of topups) {
        await prisma.topUp.upsert({
            where: { id: topup.id },
            update: {},
            create: { ...topup },
        });
    }
    for (const wallet of wallets) {
        await prisma.wallet.upsert({
            where: { id: wallet.id },
            update: {},
            create: { ...wallet },
        });
    }
    await (0, notification_template_seed_1.seedMarketplaceNotificationTemplates)(prisma);
}
async function main() {
    await startSeed();
}
main()
    .catch(e => {
    console.error('❌ Seed işlemi sırasında bir hata oluştu:', e);
    process.exit(1);
})
    .finally(async () => {
    await prisma.$disconnect();
});
//# sourceMappingURL=start.js.map