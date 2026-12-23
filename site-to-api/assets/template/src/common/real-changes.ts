import { ForbiddenException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Env } from '../config/env.js';

/** Call before anything that creates, changes or cancels at the site. Off unless the server says otherwise. */
export function assertRealChangesAllowed(config: ConfigService<Env, true>): void {
  if (config.get('ALLOW_REAL_CHANGES', { infer: true }) !== 'on') {
    throw new ForbiddenException('Test mode: real changes are switched off. Use "dryRun": true where the endpoint offers it');
  }
}
