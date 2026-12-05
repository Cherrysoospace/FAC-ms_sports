import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { Conversation } from './conversation.entity';

/**
 * Mensaje de texto de una conversación (HU-GH-01, fuera del diagrama).
 * Identifica remitente, contenido, fecha y hora (criterio 9) y se conserva
 * como historial (criterio 10). `readAt` da el ✓✓ y el contador de no leídos.
 */
@Entity('messages')
@Index('IDX_messages_conversation_sent', ['conversation', 'sentAt'])
export class Message {
  @PrimaryGeneratedColumn()
  id!: number;

  @ManyToOne(() => Conversation, (conversation) => conversation.messages, {
    cascade: false,
    nullable: false,
    onDelete: 'NO ACTION',
  })
  @JoinColumn({ name: 'conversation_id' })
  conversation!: Conversation;

  @Column({ name: 'conversation_id', type: 'int' })
  conversationId!: number;

  // Usuario de ms_security que lo envió
  @Column({ name: 'sender_user_id', type: 'int' })
  senderUserId!: number;

  @Column({ name: 'content', type: 'varchar', length: 1000 })
  content!: string;

  @CreateDateColumn({ name: 'sent_at', type: 'datetime', precision: 3 })
  sentAt!: Date;

  // Cuándo lo leyó el destinatario; null = no leído
  @Column({ name: 'read_at', type: 'datetime', precision: 3, nullable: true })
  readAt!: Date | null;
}
