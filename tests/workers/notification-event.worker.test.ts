const mockWorkerInstances: Array<{
  processor: (job: { id: string; data: unknown }) => Promise<void>;
  events: Record<string, (...args: unknown[]) => void>;
  close: jest.Mock<Promise<void>, []>;
}> = [];

jest.mock('bullmq', () => {
  class WorkerMock {
    processor: (job: { id: string; data: unknown }) => Promise<void>;
    events: Record<string, (...args: unknown[]) => void>;
    close: jest.Mock<Promise<void>, []>;

    constructor(
      _name: string,
      processor: (job: { id: string; data: unknown }) => Promise<void>,
      _options: unknown,
    ) {
      this.processor = processor;
      this.events = {};
      this.close = jest.fn(async () => undefined);
      mockWorkerInstances.push(this);
    }

    on(event: string, callback: (...args: unknown[]) => void) {
      this.events[event] = callback;
      return this;
    }
  }

  return {
    Worker: WorkerMock,
  };
});

jest.mock('../../src/features/notification/notification.service', () => ({
  sendNotification: jest.fn().mockResolvedValue(undefined),
}));

jest.mock('../../src/features/notification/notification.queue', () => ({
  NOTIFICATION_QUEUE_NAME: 'notification-event-queue',
}));

jest.mock('../../src/core/config/redis', () => ({
  publisher: {
    publish: jest.fn().mockResolvedValue(1),
  },
}));

import { NotificationTopic } from '@prisma/client';
import { NotificationEventWorker, NOTIFICATION_CHANNEL } from '../../src/workers/notification-event.worker';
import { sendNotification } from '../../src/features/notification/notification.service';
import { publisher } from '../../src/core/config/redis';

describe('NotificationEventWorker', () => {
  beforeEach(() => {
    mockWorkerInstances.length = 0;
    (sendNotification as unknown as jest.Mock).mockClear();
    (publisher.publish as unknown as jest.Mock).mockClear();
  });

  it('processes queued notification event and publishes websocket payload', async () => {
    const worker = new NotificationEventWorker();
    await worker.start();

    expect(mockWorkerInstances).toHaveLength(1);
    const bullWorker = mockWorkerInstances[0];

    const payload = {
      userId: 'test-user-id',
      topic: NotificationTopic.MARKETPLACE,
      templateKey: 'marketplace_order_created',
      data: {
        orderId: 'test-order-id',
      },
    };

    await bullWorker.processor({
      id: 'job-1',
      data: payload,
    });

    expect(sendNotification).toHaveBeenCalledWith(payload);
    expect(publisher.publish).toHaveBeenCalledWith(
      NOTIFICATION_CHANNEL,
      expect.stringContaining('"templateKey":"marketplace_order_created"'),
    );
    expect(publisher.publish).toHaveBeenCalledWith(
      NOTIFICATION_CHANNEL,
      expect.stringContaining('"type":"NEW_NOTIFICATION"'),
    );
  });

  it('does not create duplicate worker when start is called twice and supports stop', async () => {
    const worker = new NotificationEventWorker();
    await worker.start();
    await worker.start();

    expect(mockWorkerInstances).toHaveLength(1);

    const bullWorker = mockWorkerInstances[0];
    await worker.stop();

    expect(bullWorker.close).toHaveBeenCalledTimes(1);
  });
});
