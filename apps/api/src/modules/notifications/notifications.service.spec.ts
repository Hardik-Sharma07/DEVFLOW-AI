import { Test } from '@nestjs/testing';
import { NotificationType } from '@prisma/client';
import { NotificationsService } from './notifications.service';
import { PrismaService } from '../../prisma/prisma.service';
import { RealtimeGateway } from '../realtime/realtime.gateway';

describe('NotificationsService', () => {
  let service: NotificationsService;

  const prisma = {
    notification: {
      create: jest.fn(),
      count: jest.fn(),
      updateMany: jest.fn(),
    },
  };
  const realtime = { emitToUser: jest.fn() };

  beforeEach(async () => {
    jest.clearAllMocks();
    const moduleRef = await Test.createTestingModule({
      providers: [
        NotificationsService,
        { provide: PrismaService, useValue: prisma },
        { provide: RealtimeGateway, useValue: realtime },
      ],
    }).compile();
    service = moduleRef.get(NotificationsService);
  });

  it('persists and pushes a notification to the recipient in realtime', async () => {
    const created = { id: 'n1', title: 'Assigned' };
    prisma.notification.create.mockResolvedValue(created);

    await service.notify({
      userId: 'u2',
      actorId: 'u1',
      type: NotificationType.TASK_ASSIGNED,
      title: 'Assigned',
    });

    expect(prisma.notification.create).toHaveBeenCalledTimes(1);
    expect(realtime.emitToUser).toHaveBeenCalledWith('u2', 'notification:new', created);
  });

  it('never notifies users about their own actions', async () => {
    await service.notify({
      userId: 'u1',
      actorId: 'u1',
      type: NotificationType.COMMENT_ADDED,
      title: 'Self comment',
    });
    expect(prisma.notification.create).not.toHaveBeenCalled();
    expect(realtime.emitToUser).not.toHaveBeenCalled();
  });

  it('marks all notifications read for the owner only', async () => {
    prisma.notification.updateMany.mockResolvedValue({ count: 3 });
    await service.markAllRead('u1');
    expect(prisma.notification.updateMany).toHaveBeenCalledWith({
      where: { userId: 'u1', read: false },
      data: { read: true },
    });
  });
});
