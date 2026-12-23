import { Module } from '@nestjs/common';
import { SiteModule } from '../site/site.module.js';
import { SessionController } from './session.controller.js';

@Module({ imports: [SiteModule], controllers: [SessionController] })
export class SessionModule {}
