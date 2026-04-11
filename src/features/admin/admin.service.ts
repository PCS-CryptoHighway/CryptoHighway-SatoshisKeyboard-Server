import prisma from '../../core/config/db';

export const getDashboardStats = async () => {
  try {
    const totalUsers = await prisma.user.count();
    
    // Safely assume memoryCore exists to give a general count
    const totalMemoryCores = await prisma.memoryCore.count();

    return {
      totalUsers,
      totalMemoryCores,
      status: 'ONLINE',
      systemHealth: 'OK'
    };
  } catch (error) {
    // If exact models fail during migration, return safe numbers
    return {
      error: 'Failed to fetch some metrics',
      status: 'DEGRADED',
    };
  }
};
