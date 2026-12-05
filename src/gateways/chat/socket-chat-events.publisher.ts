import { Injectable } from '@nestjs/common';
import type {
  ChatMessageSentEvent,
  ChatMessagesReadEvent,
  ChatPresenceChangedEvent,
  IChatEventsPublisher,
} from '../../common/contracts';
import { ChatSocketEvents, userRoom } from './chat-rooms';

/** Lo mínimo del namespace de Socket.IO que usa el publicador. */
export interface ChatEmitter {
  to(rooms: string | string[]): {
    emit(event: string, payload: unknown): boolean;
  };
}

/**
 * Implementación de CHAT_EVENTS_PUBLISHER con Socket.IO: emite a la sala
 * `user:<id>` de cada destinatario. El gateway le entrega el namespace al
 * iniciar (`attach`). Antes de eso (o en pruebas) no emite nada.
 */
@Injectable()
export class SocketChatEventsPublisher implements IChatEventsPublisher {
  private emitter?: ChatEmitter;

  attach(emitter: ChatEmitter): void {
    this.emitter = emitter;
  }

  messageSent(event: ChatMessageSentEvent): void {
    this.emit(
      event.participantUserIds,
      ChatSocketEvents.MESSAGE_RECEIVED,
      event.message,
    );
  }

  messagesRead(event: ChatMessagesReadEvent): void {
    this.emit(event.notifyUserIds, ChatSocketEvents.MESSAGES_READ, {
      conversationId: event.conversationId,
      readerUserId: event.readerUserId,
      readAt: event.readAt,
    });
  }

  presenceChanged(event: ChatPresenceChangedEvent): void {
    this.emit(event.notifyUserIds, ChatSocketEvents.PRESENCE_CHANGED, {
      userId: event.userId,
      online: event.online,
    });
  }

  private emit(
    userIds: readonly number[],
    event: string,
    payload: unknown,
  ): void {
    if (!this.emitter || userIds.length === 0) return;
    // Una sola emisión a varias salas: socket.io no repite al mismo socket
    this.emitter.to([...new Set(userIds)].map(userRoom)).emit(event, payload);
  }
}
