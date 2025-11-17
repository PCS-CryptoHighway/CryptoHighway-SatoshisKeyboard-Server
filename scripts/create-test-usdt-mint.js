// require('dotenv').config();
// const { Connection } = require('@solana/web3.js');
// const { createMint, getOrCreateAssociatedTokenAccount, mintTo } = require('@solana/spl-token');
// const { loadHotWallet } = require('./load-hot-wallet.js');

// (async () => {
//   const RPC = process.env.RPC_HTTP_URL || 'https://api.devnet.solana.com';
//   const DECIMALS = Number(process.env.USDT_DECIMALS || 6);

//   const connection = new Connection(RPC, 'confirmed');
//   const hot = loadHotWallet();

//   console.log('Hot wallet:', hot.publicKey.toBase58());

//   // 1) Mint oluştur (mintAuthority=hot, freezeAuthority=hot)
//   const mintPubkey = await createMint(
//     connection,
//     hot, // payer (fee)
//     hot.publicKey, // mintAuthority
//     hot.publicKey, // freezeAuthority (istersen null da verebilirsin)
//     DECIMALS,
//   );
//   console.log('TEST_USDT_MINT:', mintPubkey.toBase58());

//   // 2) Hot wallet için ATA
//   const hotAta = await getOrCreateAssociatedTokenAccount(
//     connection,
//     hot,
//     mintPubkey,
//     hot.publicKey,
//   );
//   console.log('Hot USDT ATA:', hotAta.address.toBase58());

//   // 3) Bir miktar test USDT bas (ör: 500 USDT)
//   const amount = BigInt(500) * BigInt(10 ** DECIMALS);
//   await mintTo(connection, hot, mintPubkey, hotAta.address, hot.publicKey, Number(amount));
//   console.log('Minted 500 TEST-USDT to hot wallet ATA.');

//   console.log('\nENV için kaydet →');
//   console.log(`USDT_MINT=${mintPubkey.toBase58()}`);
// })().catch(e => {
//   console.error(e);
//   process.exit(1);
// });
