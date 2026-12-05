/**
 * Puertos del tiempo real del chat (HU-GH-01). Los servicios de `chat` no
 * importan el gateway de Socket.IO: publican eventos y consultan presencia
 * a través de estas interfaces (DIP).
 */
export const CHAT_EVENTS_PUBLISHER = Symbol('CHAT_EVENTS_PUBLISHER');
export const CHAT_PRESENCE_PORT = Symbol('CHAT_PRESENCE_PORT');

/** Mensaje tal como viaja al cliente (fechas en ISO 8601). */
export interface ChatMessagePayload {
  id: number;
  conversationId: number;
  senderUserId: number;
  content: string;
  sentAt: string;
  readAt: string | null;
}

export interface ChatMessageSentEvent {
  // Los dos participantes: el remitente también lo recibe en sus otras pestañas
  participantUserIds: readonly number[];
  message: ChatMessagePayload;
}

export interface ChatMessagesReadEvent {
  conversationId: number;
  readerUserId: number;
  readAt: string;
  // Usuarios a los que se avisa (el otro participante y el propio lector)
  notifyUserIds: readonly number[];
}

export interface ChatPresenceChangedEvent {
  userId: number;
  online: boolean;
  // Usuarios con los que tiene conversación
  notifyUserIds: readonly number[];
}

export interface IChatEventsPublisher {
  messageSent(event: ChatMessageSentEvent): void;
  messagesRead(event: ChatMessagesReadEvent): void;
  presenceChanged(event: ChatPresenceChangedEvent): void;
}

export interface IChatPresencePort {
  /** true si el usuario tiene al menos un socket conectado al chat. */
  isOnline(userId: number): boolean;
}
