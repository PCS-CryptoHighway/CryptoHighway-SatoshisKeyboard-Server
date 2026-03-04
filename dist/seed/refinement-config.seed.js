"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const client_1 = require("@prisma/client");
const prisma = new client_1.PrismaClient();
async function main() {
    console.log('🌱 Seeding NEW Refinement Configuration (100% Success & Dual Currency)...');
    // Önce eski aktif configleri pasife çekelim
    await prisma.refinementConfig.updateMany({
        where: { isActive: true },
        data: { isActive: false },
    });
    const config = await prisma.refinementConfig.create({
        data: {
            isActive: true,
            maxStandardLevel: 10,
            copyItemMaxLevelUsage: 9,
            paragonBaseChance: 25.0, // Fixed 25% for Paragon
            paragonUsdAmount: 10000, // Fixed 10k USD for Paragon
            paragonGoldAmount: 1, // Fixed 1 Gold for Paragon
            paragonCanDrop: true, // Fails can drop level
            paragonMinLevel: 10, // Cannot drop below +10
            boostItemCode: 'REFINEMENT_BOOST_SCROLL',
            boostMaxPerAttempt: 5,
            copyScrollItemCode: 'REFINEMENT_COPY_SCROLL',
            levels: {
                create: Array.from({ length: 10 }).map((_, i) => {
                    const level = i + 1;
                    return {
                        targetLevel: level,
                        chance: 100.0, // 100% Success up to +10
                        usdAmount: 10000 * Math.pow(2, i), // 10k, 20k, 40k...
                        goldAmount: Math.pow(2, i), // 1, 2, 4, 8...
                    };
                }),
            },
        },
    });
    console.log(`✅ NEW Refinement Config created with ID: ${config.id}`);
}
main()
    .catch((e) => {
    console.error(e);
    process.exit(1);
})
    .finally(async () => {
    await prisma.$disconnect();
});
//# sourceMappingURL=refinement-config.seed.js.map