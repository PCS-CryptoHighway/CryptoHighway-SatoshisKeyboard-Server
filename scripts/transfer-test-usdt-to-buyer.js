// require('dotenv').config();
// const {
//   Connection,
//   PublicKey,
//   Transaction,
//   sendAndConfirmTransaction,
// } = require('@solana/web3.js');
// const {
//   getAssociatedTokenAddress,
//   getOrCreateAssociatedTokenAccount,
//   createTransferInstruction,
// } = require('@solana/spl-token');
// const { loadHotWallet } = require('./load-hot-wallet.js');

// // 💡 Test amaçlı alıcı adresini buraya yaz
// const BUYER_PUBLIC_KEY = '7DHxTiMQRaf36nuWFecJGV5GgyX8SPW7wGoYfvfmhAFV'; // 👈 test adresi
// const AMOUNT_USDT = 100; // 100 USDT gönder
// const DECIMALS = Number(process.env.USDT_DECIMALS || 6);

// (async () => {
//   try {
//     const RPC = process.env.RPC_HTTP_URL || 'https://api.devnet.solana.com';
//     const connection = new Connection(RPC, 'confirmed');
//     const hot = loadHotWallet();
//     const MINT = new PublicKey(process.env.USDT_MINT);

//     const buyerPubkey = new PublicKey(BUYER_PUBLIC_KEY);
//     const fromAta = await getAssociatedTokenAddress(MINT, hot.publicKey);
//     const buyerAtaInfo = await getOrCreateAssociatedTokenAccount(
//       connection,
//       hot,
//       MINT,
//       buyerPubkey,
//     );

//     const rawAmount = Math.round(AMOUNT_USDT * 10 ** DECIMALS);

//     const tx = new Transaction().add(
//       createTransferInstruction(fromAta, buyerAtaInfo.address, hot.publicKey, rawAmount),
//     );

//     const sig = await sendAndConfirmTransaction(connection, tx, [hot]);
//     console.log('✅ Transfer successful');
//     console.log('Signature:', sig);
//     console.log(`Sent ${AMOUNT_USDT} TEST-USDT to ${BUYER_PUBLIC_KEY}`);
//   } catch (err) {
//     console.error('❌ Transfer failed:', err);
//   }
// })();
