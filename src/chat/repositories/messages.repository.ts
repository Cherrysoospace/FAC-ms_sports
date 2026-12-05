import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, IsNull, Not, Repository } from 'typeorm';
import { Conversation } from '../entities/conversation.entity';
import { Message } from '../entities/message.entity';

// Consultas y escrituras de mensajes (historial, envío y lectura).
@Injectable()
export class MessagesRepository {
  constructor(
    @InjectRepository(Message)
    private readonly messageRepository: Repository<Message>,
    private readonly dataSource: DataSource,
  ) {}

  /** Guarda el mensaje y actualiza `lastMessageAt` en la misma transacción. */
  saveInConversation(message: Message): Promise<Message> {
    return this.dataSource.transaction(async (manager) => {
      const saved = await manager.save(Message, message);
      await manager.update(
        Conversation,
        { id: saved.conversationId },
        { lastMessageAt: saved.sentAt },
      );
      return saved;
    });
  }

  /** Página del historial (criterio 10), de la más antigua a la más reciente. */
  async findPage(
    conversationId: number,
    options: { beforeId?: number; limit: number },
  ): Promise<Message[]> {
    const qb = this.messageRepository
      .createQueryBuilder('message')
      .where('message.conversation_id = :conversationId', { conversationId })
      .orderBy('message.id', 'DESC')
      .take(options.limit);
    if (options.beforeId !== undefined) {
      qb.andWhere('message.id < :beforeId', { beforeId: options.beforeId });
    }
    const page = await qb.getMany();
    return page.reverse();
  }

  /** Marca como leídos los mensajes recibidos por `readerUserId`; devuelve cuántos. */
  async markReceivedAsRead(
    conversationId: number,
    readerUserId: number,
    readAt: Date,
  ): Promise<number> {
    const result = await this.messageRepository.update(
      {
        conversationId,
        senderUserId: Not(readerUserId),
        readAt: IsNull(),
      },
      { readAt },
    );
    return result.affected ?? 0;
  }
}
