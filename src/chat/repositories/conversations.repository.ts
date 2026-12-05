import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { type CountRow, toCountMap } from '../../common/database/query.util';
import { Conversation } from '../entities/conversation.entity';
import { Message } from '../entities/message.entity';
import type { ConversationPair } from '../policies/chat-rules.policy';

// Consultas de conversaciones: por par, por usuario, últimos mensajes y no leídos.
@Injectable()
export class ConversationsRepository {
  constructor(
    @InjectRepository(Conversation)
    private readonly conversationRepository: Repository<Conversation>,
    @InjectRepository(Message)
    private readonly messageRepository: Repository<Message>,
  ) {}

  findById(id: number): Promise<Conversation | null> {
    return this.conversationRepository.findOne({ where: { id } });
  }

  findByPair(pair: ConversationPair): Promise<Conversation | null> {
    return this.conversationRepository.findOne({ where: { ...pair } });
  }

  create(pair: ConversationPair): Promise<Conversation> {
    return this.conversationRepository.save(
      this.conversationRepository.create({ ...pair, lastMessageAt: null }),
    );
  }

  /** Conversaciones del usuario, la del mensaje más reciente primero. */
  findByUser(userId: number): Promise<Conversation[]> {
    return this.conversationRepository
      .createQueryBuilder('conversation')
      .where(
        '(conversation.participantOneUserId = :userId OR conversation.participantTwoUserId = :userId)',
        { userId },
      )
      .orderBy(
        'COALESCE(conversation.lastMessageAt, conversation.createdAt)',
        'DESC',
      )
      .addOrderBy('conversation.id', 'DESC')
      .getMany();
  }

  /** Ids de los usuarios con los que `userId` tiene conversación. */
  async findContactUserIds(userId: number): Promise<number[]> {
    const rows = await this.conversationRepository
      .createQueryBuilder('conversation')
      .select(
        'CASE WHEN conversation.participant_one_user_id = :userId ' +
          'THEN conversation.participant_two_user_id ' +
          'ELSE conversation.participant_one_user_id END',
        'contactId',
      )
      .where(
        '(conversation.participant_one_user_id = :userId OR conversation.participant_two_user_id = :userId)',
        { userId },
      )
      .getRawMany<{ contactId: number | string }>();
    return rows.map((row) => Number(row.contactId));
  }

  /** No leídos por conversación (mensajes del otro sin read_at), con GROUP BY. */
  async countUnreadByConversation(
    userId: number,
    conversationIds: readonly number[],
  ): Promise<Map<number, number>> {
    if (conversationIds.length === 0) return new Map();
    const rows = await this.messageRepository
      .createQueryBuilder('message')
      .select('message.conversation_id', 'id')
      .addSelect('COUNT(message.id)', 'total')
      .where('message.conversation_id IN (:...conversationIds)', {
        conversationIds,
      })
      .andWhere('message.sender_user_id <> :userId', { userId })
      .andWhere('message.read_at IS NULL')
      .groupBy('message.conversation_id')
      .getRawMany<CountRow>();
    return toCountMap(rows);
  }

  /** Último mensaje de cada conversación en una sola consulta. */
  async findLastMessages(
    conversationIds: readonly number[],
  ): Promise<Map<number, Message>> {
    if (conversationIds.length === 0) return new Map();
    const messages = await this.messageRepository
      .createQueryBuilder('message')
      .where(
        'message.id IN (SELECT MAX(last.id) FROM messages last ' +
          'WHERE last.conversation_id IN (:...conversationIds) GROUP BY last.conversation_id)',
        { conversationIds },
      )
      .getMany();
    return new Map(
      messages.map((message) => [message.conversationId, message]),
    );
  }
}
