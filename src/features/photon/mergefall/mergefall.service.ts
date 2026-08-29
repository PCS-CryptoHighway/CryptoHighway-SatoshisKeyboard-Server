import prisma from '../../../core/config/db';
import {
  createMergefallCommandSchema,
  CreateMergefallCommand,
  submitMergefallScoreCommandSchema,
  SubmitMergefallScoreCommand,
  finishMergefallCommandSchema,
  FinishMergefallCommand,
} from './mergefall.schema';
import { validate } from '../../../utils/validate';
import { prismaProblems } from '../../../utils/problems';
import { HttpError } from '../../../core/types/error';
import { MergefallStatus, MemoryCoreTransactionType } from '@prisma/client';
import { MERGEFALL_TIER_SCORES } from './mergefall.config';
import { getGameBySlug } from '../../game/game.service';
import { applyMutationTx } from '../../memoryCore/economy.service';
import { leaderboardQueue } from '../../leaderboard/leaderboard.queue';
export const createMergefall = async (cmd: CreateMergefallCommand) => {
  try {
    const { userId } = validate(createMergefallCommandSchema, cmd);
    const game = await getGameBySlug('mergefall');
    const result = await prisma.$transaction(async tx => {
      const existingMergefall = await tx.mergefall.findFirst({
        where: {
          userId: userId,
          status: MergefallStatus.ACTIVE,
        },
      });
      if (existingMergefall) {
        return existingMergefall;
      }
      const mergefall = await tx.mergefall.create({
        data: {
          gameId: game.id,
          userId: userId,
        },
      });
      return mergefall;
    });
    return result;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Mergefall');
  }
};

export const submitMergefallScore = async (cmd: SubmitMergefallScoreCommand) => {
  try {
    const { mergefallId, userId, tier } = validate(submitMergefallScoreCommandSchema, cmd);
    const result = await prisma.$transaction(async tx => {
      const mergefall = await tx.mergefall.findUnique({
        where: {
          id: mergefallId,
          status: MergefallStatus.ACTIVE,
        },
      });
      if (!mergefall) throw new HttpError(404, 'Mergefall not found');
      if (mergefall.userId !== userId)
        throw new HttpError(403, 'Forbidden: You are not the owner of this mergefall');
      const updated = await tx.mergefall.update({
        where: {
          id: mergefall.id,
        },
        data: {
          scoreSnapshot: {
            increment: MERGEFALL_TIER_SCORES[tier],
          },
        },
      });
      return updated;
    });

    return result;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Mergefall');
  }
};

export const finishMergefall = async (cmd: FinishMergefallCommand) => {
  try {
    const { mergefallId, userId } = validate(finishMergefallCommandSchema, cmd);
    const result = await prisma.$transaction(async tx => {
      /**
       * 🔴 K-15(a,b) · SAHİPLENME İLK YAZI + ÖDÜL EKONOMİ FASADINDAN
       * (2026-08-29).
       *
       * ESKİ HÂL: durum `findUnique` ile OKUNUYOR, `update` ise **koşulsuz**
       * yazılıyordu. READ COMMITTED'da iki eşzamanlı `POST …/finish` **ikisi
       * de** satırı `ACTIVE` görür, ikisi de yazımı geçer, ikisi de
       * `depositFunds` çağırır ⇒ **aynı koşu için P1X İKİ KEZ BASILIR.**
       * İstemcinin tek yapması gereken isteği paralel iki kez atmaktı.
       *
       * ⚠ Ve ödül `depositFunds`a DOĞRUDAN gidiyordu: `applyMutation` yok,
       * `idempotencyKey` yok, `EconomyMutation` audit satırı yok ⇒ çift mint
       * gerçekleşse **defterde izi bile kalmazdı**.
       *
       * ⇒ İki kapı birden: ① durum geçişi koşullu ve transaction'ın İLK
       *   yazısı (`updateMany` + `status: ACTIVE`, `count === 0 ⇒ 409`);
       *   ② ödeme fasaddan, **belirlenimli anahtarla** (`mergefall:<runId>`)
       *   — yani süreçler arası tekrar da DB seviyesinde kesilir.
       *
       * 🔴 KALAN AÇIK — BU KALEM ONU ÇÖZMÜYOR VE ÖYLE YAZILIYOR: skor hâlâ
       * İSTEMCİDEN geliyor (`submitMergefallScore` `tier` alıyor). Çift mint
       * kapandı ama **tek çağrıyla keyfi skor** yolu açık; kapanması
       * sunucu-otoriter skorlama ister ve bu bir yeniden tasarımdır
       * (deponun kendi kaydı: `app.ts` — *"re-enable için sunucu-otoriter
       * skorlama ÖN KOŞULDUR"*). Ölçüldü: prod'da mergefall koşusu **0**,
       * yani delik ulaşılabilir ama henüz kullanılmamış.
       */
      const sahiplenme = await tx.mergefall.updateMany({
        where: { id: mergefallId, userId, status: MergefallStatus.ACTIVE },
        data: { status: MergefallStatus.FINISHED, finishedAt: new Date() },
      });

      if (sahiplenme.count === 0) {
        // Ayrım yalnız kaybedende yapılır — mutlu yolda fazladan sorgu yok.
        const mevcut = await tx.mergefall.findUnique({ where: { id: mergefallId } });
        if (!mevcut) throw new HttpError(404, 'Mergefall not found');
        if (mevcut.userId !== userId)
          throw new HttpError(403, 'Forbidden: You are not the owner of this mergefall');
        throw new HttpError(409, 'Mergefall already finished', undefined, 'MERGEFALL_RACE');
      }

      // Sahiplenme kazanıldı: bu koşuyu artık kimse bitiremez.
      const mergefall = await tx.mergefall.findUniqueOrThrow({ where: { id: mergefallId } });
      const updated = await tx.mergefall.update({
        where: { id: mergefall.id },
        data: { score: mergefall.scoreSnapshot },
      });

      await applyMutationTx(tx, {
        userId,
        kind: 'MINIGAME_REWARD',
        source: 'GAMEPLAY',
        deltaP1x: updated.score,
        // ⚠ `MAIN` — davranış BİREBİR korunur: eski `depositFunds` çağrısı
        // havuz vermiyordu ve şema varsayılanı `MAIN`. Fasada geçerken havuzu
        // `ACTIVITY`ye kaydırmak, düzeltmenin İÇİNE gizlenmiş sessiz bir
        // ekonomi değişikliği olurdu.
        pool: 'MAIN',
        idempotencyKey: `mergefall:${updated.id}`,
        refId: updated.id,
        description: 'Mergefall run finished — score paid out',
        txMeta: {
          type: MemoryCoreTransactionType.REWARD,
          referenceType: 'MERGEFALL_FINISH',
          referenceId: updated.id,
          description: 'Mergefall run finished — score paid out',
        },
      });
      return updated;
    });
    await leaderboardQueue.add('entry', {
      kind: 'MERGEFALL',
      userId: result.userId,
      runId: result.id,
      finishedAt: result.finishedAt!.toISOString(),
      score: result.score,
    });
    return result;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Mergefall');
  }
};
