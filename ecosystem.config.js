// ecosystem.config.js
//
// Plan §40 — Backend resilience hardening (2026-04-26).
//
// 26 Apr akşamı backend tamamen yarı-ölü oldu: SSH banner exchange bile
// timeout veriyordu. Tanı: Node.js heap 911 MB t3.micro/small RAM'inde
// şişti → swap'a indi → I/O bandwidth doydu → kernel donmuş gibi davrandı.
// Stop+Start ile recovery yaptık ama AYNI sorun trafikte tekrar yaşanır.
//
// Bu config 3 koruma ekler:
//   1. max_memory_restart  — process 350MB'ı geçince PM2 graceful reload
//                           (911 MB total: 2 proc × 350 = 700MB, 200MB OS).
//   2. max_restarts + min_uptime — crash loop'a 10 hızlı restart sonra dur.
//   3. NODE_OPTIONS heap   — V8 heap limit'i container limit'inden ÖNCE
//                           OOM tetikleyip PM2 daha temiz reload yapsın.
//
// Process spec'i sunucudaki canlı state'le aligned (`pm2 describe`
// çıktısı 26 Apr 23:50):
//   - name:  cryptohighway          | cryptohighway-worker
//   - cwd:   /home/ubuntu/CryptoHighwayServer
//   - script: dist/server.js        | dist/workers/run-worker.js
//   - exec_mode: fork
//
// Mevcut process'ler MANUAL `pm2 start node dist/server.js --name cryptohighway`
// ile spawn edilmiş, sonra `pm2 save` ile dump edilmiş. Bu config dosyası
// ile `pm2 reload ecosystem.config.js` çalıştırınca PM2 name match yapıp
// mevcut process'leri bu spec'le graceful update eder (zero-downtime'a yakın).
//
module.exports = {
  apps: [
    {
      // 1. API Sunucusu
      name: 'cryptohighway',
      cwd: '/home/ubuntu/CryptoHighwayServer',
      script: 'dist/server.js',
      watch: false,
      instances: 1,
      exec_mode: 'fork',

      // Resilience guards
      max_memory_restart: '350M', // heap 350MB → graceful reload
      min_uptime: '10s',          // 10s'den önce çöken = unstable
      max_restarts: 10,           // 10 ardışık fail → durur, infinite loop önle
      restart_delay: 5000,        // restart'lar arası 5sn
      kill_timeout: 5000,         // SIGTERM → SIGKILL arası 5sn graceful shutdown

      env: {
        NODE_ENV: 'production',
        SK_SUREC: 'api', // #201: db havuzu süreç başına (`src/core/config/db-havuz.ts`)
        // V8 heap limit'i container limit'inin altında — Node OOM crash'i
        // PM2 OOM kill'inden ÖNCE tetiklensin (PM2 daha temiz toplar).
        NODE_OPTIONS: '--max-old-space-size=320',
      },
    },
    {
      // 2. Worker
      name: 'cryptohighway-worker',
      cwd: '/home/ubuntu/CryptoHighwayServer',
      script: 'dist/workers/run-worker.js',
      watch: false,

      // *** ÇOK ÖNEMLİ ***
      // Bu worker, hafızada 'openPositions' Map'ini tuttuğu için
      // ASLA 1'den fazla 'instance' olmamalı.
      instances: 1,
      exec_mode: 'fork',

      // Resilience guards (worker daha az aggressive memory limit, çünkü
      // openPositions Map runtime'da büyür; 250MB makul tavan)
      max_memory_restart: '250M',
      min_uptime: '15s',
      max_restarts: 10,
      restart_delay: 5000,
      kill_timeout: 8000,         // worker shutdown'da BullMQ job temizliği için daha uzun

      env: {
        NODE_ENV: 'production',
        SK_SUREC: 'worker', // #201: db havuzu süreç başına
        NODE_OPTIONS: '--max-old-space-size=220',
      },
    },
  ],
};
