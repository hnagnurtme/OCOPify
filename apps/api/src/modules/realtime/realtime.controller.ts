import { Controller, Inject, Sse, UseGuards, type MessageEvent } from '@nestjs/common';
import { defer, type Observable } from 'rxjs';

import { AccessTokenExpiry, CurrentUser, NoEnvelope } from '@/common/decorators/index.js';
import type { AuthContext } from '@/common/index.js';
import { UnauthenticatedError } from '@/core/errors/index.js';

import { OrderEventsHub } from './order-events.hub.js';
import { orderStreamEvents } from './order-stream.js';
import { RealtimeEnabledGuard } from './realtime-enabled.guard.js';
import { viewerFor } from './realtime-viewer.js';
import { ApiOrderStream, ApiRealtime } from './realtime.openapi.js';

@Controller('realtime')
@ApiRealtime()
export class RealtimeController {
  constructor(@Inject(OrderEventsHub) private readonly hub: OrderEventsHub) {}

  @Sse('orders')
  @NoEnvelope()
  @UseGuards(RealtimeEnabledGuard)
  @ApiOrderStream()
  streamOrders(
    @CurrentUser() user: AuthContext | undefined,
    @AccessTokenExpiry() expiresAt: number,
  ): Observable<MessageEvent> {
    if (user === undefined) throw new UnauthenticatedError();
    // Registered on subscribe, so a client that left early holds no slot.
    return defer(() => orderStreamEvents(this.hub.subscribe(viewerFor(user)).messages$, expiresAt));
  }
}
