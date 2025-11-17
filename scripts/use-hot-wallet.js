// const { Keypair, Connection, clusterApiUrl, LAMPORTS_PER_SOL } = require('@solana/web3.js');
// const fs = require('fs');

// function loadKeypair(path = './secrets/hot-wallet.json') {
//   const raw = fs.readFileSync(path, 'utf8');
//   const arr = JSON.parse(raw); // -> [12,34,...]
//   const secret = Uint8Array.from(arr);
//   return Keypair.fromSecretKey(secret);
// }

// async function main() {
//   const kp = loadKeypair();
//   console.log('Hot wallet pubkey:', kp.publicKey.toBase58());

//   const conn = new Connection(clusterApiUrl('devnet'), 'confirmed');
//   const balance = await conn.getBalance(kp.publicKey, 'confirmed');
//   console.log('Balance:', balance / LAMPORTS_PER_SOL, 'SOL');
// }

// main().catch(console.error);
