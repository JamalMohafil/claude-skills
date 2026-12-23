import { BadRequestException } from '@nestjs/common';
import { z } from 'zod';

export function validate<T extends z.ZodType>(schema: T, value: unknown): z.output<T> {
  const result = schema.safeParse(value ?? {});
  if (result.success) return result.data;
  throw new BadRequestException({
    message: 'Invalid request',
    errors: result.error.issues.map((i) => ({ field: i.path.join('.'), problem: i.message })),
  });
}

export const isoDate = z.iso.date();
