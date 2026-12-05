import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  OneToMany,
  PrimaryGeneratedColumn,
  Unique,
} from 'typeorm';
import { Message } from './message.entity';

/**
 * Conversación privada entre dos usuarios (HU-GH-01). FUERA DEL DIAGRAMA DE
 * CLASES: requisito aparte del profesor; no se relaciona con ninguna clase del
 * diagrama. Los participantes son ids de ms_security (otra base, sin llave
 * foránea) guardados ordenados (el menor primero), así el par es único sin
 * importar quién inicia (criterios 6, 7 y 14).
 */
@Entity('conversations')
@Unique('UQ_conversations_participants', [
  'participantOneUserId',
  'participantTwoUserId',
])
@Index('IDX_conversations_participant_two', ['participantTwoUserId'])
export class Conversation {
  @PrimaryGeneratedColumn()
  id!: number;

  @Column({ name: 'participant_one_user_id', type: 'int' })
  participantOneUserId!: number;

  @Column({ name: 'participant_two_user_id', type: 'int' })
  participantTwoUserId!: number;

  @CreateDateColumn({ name: 'created_at', type: 'datetime', precision: 3 })
  createdAt!: Date;

  // null hasta el primer mensaje; ordena la lista de conversaciones
  @Column({
    name: 'last_message_at',
    type: 'datetime',
    precision: 3,
    nullable: true,
  })
  lastMessageAt!: Date | null;

  @OneToMany(() => Message, (message) => message.conversation, {
    cascade: false,
  })
  messages?: Message[];
}
