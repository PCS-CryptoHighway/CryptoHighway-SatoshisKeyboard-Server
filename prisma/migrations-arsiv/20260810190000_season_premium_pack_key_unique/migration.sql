-- Grant köprüsü premiumPackKey ile sezon arıyor; iki sezon aynı anahtarı
-- taşırsa premium şerit yanlış sezona yazılabilir. Benzersizlik zorunlu.
CREATE UNIQUE INDEX "SeasonDefinition_premiumPackKey_key" ON "SeasonDefinition"("premiumPackKey");
