import { Inject, Injectable, Logger } from '@nestjs/common';
import {
  CHAT_EVENTS_PUBLISHER,
  CHAT_PRESENCE_PORT,
  type IChatEventsPublisher,
  type IChatPresencePort,
} from '../common/contracts';
import type { AuthenticatedUser } from '../security/authenticated-user';
import {
  MessageResponseDto,
  ReadReceiptResponseDto,
  SentMessageResponseDto,
} from './dto/chat-response.dto';
import { MessageHistoryQueryDto } from './dto/message-history-query.dto';
import { ConversationsService } from './conversations.service';
import { ChatMapper } from './mappers/chat.mapper';
import { ChatRulesPolicy } from './policies/chat-rules.policy';
import { MessagesRepository } from './repositories/messages.repository';

const DEFAULT_PAGE_SIZE = 50;

/**
 * Casos de uso de los mensajes (HU-GH-01): enviar, historial y marcar como
 * leídos. No conoce Socket.IO: publica por `CHAT_EVENTS_PUBLISHER` y consulta
 * la presencia por `CHAT_PRESENCE_PORT`. Lo usan el controlador HTTP y el
 * gateway `/chat`, así las reglas son las mismas por los dos caminos.
 */
@Injectable()
export class MessagesService {
  private readonly logger = new Logger(MessagesService.name);

  constructor(
    private readonly messagesRepository: MessagesRepository,
    private readonly conversationsService: ConversationsService,
    @Inject(CHAT_EVENTS_PUBLISHER)
    private readonly events: IChatEventsPublisher,
    @Inject(CHAT_PRESENCE_PORT)
    private readonly presence: IChatPresencePort,
    private readonly mapper: ChatMapper,
  ) {}

  /**
   * Envía un mensaje de texto (criterios 8, 9 y 13). Se guarda aunque el
   * destinatario no esté conectado; `recipientOnline` permite avisarlo (criterio 5).
   */
  async send(
    user: AuthenticatedUser,
    conversationId: number,
    content: unknown,
  ): Promise<SentMessageResponseDto> {
    const text = ChatRulesPolicy.normalizeContent(content);
    const conversation =
      await this.conversationsService.getParticipantConversationOrFail(
        conversationId,
        user,
      );
    const saved = await this.messagesRepository.saveInConversation(
      this.mapper.toMessageEntity(conversation.id, user.id, text),
    );
    const message = this.mapper.toDto(saved);
    const recipientUserId = ChatRulesPolicy.otherParticipant(
      conversation,
      user.id,
    );

    this.publish(() =>
      this.events.messageSent({
        participantUserIds: [user.id, recipientUserId],
        message,
      }),
    );
    return {
      message,
      recipientOnline: this.presence.isOnline(recipientUserId),
    };
  }

  /** Historial de la conversación (criterios 10 y 12). */
  async findHistory(
    user: AuthenticatedUser,
    conversationId: number,
    query: MessageHistoryQueryDto,
  ): Promise<MessageResponseDto[]> {
    await this.conversationsService.getParticipantConversationOrFail(
      conversationId,
      user,
    );
    const messages = await this.messagesRepository.findPage(conversationId, {
      beforeId: query.beforeId,
      limit: query.limit ?? DEFAULT_PAGE_SIZE,
    });
    return this.mapper.toDtoList(messages);
  }

  /** Marca como leídos los mensajes recibidos y avisa al remitente (✓✓). */
  async markRead(
    user: AuthenticatedUser,
    conversationId: number,
  ): Promise<ReadReceiptResponseDto> {
    const conversation =
      await this.conversationsService.getParticipantConversationOrFail(
        conversationId,
        user,
      );
    const readAt = new Date();
    const updatedCount = await this.messagesRepository.markReceivedAsRead(
      conversation.id,
      user.id,
      readAt,
    );
    const receipt: ReadReceiptResponseDto = {
      conversationId: conversation.id,
      readerUserId: user.id,
      readAt: readAt.toISOString(),
      updatedCount,
    };
    if (updatedCount > 0) {
      this.publish(() =>
        this.events.messagesRead({
          conversationId: receipt.conversationId,
          readerUserId: receipt.readerUserId,
          readAt: receipt.readAt,
          notifyUserIds: [
            ChatRulesPolicy.otherParticipant(conversation, user.id),
            user.id,
          ],
        }),
      );
    }
    return receipt;
  }

  // El mensaje ya quedó guardado: un fallo del socket no debe romper la petición.
  private publish(emit: () => void): void {
    try {
      emit();
    } catch (error) {
      this.logger.warn(
        `No se pudo publicar el evento del chat: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }
}
