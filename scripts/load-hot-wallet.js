// const fs = require('fs');
// const { Keypair } = require('@solana/web3.js');

// function loadHotWallet(path) {
//   const p = path || process.env.HOT_WALLET_KEYPAIR_PATH || './secrets/hot-wallet.json';
//   const raw = fs.readFileSync(p, 'utf8');
//   const secret = Uint8Array.from(JSON.parse(raw));
//   return Keypair.fromSecretKey(secret);
// }

// module.exports = { loadHotWallet };
