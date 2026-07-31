#!/bin/bash
# SIM-DOĞRULAMA TOKEN'I (2026-07-31)
# Sim'lerin Firebase oturumu düştü (SessionManager reload-network signOut
# bug'ı — fix iOS'ta landed). Bu script SSH ile server'da, backend'in kendi
# firebase-admin kimliğiyle (secrets/firebase-admin-key.json) hesabına
# 1 saatlik Firebase custom token basar; Claude bunu YALNIZ Debug build'in
# '-fbCustomToken' launch-arg'ına verir (Release/cihaz davranışına etkisiz).
# Çıktı: ~/Documents/CryptoHighwayIOS/.sim-token (git-dışı, .gitignore'da).
set -e
ssh -i ~/Downloads/cryptohighway-server.pem -o ConnectTimeout=10 ubuntu@api.cryptohighway.app "cd /home/ubuntu/CryptoHighwayServer && node -e \"
const admin=require('firebase-admin');
const sa=require('./secrets/firebase-admin-key.json');
admin.initializeApp({credential:admin.credential.cert(sa)});
const{PrismaClient}=require('@prisma/client');const p=new PrismaClient();
(async()=>{
  const u=await p.user.findFirst({where:{email:'uzayzihin@gmail.com'},select:{id:true,username:true}});
  if(!u){console.error('USER NOT FOUND');process.exit(1);}
  const tok=await admin.auth().createCustomToken(u.id);
  console.log(tok);
  await p.\\\$disconnect();
})()\" > ~/Documents/CryptoHighwayIOS/.sim-token
echo "TOKEN OK ($(wc -c < ~/Documents/CryptoHighwayIOS/.sim-token) bytes) -> .sim-token"
