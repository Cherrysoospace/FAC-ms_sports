/** Sala propia de cada usuario: todas sus pestañas reciben sus eventos. */
export const userRoom = (userId: number): string => `user:${userId}`;

/** Nombres de los eventos del namespace /chat (los comparte la vista). */
export const ChatSocketEvents = {
  SEND_MESSAGE: 'send_message',
  MARK_READ: 'mark_read',
  GET_PRESENCE: 'get_presence',
  MESSAGE_RECEIVED: 'message_received',
  MESSAGES_READ: 'messages_read',
  PRESENCE_CHANGED: 'presence_changed',
  AUTH_ERROR: 'auth_error',
} as const;
