import { Injectable } from '@nestjs/common';
import {
  CHAT_PARTICIPANT_TYPE_LABELS,
  type ChatParticipant,
} from '../../common/contracts';
import { BaseMapper } from '../../common/mappers/base.mapper';
import {
  ChatParticipantDto,
  ConversationResponseDto,
  MessageResponseDto,
  RecipientPreviewDto,
} from '../dto/chat-response.dto';
import { Conversation } from '../entities/conversation.entity';
import { Message } from '../entities/message.entity';

/** Datos ya calculados que acompañan a una conversación en la lista. */
export interface ConversationSummary {
  participant: ChatParticipant | undefined;
  otherUserId: number;
  lastMessage: Message | undefined;
  unreadCount: number;
}

// Entidades del chat → DTO de respuesta. Funciones puras.
@Injectable()
export class ChatMapper extends BaseMapper<Message, MessageResponseDto> {
  toDto(entity: Message): MessageResponseDto {
    const dto = new MessageResponseDto();
    dto.id = entity.id;
    dto.conversationId = entity.conversationId;
    dto.senderUserId = entity.senderUserId;
    dto.content = entity.content;
    dto.sentAt = entity.sentAt.toISOString();
    dto.readAt = entity.readAt ? entity.readAt.toISOString() : null;
    return dto;
  }

  toParticipantDto(
    participant: ChatParticipant | undefined,
    userId: number,
  ): ChatParticipantDto {
    const dto = new ChatParticipantDto();
    dto.userId = userId;
    dto.fullName = participant?.fullName ?? 'Usuario no disponible';
    dto.email = participant?.email ?? null;
    dto.type = participant?.type ?? null;
    dto.typeLabel = participant
      ? CHAT_PARTICIPANT_TYPE_LABELS[participant.type]
      : 'Sin perfil';
    dto.photoUrl = participant?.photoUrl ?? null;
    return dto;
  }

  toRecipientPreview(
    participant: ChatParticipant,
    conversationId: number | null,
  ): RecipientPreviewDto {
    const dto = Object.assign(
      new RecipientPreviewDto(),
      this.toParticipantDto(participant, participant.userId),
    );
    dto.conversationId = conversationId;
    return dto;
  }

  toConversationDto(
    conversation: Conversation,
    summary: ConversationSummary,
  ): ConversationResponseDto {
    const dto = new ConversationResponseDto();
    dto.id = conversation.id;
    dto.participant = this.toParticipantDto(
      summary.participant,
      summary.otherUserId,
    );
    dto.lastMessage = summary.lastMessage
      ? this.toDto(summary.lastMessage)
      : null;
    dto.unreadCount = summary.unreadCount;
    dto.lastMessageAt = conversation.lastMessageAt
      ? conversation.lastMessageAt.toISOString()
      : null;
    dto.createdAt = conversation.createdAt.toISOString();
    return dto;
  }

  toMessageEntity(
    conversationId: number,
    senderUserId: number,
    content: string,
  ): Message {
    const message = new Message();
    message.conversationId = conversationId;
    message.conversation = { id: conversationId } as Conversation;
    message.senderUserId = senderUserId;
    message.content = content;
    message.readAt = null;
    return message;
  }
}
