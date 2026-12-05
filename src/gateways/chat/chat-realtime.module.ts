import { Module } from '@nestjs/common';
import {
  CHAT_EVENTS_PUBLISHER,
  CHAT_PRESENCE_PORT,
} from '../../common/contracts';
import { PresenceTracker } from './presence-tracker';
import { SocketChatEventsPublisher } from './socket-chat-events.publisher';

/**
 * Implementaciones de los puertos de tiempo real del chat. Está separado del
 * gateway para evitar un ciclo: el gateway necesita MessagesService (ChatModule)
 * y MessagesService necesita publicar eventos. Así queda en una sola dirección:
 * ChatGatewayModule → ChatModule → ChatRealtimeModule, sin forwardRef.
 */
@Module({
  providers: [
    PresenceTracker,
    SocketChatEventsPublisher,
    { provide: CHAT_EVENTS_PUBLISHER, useExisting: SocketChatEventsPublisher },
    { provide: CHAT_PRESENCE_PORT, useExisting: PresenceTracker },
  ],
  exports: [
    PresenceTracker,
    SocketChatEventsPublisher,
    CHAT_EVENTS_PUBLISHER,
    CHAT_PRESENCE_PORT,
  ],
})
export class ChatRealtimeModule {}
