// const { Keypair, Connection, clusterApiUrl, LAMPORTS_PER_SOL } = require('@solana/web3.js');
// const fs = require('fs');

// const SECRET_PATH = './secrets/hot-wallet.json';
// const RPC = clusterApiUrl('devnet');
// function saveKeypair(keypair) {
//   fs.mkdirSync('./secrets', { recursive: true });
//   fs.writeFileSync(SECRET_PATH, JSON.stringify(Array.from(keypair.secretKey)));
//   console.log(`Hot wallet saved to ${SECRET_PATH}`);
// }

// async function requestAirdropWithRetry(connection, pubkey, solAmount = 1, maxRetries = 5) {
//   const lamports = Math.floor(solAmount * LAMPORTS_PER_SOL);
//   let attempt = 0;
//   while (true) {
//     try {
//       const { blockhash, lastValidBlockHeight } = await connection.getLatestBlockhash('confirmed');
//       const sig = await connection.requestAirdrop(pubkey, lamports);
//       await connection.confirmTransaction(
//         { signature: sig, blockhash, lastValidBlockHeight },
//         'confirmed',
//       );
//       return sig;
//     } catch (e) {
//       attempt++;
//       if (attempt > maxRetries) throw e;
//       const waitMs = 500 * 2 ** (attempt - 1); // 0.5s, 1s, 2s, 4s, 8s...
//       console.warn(
//         `Airdrop failed (attempt ${attempt}/${maxRetries}). Retrying in ${waitMs}ms…`,
//         e?.message || e,
//       );
//       await new Promise(r => setTimeout(r, waitMs));
//     }
//   }
// }

// async function main() {
//   const keypair = Keypair.generate();
//   console.log('Public Key:', keypair.publicKey.toBase58());
//   console.log('Secret Key (Uint8Array):', Array.from(keypair.secretKey));
//   saveKeypair(keypair);

//   const connection = new Connection(RPC, 'confirmed');

//   // Önce düşük miktar dene (0.5 SOL). Gerekirse arttırırsın.
//   console.log('Requesting airdrop of 0.5 SOL...');
//   await requestAirdropWithRetry(connection, keypair.publicKey, 0.5, 6);

//   const balance = await connection.getBalance(keypair.publicKey, 'confirmed');
//   console.log('Balance:', balance / LAMPORTS_PER_SOL, 'SOL');
// }

// main().catch(err => {
//   console.error('Create hot wallet failed:', err);
//   process.exit(1);
// });
