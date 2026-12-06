import { ChatParticipantType } from '../common/contracts';
import type {
  ChatParticipant,
  IChatParticipantLookupPort,
} from '../common/contracts';
import { ErrorCase } from '../common/exceptions';
import { ConversationsService } from './conversations.service';
import { Conversation } from './entities/conversation.entity';
import { Message } from './entities/message.entity';
import { ChatMapper } from './mappers/chat.mapper';
import type { ConversationsRepository } from './repositories/conversations.repository';

const ME = { id: 10, email: 'yo@correo.com' };

const participant = (
  userId: number,
  overrides: Partial<ChatParticipant> = {},
): ChatParticipant => ({
  userId,
  fullName: `Usuario ${userId}`,
  email: `u${userId}@correo.com`,
  type: ChatParticipantType.FAN,
  active: true,
  photoUrl: null,
  ...overrides,
});

const conversation = (id: number, one: number, two: number): Conversation =>
  Object.assign(new Conversation(), {
    id,
    participantOneUserId: one,
    participantTwoUserId: two,
    createdAt: new Date('2026-12-05T10:00:00.000Z'),
    lastMessageAt: null,
  });

describe('ConversationsService', () => {
  let repository: jest.Mocked<
    Pick<
      ConversationsRepository,
      | 'findById'
      | 'findByPair'
      | 'create'
      | 'findByUser'
      | 'findContactUserIds'
      | 'countUnreadByConversation'
      | 'findLastMessages'
    >
  >;
  let lookup: jest.Mocked<IChatParticipantLookupPort>;
  let service: ConversationsService;
  let known: Map<number, ChatParticipant>;

  beforeEach(() => {
    known = new Map([
      [ME.id, participant(ME.id)],
      [
        20,
        participant(20, {
          type: ChatParticipantType.PLAYER,
          photoUrl: '/api/profile/photos/veinte.png',
        }),
      ],
      [5, participant(5, { fullName: 'Andrés Pérez' })],
    ]);
    repository = {
      findById: jest.fn(),
      findByPair: jest.fn().mockResolvedValue(null),
      create: jest.fn(async (pair) =>
        conversation(99, pair.participantOneUserId, pair.participantTwoUserId),
      ),
      findByUser: jest.fn().mockResolvedValue([]),
      findContactUserIds: jest.fn().mockResolvedValue([]),
      countUnreadByConversation: jest.fn().mockResolvedValue(new Map()),
      findLastMessages: jest.fn().mockResolvedValue(new Map()),
    };
    lookup = {
      findByEmail: jest.fn(
        async (email: string) =>
          [...known.values()].find((p) => p.email === email) ?? null,
      ),
      findByUserIds: jest.fn(
        async (ids: readonly number[]) =>
          new Map(
            ids.filter((id) => known.has(id)).map((id) => [id, known.get(id)!]),
          ),
      ),
    };
    service = new ConversationsService(
      repository as unknown as ConversationsRepository,
      lookup,
      new ChatMapper(),
    );
  });

  describe('start', () => {
    it('crea la conversación con el par ordenado (criterios 3 y 6)', async () => {
      const result = await service.start(ME, {
        recipientEmail: 'u20@correo.com',
      });
      expect(repository.create).toHaveBeenCalledWith({
        participantOneUserId: 10,
        participantTwoUserId: 20,
      });
      expect(result).toMatchObject({
        id: 99,
        created: true,
        unreadCount: 0,
        lastMessage: null,
        participant: { userId: 20, typeLabel: 'Jugador', type: 'PLAYER' },
      });
    });

    it('si ya existe la continúa sin crear otra (criterio 7)', async () => {
      repository.findByPair.mockResolvedValue(conversation(7, 10, 20));
      const result = await service.start(ME, {
        recipientEmail: 'u20@correo.com',
      });
      expect(repository.create).not.toHaveBeenCalled();
      expect(result).toMatchObject({ id: 7, created: false });
    });

    it('destinatario que no es hincha ni jugador → 404 (criterio 4)', async () => {
      await expect(
        service.start(ME, { recipientEmail: 'nadie@correo.com' }),
      ).rejects.toMatchObject({ errorCase: ErrorCase.NOT_FOUND });
    });

    it('usuario sin perfil de hincha ni jugador → 409 (criterio 1)', async () => {
      known.delete(ME.id);
      await expect(
        service.start(ME, { recipientEmail: 'u20@correo.com' }),
      ).rejects.toMatchObject({
        message:
          'Para usar el chat debes completar tu perfil de hincha o de jugador',
      });
    });

    it('consigo mismo → 400', async () => {
      await expect(
        service.start(ME, { recipientEmail: 'u10@correo.com' }),
      ).rejects.toMatchObject({ errorCase: ErrorCase.INVALID_OPERATION });
    });

    it('si otro pedido creó el par a la vez, devuelve la guardada', async () => {
      repository.create.mockRejectedValue(new Error('ER_DUP_ENTRY'));
      repository.findByPair
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce(conversation(8, 10, 20));
      await expect(
        service.start(ME, { recipientEmail: 'u20@correo.com' }),
      ).resolves.toMatchObject({ id: 8 });
    });
  });

  it('previewRecipient incluye la conversación existente', async () => {
    repository.findByPair.mockResolvedValue(conversation(7, 10, 20));
    await expect(
      service.previewRecipient(ME, 'u20@correo.com'),
    ).resolves.toMatchObject({
      userId: 20,
      fullName: 'Usuario 20',
      typeLabel: 'Jugador',
      photoUrl: '/api/profile/photos/veinte.png',
      conversationId: 7,
    });
  });

  describe('findMine (criterio 11)', () => {
    beforeEach(() => {
      repository.findByUser.mockResolvedValue([
        conversation(1, 10, 20),
        conversation(2, 5, 10),
      ]);
      const last = Object.assign(new Message(), {
        id: 50,
        conversationId: 1,
        senderUserId: 20,
        content: 'Hola',
        sentAt: new Date('2026-12-05T12:00:00.000Z'),
        readAt: null,
      });
      repository.findLastMessages.mockResolvedValue(new Map([[1, last]]));
      repository.countUnreadByConversation.mockResolvedValue(new Map([[1, 3]]));
    });

    it('arma cada conversación con el otro, último mensaje y no leídos', async () => {
      const result = await service.findMine(ME, {});
      expect(result).toHaveLength(2);
      expect(result[0]).toMatchObject({
        id: 1,
        unreadCount: 3,
        participant: { userId: 20, photoUrl: '/api/profile/photos/veinte.png' },
        lastMessage: { content: 'Hola', sentAt: '2026-12-05T12:00:00.000Z' },
      });
      expect(result[1]).toMatchObject({
        id: 2,
        unreadCount: 0,
        lastMessage: null,
        // Sin foto la vista muestra las iniciales
        participant: { userId: 5, photoUrl: null },
      });
      expect(repository.countUnreadByConversation).toHaveBeenCalledWith(
        10,
        [1, 2],
      );
    });

    it('filtra por nombre del otro participante', async () => {
      const result = await service.findMine(ME, { search: 'perez' });
      expect(result.map((c) => c.id)).toEqual([2]);
    });
  });

  describe('getParticipantConversationOrFail', () => {
    it('404 si no existe', async () => {
      repository.findById.mockResolvedValue(null);
      await expect(
        service.getParticipantConversationOrFail(3, ME),
      ).rejects.toMatchObject({ message: 'Conversación con id 3 no existe' });
    });

    it('403 si no es participante (criterio 12)', async () => {
      repository.findById.mockResolvedValue(conversation(3, 5, 20));
      await expect(
        service.getParticipantConversationOrFail(3, ME),
      ).rejects.toMatchObject({ errorCase: ErrorCase.FORBIDDEN });
    });
  });
});
