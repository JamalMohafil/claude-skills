import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { ApiKeyGuard } from './common/api-key.guard.js';
import { envSchema } from './config/env.js';
import { HealthController } from './health.controller.js';
import { SessionModule } from './session/session.module.js';

@Module({
  imports: [ConfigModule.forRoot({ isGlobal: true, validationSchema: envSchema }), SessionModule],
  controllers: [HealthController],
  providers: [{ provide: APP_GUARD, useClass: ApiKeyGuard }],
})
export class AppModule {}
