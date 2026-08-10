#!/bin/bash
# SEASON 1 PREMIUM PASS bağlama (2026-07-31)
# ASC SKU: com.cryptohighway.pack.hpremium.s1
#
# ⚠️ ID DEĞİŞTİ (2026-08-10): eski `com.cryptohighway.pack.season1_premium_pass`
# ASC'de YANLIŞ TİPLE (Consumable) yaratıldı; taslak silindi ama Apple bir Product
# ID'yi ASLA geri vermez. Bu script eski ID'yi yazıyordu — koşturulsaydı canlı
# PackDefinition'ı ölü bir SKU'ya bağlayacak ve StoreKit satarken backend
# eşleştiremeyip "Pack not found" verecekti (para alındı, ürün yok).
# Kanonik ID artık hpremium.s1; eski ID hiçbir yerde KULLANILMAZ.
# Yapar: PackDefinition upsert (erişim ürünü — gold 0, item yok; grant
#        grantSeasonPremiumByPackKey köprüsüyle premium şeridi açar)
#        + SeasonDefinition.premiumPackKey set → iOS Free-first kalkar,
#        Highway Pass'te premium şerit satın alınabilir olur.
# Geri alma: premiumPackKey=null + PackDefinition active=false.
set -e
ssh -i ~/.ssh/cryptohighway-server.pem -o ConnectTimeout=10 ubuntu@api.cryptohighway.app "cd /home/ubuntu/CryptoHighwayServer && node -e \"
const{PrismaClient}=require('@prisma/client');const p=new PrismaClient();
(async()=>{
  const pk=await p.packDefinition.upsert({
    where:{key:'season_launch_1__premium_pass'},
    update:{active:true, appleProductId:'com.cryptohighway.pack.hpremium.s1'},
    create:{
      key:'season_launch_1__premium_pass',
      appleProductId:'com.cryptohighway.pack.hpremium.s1',
      googleProductId:'hpremium_s1_android_placeholder',
      name:'Highway Pass — Premium (Season 1)',
      description:'Unlocks the premium reward track for Season 1',
      gold:0, itemsJson:[], priceUsd:4.99, active:true
    }});
  console.log('PACK:',pk.key,'active:',pk.active,'sku:',pk.appleProductId);
  const s=await p.seasonDefinition.update({
    where:{code:'season_launch_1'},
    data:{premiumPackKey:'season_launch_1__premium_pass'}});
  console.log('SEASON:',s.code,'premiumPackKey:',s.premiumPackKey,'active:',s.active);
  await p.\\\$disconnect();
})()\" && curl -s -o /dev/null -w 'HEALTH:%{http_code}\n' http://localhost:3000/health"
