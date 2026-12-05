import { Inject, Injectable } from '@nestjs/common';
import {
  CHAT_PARTICIPANT_LOOKUP_PORT,
  type ChatParticipant,
  type IChatParticipantLookupPort,
} from '../common/contracts';
import { ResourceNotFoundException } from '../common/exceptions';
import type { AuthenticatedUser } from '../security/authenticated-user';
import {
  ConversationResponseDto,
  RecipientPreviewDto,
  StartConversationResponseDto,
} from './dto/chat-response.dto';
import { ConversationQueryDto } from './dto/conversation-query.dto';
import { StartConversationDto } from './dto/start-conversation.dto';
import { Conversation } from './entities/conversation.entity';
import { ChatMapper } from './mappers/chat.mapper';
import { ChatRulesPolicy } from './policies/chat-rules.policy';
import { matchesConversationSearch } from './policies/conversation-search.filter';
import { ConversationsRepository } from './repositories/conversations.repository';

/**
 * Casos de uso de las conversaciones (HU-GH-01): vista previa del
 * destinatario, iniciar o continuar y listar las del usuario.
 */
@Injectable()
export class ConversationsService {
  constructor(
    private readonly conversationsRepository: ConversationsRepository,
    @Inject(CHAT_PARTICIPANT_LOOKUP_PORT)
    private readonly participants: IChatParticipantLookupPort,
    private readonly mapper: ChatMapper,
  ) {}

  /** Vista previa del destinatario antes de "Iniciar chat" (criterios 3 y 4). */
  async previewRecipient(
    user: AuthenticatedUser,
    email: string,
  ): Promise<RecipientPreviewDto> {
    const recipient = await this.resolveRecipient(user, email);
    const existing = await this.conversationsRepository.findByPair(
      ChatRulesPolicy.pairOf(user.id, recipient.userId),
    );
    return this.mapper.toRecipientPreview(recipient, existing?.id ?? null);
  }

  /**
   * Inicia una conversación con el correo del destinatario (criterio 3). Si ya
   * existe entre los dos, la devuelve en vez de crear otra (criterio 7).
   */
  async start(
    user: AuthenticatedUser,
    dto: StartConversationDto,
  ): Promise<StartConversationResponseDto> {
    const recipient = await this.resolveRecipient(user, dto.recipientEmail);
    const pair = ChatRulesPolicy.pairOf(user.id, recipient.userId);

    const existing = await this.conversationsRepository.findByPair(pair);
    const conversation = existing ?? (await this.createOrReuse(pair));
    const summary = await this.summarize(user.id, [conversation]);
    const response = Object.assign(
      new StartConversationResponseDto(),
      this.mapper.toConversationDto(
        conversation,
        summary.get(conversation.id)!,
      ),
    );
    response.created = !existing;
    return response;
  }

  /** Conversaciones existentes del usuario (criterio 11), con buscador. */
  async findMine(
    user: AuthenticatedUser,
    query: ConversationQueryDto,
  ): Promise<ConversationResponseDto[]> {
    await this.assertRegistered(user);
    const conversations = await this.conversationsRepository.findByUser(
      user.id,
    );
    const summaries = await this.summarize(user.id, conversations);
    return conversations
      .filter((conversation) =>
        matchesConversationSearch(
          summaries.get(conversation.id)?.participant,
          query.search,
        ),
      )
      .map((conversation) =>
        this.mapper.toConversationDto(
          conversation,
          summaries.get(conversation.id)!,
        ),
      );
  }

  /**
   * Conversación en la que el usuario (registrado, criterio 1) participa
   * (criterio 12). La usan el envío, el historial y la lectura.
   */
  async getParticipantConversationOrFail(
    conversationId: number,
    user: AuthenticatedUser,
  ): Promise<Conversation> {
    await this.assertRegistered(user);
    const conversation =
      await this.conversationsRepository.findById(conversationId);
    if (!conversation) {
      throw ResourceNotFoundException.of('Conversación', conversationId);
    }
    ChatRulesPolicy.assertParticipant(conversation, user.id);
    return conversation;
  }

  /** Usuarios con los que tiene conversación (a quién avisar su presencia). */
  findContactUserIds(userId: number): Promise<number[]> {
    return this.conversationsRepository.findContactUserIds(userId);
  }

  private async assertRegistered(
    user: AuthenticatedUser,
  ): Promise<ChatParticipant> {
    const found = await this.participants.findByUserIds([user.id]);
    const me = found.get(user.id);
    ChatRulesPolicy.assertRegisteredUser(me);
    return me;
  }

  private async resolveRecipient(
    user: AuthenticatedUser,
    email: string,
  ): Promise<ChatParticipant> {
    await this.assertRegistered(user);
    const recipient = await this.participants.findByEmail(email);
    ChatRulesPolicy.assertRegisteredRecipient(recipient, email);
    ChatRulesPolicy.assertNotSelf(user.id, recipient.userId);
    return recipient;
  }

  // Si otro pedido creó el mismo par al mismo tiempo, el índice único lo
  // rechaza y se devuelve la que quedó guardada.
  private async createOrReuse(
    pair: ReturnType<typeof ChatRulesPolicy.pairOf>,
  ): Promise<Conversation> {
    try {
      return await this.conversationsRepository.create(pair);
    } catch (error) {
      const saved = await this.conversationsRepository.findByPair(pair);
      if (saved) return saved;
      throw error;
    }
  }

  // Otro participante, último mensaje y no leídos de cada conversación, sin N+1.
  private async summarize(userId: number, conversations: Conversation[]) {
    const ids = conversations.map((conversation) => conversation.id);
    const otherIds = conversations.map((conversation) =>
      ChatRulesPolicy.otherParticipant(conversation, userId),
    );
    const [participants, lastMessages, unread] = await Promise.all([
      this.participants.findByUserIds([...new Set(otherIds)]),
      this.conversationsRepository.findLastMessages(ids),
      this.conversationsRepository.countUnreadByConversation(userId, ids),
    ]);
    return new Map(
      conversations.map((conversation, index) => [
        conversation.id,
        {
          otherUserId: otherIds[index],
          participant: participants.get(otherIds[index]),
          lastMessage: lastMessages.get(conversation.id),
          unreadCount: unread.get(conversation.id) ?? 0,
        },
      ]),
    );
  }
}
