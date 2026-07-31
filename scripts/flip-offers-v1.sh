#!/bin/bash
# OFFERS v1 FLIP — dürüst alt-küme (2026-07-30 hazırlandı)
# Açar: gold_best_rate (anchor'sız) + starter_099 (anchor iddiaları KALDIRILARAK —
#       à-la-carte değeri doğrulanamadı, Omnibus riski sıfırlanır) + PackDefinition
#       starter_099 + OFFERS_ENABLED %100 (launch öncesi tek test kullanıcısı;
#       hash-canary %10 test cihazını dışarıda bırakabilirdi).
# AÇMAZ: starter_pack (PackDefinition YOK — kırık hedef), gold_loyalty (anchor
#       "Best rate·8000" doğrulanamadı).
# Geri alma: OFFERS_ENABLED enabled=false + redis-cli del feature-flags:all
set -e
ssh -i ~/Downloads/cryptohighway-server.pem -o ConnectTimeout=10 ubuntu@api.cryptohighway.app "cd /home/ubuntu/CryptoHighwayServer && node -e \"
const{PrismaClient}=require('@prisma/client');const p=new PrismaClient();
(async()=>{
  const s=await p.offerTemplate.update({where:{code:'starter_099'},
    data:{active:true, payloadJson:{packKey:'starter_099', purchaseTab:'packs', appleProductId:'com.cryptohighway.pack.starter099'}}});
  console.log('OFFER starter_099 active:',s.active);
  const g=await p.offerTemplate.update({where:{code:'gold_best_rate'},data:{active:true}});
  console.log('OFFER gold_best_rate active:',g.active);
  const pk=await p.packDefinition.update({where:{key:'starter_099'},data:{active:true}});
  console.log('PACK starter_099 active:',pk.active);
  const f=await p.featureFlag.update({where:{key:'OFFERS_ENABLED'},data:{enabled:true,rolloutPercent:100}});
  console.log('FLAG OFFERS_ENABLED:',f.enabled,f.rolloutPercent);
  await p.\\\$disconnect();
})()\" && redis-cli del feature-flags:all && curl -s -o /dev/null -w 'HEALTH:%{http_code}\n' http://localhost:3000/health"
