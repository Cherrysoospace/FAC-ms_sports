import { ChatParticipantType } from '../../common/contracts';
import type { ChatParticipant } from '../../common/contracts';
import {
  ApplicationException,
  BusinessRuleException,
  ErrorCase,
} from '../../common/exceptions';
import { ChatRulesPolicy } from './chat-rules.policy';
import { matchesConversationSearch } from './conversation-search.filter';

const participant = (
  overrides: Partial<ChatParticipant> = {},
): ChatParticipant => ({
  userId: 7,
  fullName: 'Dairo Moreno',
  email: 'dairo@correo.com',
  type: ChatParticipantType.FAN_AND_PLAYER,
  active: true,
  photoUrl: null,
  ...overrides,
});

const errorOf = (fn: () => unknown): ApplicationException => {
  try {
    fn();
  } catch (error) {
    return error as ApplicationException;
  }
  throw new Error('Se esperaba una excepción');
};

describe('ChatRulesPolicy', () => {
  describe('criterio 1: usuario registrado', () => {
    it('acepta hincha, jugador o ambos', () => {
      for (const type of Object.values(ChatParticipantType)) {
        expect(() =>
          ChatRulesPolicy.assertRegisteredUser(participant({ type })),
        ).not.toThrow();
      }
    });

    it('sin perfil pide completarlo (409)', () => {
      const error = errorOf(() => ChatRulesPolicy.assertRegisteredUser(null));
      expect(error).toBeInstanceOf(BusinessRuleException);
      expect(error.message).toBe(
        'Para usar el chat debes completar tu perfil de hincha o de jugador',
      );
    });

    it('con el perfil desactivado tampoco puede usarlo', () => {
      expect(() =>
        ChatRulesPolicy.assertRegisteredUser(participant({ active: false })),
      ).toThrow(BusinessRuleException);
    });
  });

  describe('criterio 4: destinatario registrado', () => {
    it('correo que no es de hincha ni jugador → 404 con el correo', () => {
      const error = errorOf(() =>
        ChatRulesPolicy.assertRegisteredRecipient(null, 'x@correo.com'),
      );
      expect(error.errorCase).toBe(ErrorCase.NOT_FOUND);
      expect(error.message).toBe(
        'El correo x@correo.com no pertenece a un hincha ni a un jugador registrado en la plataforma',
      );
    });

    it('acepta un jugador activo', () => {
      expect(() =>
        ChatRulesPolicy.assertRegisteredRecipient(
          participant({ type: ChatParticipantType.PLAYER }),
          'dairo@correo.com',
        ),
      ).not.toThrow();
    });
  });

  describe('criterios 6 y 14: dos participantes distintos', () => {
    it('no permite conversar consigo mismo', () => {
      const error = errorOf(() => ChatRulesPolicy.pairOf(3, 3));
      expect(error.errorCase).toBe(ErrorCase.INVALID_OPERATION);
      expect(error.message).toBe(
        'No puedes iniciar una conversación contigo mismo',
      );
    });

    it('ordena el par para que sea único sin importar quién inicia', () => {
      expect(ChatRulesPolicy.pairOf(9, 4)).toEqual({
        participantOneUserId: 4,
        participantTwoUserId: 9,
      });
      expect(ChatRulesPolicy.pairOf(4, 9)).toEqual(
        ChatRulesPolicy.pairOf(9, 4),
      );
    });

    it('otherParticipant devuelve al otro', () => {
      const pair = ChatRulesPolicy.pairOf(4, 9);
      expect(ChatRulesPolicy.otherParticipant(pair, 4)).toBe(9);
      expect(ChatRulesPolicy.otherParticipant(pair, 9)).toBe(4);
    });
  });

  describe('criterio 12: solo participantes', () => {
    const pair = { participantOneUserId: 1, participantTwoUserId: 2 };

    it('los participantes pasan', () => {
      expect(() => ChatRulesPolicy.assertParticipant(pair, 1)).not.toThrow();
      expect(() => ChatRulesPolicy.assertParticipant(pair, 2)).not.toThrow();
    });

    it('un tercero recibe 403', () => {
      const error = errorOf(() => ChatRulesPolicy.assertParticipant(pair, 3));
      expect(error.errorCase).toBe(ErrorCase.FORBIDDEN);
    });
  });

  describe('criterio 13: mensajes no vacíos', () => {
    it.each(['', '   ', '\n\t', undefined, null, 5])(
      'rechaza %p',
      (content) => {
        const error = errorOf(() => ChatRulesPolicy.normalizeContent(content));
        expect(error.errorCase).toBe(ErrorCase.INVALID_OPERATION);
        expect(error.message).toBe('No se puede enviar un mensaje vacío');
      },
    );

    it('quita los espacios de los extremos', () => {
      expect(ChatRulesPolicy.normalizeContent('  Hola  ')).toBe('Hola');
    });

    it('limita el largo', () => {
      expect(() =>
        ChatRulesPolicy.normalizeContent('a'.repeat(1000)),
      ).not.toThrow();
      const error = errorOf(() =>
        ChatRulesPolicy.normalizeContent('a'.repeat(1001)),
      );
      expect(error.message).toBe('El mensaje no puede superar 1000 caracteres');
    });
  });
});

describe('matchesConversationSearch', () => {
  it('sin texto coincide siempre', () => {
    expect(matchesConversationSearch(undefined, '')).toBe(true);
  });

  it('coincide por nombre sin tildes ni mayúsculas o por correo', () => {
    const p = participant({ fullName: 'Andrés Pérez', email: 'andres@x.com' });
    expect(matchesConversationSearch(p, 'perez')).toBe(true);
    expect(matchesConversationSearch(p, 'ANDRES@')).toBe(true);
    expect(matchesConversationSearch(p, 'laura')).toBe(false);
  });
});
