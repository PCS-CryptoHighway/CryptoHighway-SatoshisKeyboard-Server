// ecosystem.config.js
module.exports = {
  apps: [
    {
      // 1. API Sunucusu
      name: 'api',
      cwd: '/home/ubuntu/crypto-highway',
      script: 'npm', // PM2'ye 'npm' komutunu çalıştırmasını söylüyoruz
      args: 'run start:api', // 'npm' komutuna 'run start:api' argümanını veriyoruz
      watch: false, // Prod'da dosya izlemeyi kapatıyoruz, build sonrası reload yapacağız
      instances: 1, // API'n cluster modunu destekliyorsa bunu 'max' yapabilirsin
      exec_mode: 'fork',
      env: {
        NODE_ENV: 'production',
      },
    },
    {
      // 2. Worker
      name: 'worker',
      cwd: '/home/ubuntu/crypto-highway',
      script: 'npm', // Bu da 'npm' komutunu çalıştıracak
      args: 'run start:worker', // 'npm run start:worker' script'ini tetikleyecek
      watch: false,

      // *** ÇOK ÖNEMLİ ***
      // Bu worker, hafızada 'openPositions' Map'ini tuttuğu için
      // ASLA 1'den fazla 'instance' olmamalı.
      instances: 1,
      exec_mode: 'fork',

      restart_delay: 5000, // Worker herhangi bir nedenle çökerse, 5sn sonra yeniden başlatsın
      env: {
        NODE_ENV: 'production',
      },
    },
  ],
};
