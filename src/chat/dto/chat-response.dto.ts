import type {
  ChatMessagePayload,
  ChatParticipantType,
} from '../../common/contracts';

/** Otro participante: nombre, correo y tipo (Hincha, Jugador o ambos). */
export class ChatParticipantDto {
  userId!: number;
  fullName!: string;
  email!: string | null;
  // null si el usuario ya no tiene perfil de hincha ni de jugador
  type!: ChatParticipantType | null;
  typeLabel!: string;
  // Foto de perfil de ms_security: relativa (/api/profile/photos/...) o absoluta (Google, Discord)
  photoUrl!: string | null;
}

/** Vista previa del destinatario; `conversationId` si ya conversan (criterio 7). */
export class RecipientPreviewDto extends ChatParticipantDto {
  conversationId!: number | null;
}

/** Criterio 9: remitente, contenido, fecha y hora (ISO) de cada mensaje. */
export class MessageResponseDto implements ChatMessagePayload {
  id!: number;
  conversationId!: number;
  senderUserId!: number;
  content!: string;
  sentAt!: string;
  readAt!: string | null;
}

/** Criterio 11: cada conversación del usuario en la lista. */
export class ConversationResponseDto {
  id!: number;
  participant!: ChatParticipantDto;
  lastMessage!: MessageResponseDto | null;
  unreadCount!: number;
  lastMessageAt!: string | null;
  createdAt!: string;
}

/** POST /me/conversations: `created` false si se continúa una existente. */
export class StartConversationResponseDto extends ConversationResponseDto {
  created!: boolean;
}

/** Resultado de enviar; `recipientOnline` false → criterio 5 (no disponible). */
export class SentMessageResponseDto {
  message!: MessageResponseDto;
  recipientOnline!: boolean;
}

/** Resultado de marcar como leídos (✓✓). */
export class ReadReceiptResponseDto {
  conversationId!: number;
  readerUserId!: number;
  readAt!: string;
  updatedCount!: number;
}
