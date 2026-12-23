# Endpoint patterns

A complete, tested example with the three kinds of work: a light read, a slow read, and a write. Copy its shape for each kind of data, then add the module to `src/app.module.ts`.

| Use | For |
|---|---|
| `site.read(task)` | Light reads. Up to 4 run together; repeated once if the login ended midway |
| `session.readInTurn(task)` | Reads that use something the site keeps once per login (a search, an open form) |
| `site.run(task)` | Anything that changes something. Runs alone on its login, never repeated |
| `site.pickWorker()` | The login for a new slow search. Without worker logins it is the main one |

When the site gives an id that works only inside one login, remember `{ session, session.loginId, id }` and go back to **that** session for every later step. Give clients your own id, such as `session.name + '-' + id`, because two logins can get the same one. If `session.loginId` has changed, the id is dead: answer `410` and let the client search again.

## `src/orders/orders.service.ts`

```ts
import { BadGatewayException, ConflictException, GatewayTimeoutException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AnswerCache } from '../common/answer-cache.js';
import { assertRealChangesAllowed } from '../common/real-changes.js';
import { Env } from '../config/env.js';
import { SiteService } from '../site/site.service.js';
import { Site } from '../site/site-session.js';

interface Order {
  ref: string;
  status: string;
}

const MAX_PAGES = 200;

@Injectable()
export class OrdersService {
  private readonly logger = new Logger(OrdersService.name);
  private readonly searches = new AnswerCache(10 * 60_000);

  constructor(
    private readonly site: SiteService,
    private readonly config: ConfigService<Env, true>,
  ) {}

  /** A light read. */
  list() {
    return this.site.read((site) => this.fetchAll(site));
  }

  /** A slow read that the site allows once per login. */
  search(q: string) {
    return this.searches.get(q, () =>
      this.site.pickWorker().readInTurn(async (site) => {
        const answer = JSON.parse((await site.get(`/api/search?q=${encodeURIComponent(q)}`, { timeoutMs: 170_000 })).body);
        if (answer.results !== q) throw new BadGatewayException('The site answered a different search. Try again');
        return answer;
      }),
    );
  }

  /** A write: allowed, checked before, sent once, checked after. */
  async cancel(ref: string, dryRun: boolean) {
    if (!dryRun) assertRealChangesAllowed(this.config);
    return this.site.run(async (site) => {
      const before = await this.find(site, ref);
      if (!before) throw new NotFoundException(`No order ${ref}`);
      if (before.status === 'cancelled') throw new ConflictException(`Order ${ref} is already cancelled`);
      if (dryRun) return { dryRun: true, wouldCancel: true, order: before };

      this.logger.warn(`Cancelling order ${ref}`);
      let answered = true;
      try {
        await site.post(`/api/orders/${encodeURIComponent(ref)}/cancel`, { form: {}, timeoutMs: 170_000 });
      } catch (error) {
        answered = false;
        this.logger.error(`No clear answer for order ${ref}: ${(error as Error).message}`);
      }

      // The site's list decides what happened, not the reply.
      const after = await this.find(site, ref).catch(() => undefined);
      if (after?.status === 'cancelled') return { dryRun: false, order: after };
      if (answered && after) throw new BadGatewayException(`The site did not cancel order ${ref}`);
      throw new GatewayTimeoutException(`The outcome is unknown for order ${ref}. Do NOT send it again: check it on the site first`);
    });
  }

  private async find(site: Site, ref: string) {
    return (await this.fetchAll(site)).find((o) => o.ref === ref);
  }

  /** All pages. Sites often cap the page size silently, so compare with the total they give. */
  private async fetchAll(site: Site): Promise<Order[]> {
    const orders: Order[] = [];
    for (let page = 1; page <= MAX_PAGES; page++) {
      const { items, total } = await this.fetchPage(site, page);
      orders.push(...items);
      if (orders.length >= total) return orders;
      if (!items.length) break;
    }
    throw new BadGatewayException(`The site gave only ${orders.length} orders, fewer than it says it has`);
  }

  private async fetchPage(site: Site, page: number): Promise<{ items: Order[]; total: number }> {
    const ask = async () => JSON.parse((await site.get(`/api/orders?page=${page}`)).body);
    const answer = await ask();
    // An empty list can also mean the login just ended.
    return !answer.items.length && (await site.recheck()) ? ask() : answer;
  }
}
```

## `src/orders/orders.controller.ts`

```ts
import { Body, Controller, Get, HttpCode, Param, Post, Query } from '@nestjs/common';
import { z } from 'zod';
import { validate } from '../common/validate.js';
import { OrdersService } from './orders.service.js';

/** Exactly the site's own format: it goes into an address there, so "ORD-1/delete" must never pass. */
const orderRef = z.string().regex(/^[A-Z]{3}-\d{1,10}$/, 'Looks like ORD-123');
const searchQuery = z.object({ q: z.string().trim().min(2).max(80) });
const change = z
  .object({ dryRun: z.boolean().default(false), confirm: z.boolean().default(false) })
  .refine((b) => b.dryRun !== b.confirm, { path: ['confirm'], message: 'Send "dryRun": true to test, or "confirm": true to change the real order' });

@Controller('orders')
export class OrdersController {
  constructor(private readonly orders: OrdersService) {}

  @Get()
  list() {
    return this.orders.list();
  }

  @Get('search')
  search(@Query() query: unknown) {
    return this.orders.search(validate(searchQuery, query).q);
  }

  @Post(':ref/cancel')
  @HttpCode(200)
  cancel(@Param('ref') ref: string, @Body() body: unknown) {
    return this.orders.cancel(validate(orderRef, ref), validate(change, body).dryRun);
  }
}
```

## `src/orders/orders.module.ts`

```ts
import { Module } from '@nestjs/common';
import { SiteModule } from '../site/site.module.js';
import { OrdersController } from './orders.controller.js';
import { OrdersService } from './orders.service.js';

@Module({ imports: [SiteModule], controllers: [OrdersController], providers: [OrdersService] })
export class OrdersModule {}
```

## Details that go wrong quietly

- **References in addresses.** A client's reference ends up in the site's address, so accept only the site's exact format. Otherwise `ORD-1/cancel-now` could trigger another page.
- **Pages.** Sites cap the page size without saying so. Compare what you collected with the total they give. For long lists, pass paging on to the client instead of collecting everything per request.
- **Error statuses.** `site.get` and `site.post` turn every status of 400 and above into a `502`. Pass `allow: [404]` to read one yourself.
- **Numbers and dates.** Set `DECIMAL_MARK` and `DATE_ORDER` at the top of `src/common/parse.ts` for each site. The functions give `null` for anything that does not fit; treat an unexpected `null` as an error.
- **HTML.** If a page has no JSON, parse it with cheerio in its own `*.parser.ts`. A missing block should give an error or `null`, never a guess.
