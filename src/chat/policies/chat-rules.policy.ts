import type { ChatParticipant } from '../../common/contracts';
import {
  ApplicationException,
  BusinessRuleException,
  ErrorCase,
} from '../../common/exceptions';

/** Los dos participantes de una conversación (ids de ms_security). */
export interface ConversationPair {
  participantOneUserId: number;
  participantTwoUserId: number;
}

/**
 * Reglas del chat entre usuarios (HU-GH-01). Pura: sin base de datos ni
 * sockets. Solo cambia si cambian los criterios de aceptación del chat.
 */
export class ChatRulesPolicy {
  static readonly MAX_MESSAGE_LENGTH = 1000;

  /**
   * Criterio 1: quien usa el chat debe estar registrado (perfil de hincha o
   * de jugador activo). Decisión del equipo: hinchas y jugadores, mismo trato.
   * 409 (y no 403) para que la vista muestre el mensaje y no "Acceso denegado".
   */
  static assertRegisteredUser(
    participant: ChatParticipant | null | undefined,
  ): asserts participant is ChatParticipant {
    if (!participant || !participant.active) {
      throw new BusinessRuleException(
        'Para usar el chat debes completar tu perfil de hincha o de jugador',
      );
    }
  }

  /** Criterio 4: el destinatario debe estar registrado como hincha o jugador. */
  static assertRegisteredRecipient(
    recipient: ChatParticipant | null | undefined,
    email: string,
  ): asserts recipient is ChatParticipant {
    if (!recipient || !recipient.active) {
      throw new ApplicationException(
        ErrorCase.NOT_FOUND,
        `El correo ${email} no pertenece a un hincha ni a un jugador registrado en la plataforma`,
      );
    }
  }

  /** Criterio 6: la conversación es entre dos personas distintas. */
  static assertNotSelf(userId: number, recipientUserId: number): void {
    if (userId === recipientUserId) {
      throw new ApplicationException(
        ErrorCase.INVALID_OPERATION,
        'No puedes iniciar una conversación contigo mismo',
      );
    }
  }

  /**
   * Criterios 6, 7 y 14: exactamente dos participantes, guardados ordenados
   * (el menor primero) para que el par sea único sin importar quién inicia.
   */
  static pairOf(userId: number, otherUserId: number): ConversationPair {
    ChatRulesPolicy.assertNotSelf(userId, otherUserId);
    return {
      participantOneUserId: Math.min(userId, otherUserId),
      participantTwoUserId: Math.max(userId, otherUserId),
    };
  }

  static isParticipant(pair: ConversationPair, userId: number): boolean {
    return (
      pair.participantOneUserId === userId ||
      pair.participantTwoUserId === userId
    );
  }

  /** Criterio 12: solo los participantes leen o escriben en la conversación. */
  static assertParticipant(pair: ConversationPair, userId: number): void {
    if (!ChatRulesPolicy.isParticipant(pair, userId)) {
      throw new ApplicationException(
        ErrorCase.FORBIDDEN,
        'Solo los participantes de la conversación pueden ver o enviar sus mensajes',
      );
    }
  }

  /** El otro participante de la conversación. */
  static otherParticipant(pair: ConversationPair, userId: number): number {
    return pair.participantOneUserId === userId
      ? pair.participantTwoUserId
      : pair.participantOneUserId;
  }

  /**
   * Criterio 13: no se envían mensajes vacíos ni solo con espacios. Devuelve
   * el texto sin espacios al inicio y al final; también limita el largo.
   */
  static normalizeContent(content: unknown): string {
    const text = typeof content === 'string' ? content.trim() : '';
    if (!text) {
      throw new ApplicationException(
        ErrorCase.INVALID_OPERATION,
        'No se puede enviar un mensaje vacío',
      );
    }
    if (text.length > ChatRulesPolicy.MAX_MESSAGE_LENGTH) {
      throw new ApplicationException(
        ErrorCase.INVALID_OPERATION,
        `El mensaje no puede superar ${ChatRulesPolicy.MAX_MESSAGE_LENGTH} caracteres`,
      );
    }
    return text;
  }
}
