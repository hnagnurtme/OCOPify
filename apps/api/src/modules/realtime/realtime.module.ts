import { Module } from '@nestjs/common';

import { AppConfig } from '@/config/index.js';

import { LISTEN_CLIENT_FACTORY, pgListenClientFactory } from './listen-client.js';
import { OrderEventsHub } from './order-events.hub.js';
import { OrderEventsListener } from './order-events.listener.js';
import { RealtimeController } from './realtime.controller.js';

@Module({
  controllers: [RealtimeController],
  providers: [
    { provide: LISTEN_CLIENT_FACTORY, inject: [AppConfig], useFactory: pgListenClientFactory },
    OrderEventsHub,
    OrderEventsListener,
  ],
})
export class RealtimeModule {}
