import { INestApplication, ValidationPipe, VersioningType } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/prisma/prisma.service';

/**
 * Integration tests boot the real Nest application (guards, pipes, routing,
 * validation) with the database layer replaced by an in-memory stub — no
 * external services required, so they run anywhere including CI.
 */
describe('DevFlow API (integration)', () => {
  let app: INestApplication;

  const prismaStub = {
    $connect: jest.fn(),
    $disconnect: jest.fn(),
    user: { findUnique: jest.fn(), update: jest.fn() },
    onModuleInit: jest.fn(),
    onModuleDestroy: jest.fn(),
  };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(PrismaService)
      .useValue(prismaStub)
      .compile();

    app = moduleRef.createNestApplication();
    app.setGlobalPrefix('api', { exclude: ['health'] });
    app.enableVersioning({ type: VersioningType.URI, defaultVersion: '1' });
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it('GET /health → 200 with liveness payload', async () => {
    const response = await request(app.getHttpServer()).get('/health').expect(200);
    expect(response.body.status).toBe('ok');
    expect(typeof response.body.uptime).toBe('number');
  });

  it('protected routes reject anonymous requests with 401', async () => {
    await request(app.getHttpServer()).get('/api/v1/projects').expect(401);
    await request(app.getHttpServer()).get('/api/v1/notifications').expect(401);
    await request(app.getHttpServer()).get('/api/v1/analytics/overview').expect(401);
  });

  it('validation rejects malformed register payloads with 400', async () => {
    const response = await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .send({ name: 'Ada', email: 'not-an-email', password: 'weak' })
      .expect(400);
    expect(Array.isArray(response.body.message)).toBe(true);
  });

  it('login with unknown credentials returns 401, not 500', async () => {
    prismaStub.user.findUnique.mockResolvedValue(null);
    await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email: 'ghost@devflow.ai', password: 'Password123' })
      .expect(401);
  });
});
