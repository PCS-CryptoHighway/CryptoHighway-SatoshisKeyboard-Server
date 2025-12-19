"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const db_1 = __importDefault(require("../core/config/db"));
async function migrateGoldByCode() {
    try {
        const goldItem = await db_1.default.item.findUnique({
            where: { itemCode: 'GOLD' },
        });
        if (!goldItem) {
            console.error("HATA: 'GOLD' koduna sahip item veritabanında bulunamadı.");
            return;
        }
        const wallets = await db_1.default.wallet.findMany({
            where: {
                OR: [{ goldBalance: { gt: 0 } }, { goldReserved: { gt: 0 } }],
            },
        });
        console.log(`${wallets.length} cüzdan için taşıma başlıyor...`);
        for (const wallet of wallets) {
            const totalQuantity = Number(wallet.goldBalance) + Number(wallet.goldReserved);
            if (totalQuantity > 0) {
                await db_1.default.$transaction([
                    db_1.default.userItem.upsert({
                        where: {
                            user_item_unique_user_item: {
                                userId: wallet.userId,
                                itemId: goldItem.id,
                            },
                        },
                        update: {
                            quantity: {
                                increment: totalQuantity,
                            },
                        },
                        create: {
                            userId: wallet.userId,
                            itemId: goldItem.id,
                            quantity: totalQuantity,
                        },
                    }),
                    db_1.default.wallet.update({
                        where: { id: wallet.id },
                        data: {
                            goldBalance: 0,
                            goldReserved: 0,
                        },
                    }),
                ]);
            }
        }
        console.log('İşlem başarıyla tamamlandı.');
    }
    catch (error) {
        console.error('Migration hatası:', error);
    }
    finally {
        await db_1.default.$disconnect();
    }
}
migrateGoldByCode();
//# sourceMappingURL=migrate-gold-script.js.map