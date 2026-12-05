import { Logger } from '@nestjs/common';
import {
  ConnectedSocket,
  MessageBody,
  OnGatewayConnection,
  OnGatewayDisconnect,
  OnGatewayInit,
  SubscribeMessage,
  WebSocketGateway,
} from '@nestjs/websockets';
import type { Namespace, Socket } from 'socket.io';
import { corsOrigins } from '../../common/config/cors-origins';
import { ConversationsService } from '../../chat/conversations.service';
import { MessagesService } from '../../chat/messages.service';
import type { AuthenticatedUser } from '../../security/authenticated-user';
import { SocketAuthenticator } from '../shared/socket-authenticator';
import { ChatAck, positiveIntOrNull, toErrorAck } from './chat-ack';
import { ChatSocketEvents, userRoom } from './chat-rooms';
import { PresenceTracker } from './presence-tracker';
import { SocketChatEventsPublisher } from './socket-chat-events.publisher';

// Permiso exigido: el mismo que listar las conversaciones por HTTP
const CHAT_PERMISSION = {
  url: '/gestion-deportiva/me/conversations',
  method: 'GET',
};

const INVALID_CONVERSATION: ChatAck = {
  ok: false,
  message: 'conversationId debe ser un entero positivo',
};

interface SendMessagePayload {
  conversationId?: unknown;
  content?: unknown;
}

interface ConversationPayload {
  conversationId?: unknown;
}

interface PresencePayload {
  userIds?: unknown;
}

/**
 * Chat en tiempo real (HU-GH-01, criterio 8). Solo traduce eventos del socket
 * a los casos de uso de `chat` y sus errores a ack: no tiene reglas. Todo lo
 * que sale hacia los clientes pasa por CHAT_EVENTS_PUBLISHER.
 */
@WebSocketGateway({
  namespace: 'chat',
  cors: { origin: corsOrigins() },
})
export class ChatGateway
  implements OnGatewayInit, OnGatewayConnection, OnGatewayDisconnect
{
  private readonly logger = new Logger(ChatGateway.name);

  constructor(
    private readonly authenticator: SocketAuthenticator,
    private readonly messagesService: MessagesService,
    private readonly conversationsService: ConversationsService,
    private readonly presence: PresenceTracker,
    private readonly publisher: SocketChatEventsPublisher,
  ) {}

  afterInit(namespace: Namespace): void {
    this.publisher.attach(namespace);
  }

  async handleConnection(client: Socket): Promise<void> {
    const allowed = await this.authenticator.authenticate(
      client,
      CHAT_PERMISSION,
    );
    const user = this.userOf(client);
    if (!allowed || !user) {
      client.emit(ChatSocketEvents.AUTH_ERROR, {
        message: 'No autorizado para usar el chat',
      });
      client.disconnect(true);
      return;
    }
    await client.join(userRoom(user.id));
    if (this.presence.connect(user.id)) {
      await this.announcePresence(user.id, true);
    }
    this.logger.log(`Chat: usuario ${user.id} conectado (${client.id})`);
  }

  async handleDisconnect(client: Socket): Promise<void> {
    const user = this.userOf(client);
    if (!user) return;
    if (this.presence.disconnect(user.id)) {
      await this.announcePresence(user.id, false);
    }
    this.logger.log(`Chat: usuario ${user.id} desconectado (${client.id})`);
  }

  @SubscribeMessage(ChatSocketEvents.SEND_MESSAGE)
  async sendMessage(
    @ConnectedSocket() client: Socket,
    @MessageBody() body: SendMessagePayload,
  ): Promise<ChatAck<unknown>> {
    const conversationId = positiveIntOrNull(body?.conversationId);
    if (conversationId === null) return INVALID_CONVERSATION;
    try {
      const sent = await this.messagesService.send(
        this.userOf(client)!,
        conversationId,
        body?.content,
      );
      return {
        ok: true,
        data: sent.message,
        recipientOnline: sent.recipientOnline,
      };
    } catch (error) {
      return toErrorAck(error);
    }
  }

  @SubscribeMessage(ChatSocketEvents.MARK_READ)
  async markRead(
    @ConnectedSocket() client: Socket,
    @MessageBody() body: ConversationPayload,
  ): Promise<ChatAck<unknown>> {
    const conversationId = positiveIntOrNull(body?.conversationId);
    if (conversationId === null) return INVALID_CONVERSATION;
    try {
      const receipt = await this.messagesService.markRead(
        this.userOf(client)!,
        conversationId,
      );
      return { ok: true, data: receipt };
    } catch (error) {
      return toErrorAck(error);
    }
  }

  /** Estado inicial del "En línea"; solo de usuarios con los que conversa. */
  @SubscribeMessage(ChatSocketEvents.GET_PRESENCE)
  async getPresence(
    @ConnectedSocket() client: Socket,
    @MessageBody() body: PresencePayload,
  ): Promise<ChatAck<{ userId: number; online: boolean }[]>> {
    const requested = Array.isArray(body?.userIds)
      ? body.userIds.map(positiveIntOrNull).filter((id) => id !== null)
      : [];
    try {
      const contacts = new Set(
        await this.conversationsService.findContactUserIds(
          this.userOf(client)!.id,
        ),
      );
      return {
        ok: true,
        data: requested
          .filter((userId) => contacts.has(userId))
          .map((userId) => ({
            userId,
            online: this.presence.isOnline(userId),
          })),
      };
    } catch (error) {
      return toErrorAck(error);
    }
  }

  private async announcePresence(
    userId: number,
    online: boolean,
  ): Promise<void> {
    try {
      const contacts =
        await this.conversationsService.findContactUserIds(userId);
      this.publisher.presenceChanged({
        userId,
        online,
        notifyUserIds: contacts,
      });
    } catch (error) {
      this.logger.warn(
        `No se pudo avisar la presencia de ${userId}: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }

  private userOf(client: Socket): AuthenticatedUser | undefined {
    return (client.data as { user?: AuthenticatedUser }).user;
  }
}
