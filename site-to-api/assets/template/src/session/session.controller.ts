import { BadRequestException, Body, Controller, Get, HttpCode, Post } from '@nestjs/common';
import { z } from 'zod';
import { SiteService } from '../site/site.service.js';

const verifySchema = z.object({ code: z.string().trim().regex(/^\d{4,8}$/) });

@Controller('session')
export class SessionController {
  constructor(private readonly session: SiteService) {}

  @Get()
  status() {
    return this.session.status();
  }

  @Post('connect')
  @HttpCode(200)
  connect() {
    return this.session.connect();
  }

  @Post('verify')
  @HttpCode(200)
  verify(@Body() body: unknown) {
    const parsed = verifySchema.safeParse(body);
    if (!parsed.success) throw new BadRequestException('Send { "code": "123456" }');
    return this.session.connect(parsed.data.code);
  }
}
