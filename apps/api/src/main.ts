import { ValidationPipe, VersioningType } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import { AppModule } from './app.module';
import { PrismaExceptionFilter } from './common/filters/prisma-exception.filter';

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create(AppModule, { bufferLogs: false });
  const config = app.get(ConfigService);

  app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
  app.use(cookieParser());
  app.enableCors({
    origin: config.getOrThrow<string>('app.webUrl').split(','),
    credentials: true,
    methods: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE', 'OPTIONS'],
  });

  app.setGlobalPrefix('api', { exclude: ['health'] });
  app.enableVersioning({ type: VersioningType.URI, defaultVersion: '1' });

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      transformOptions: { enableImplicitConversion: true },
    }),
  );
  app.useGlobalFilters(new PrismaExceptionFilter());

  const swaggerConfig = new DocumentBuilder()
    .setTitle('DevFlow AI API')
    .setDescription(
      'REST API for DevFlow AI — the AI-powered project management platform for developers.',
    )
    .setVersion('1.0')
    .addBearerAuth()
    .addTag('auth', 'Authentication & session management')
    .addTag('users', 'User profiles & preferences')
    .addTag('projects', 'Projects, members & invitations')
    .addTag('tasks', 'Tasks, subtasks & kanban')
    .addTag('comments', 'Task comments & mentions')
    .addTag('chat', 'Realtime team chat')
    .addTag('notifications', 'Notification center')
    .addTag('files', 'File uploads (Cloudinary)')
    .addTag('ai', 'AI assistant')
    .addTag('github', 'GitHub integration')
    .addTag('analytics', 'Dashboards & insights')
    .addTag('search', 'Global search')
    .addTag('admin', 'Admin panel')
    .build();
  const document = SwaggerModule.createDocument(app, swaggerConfig);
  SwaggerModule.setup('api/docs', app, document, {
    customSiteTitle: 'DevFlow AI API Docs',
  });

  const port = config.getOrThrow<number>('app.port');
  await app.listen(port);
  console.log(`🚀 DevFlow API running at http://localhost:${port} — docs at /api/docs`);
}

void bootstrap();
