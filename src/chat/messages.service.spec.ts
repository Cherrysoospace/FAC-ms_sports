import type {
  IChatEventsPublisher,
  IChatPresencePort,
} from '../common/contracts';
import { ErrorCase } from '../common/exceptions';
import type { ConversationsService } from './conversations.service';
import { Conversation } from './entities/conversation.entity';
import { Message } from './entities/message.entity';
import { ChatMapper } from './mappers/chat.mapper';
import { MessagesService } from './messages.service';
import type { MessagesRepository } from './repositories/messages.repository';

const ME = { id: 10, email: 'yo@correo.com' };
const CONVERSATION = Object.assign(new Conversation(), {
  id: 4,
  participantOneUserId: 10,
  participantTwoUserId: 20,
});

describe('MessagesService', () => {
  let repository: {
    saveInConversation: jest.Mock;
    findPage: jest.Mock;
    markReceivedAsRead: jest.Mock;
  };
  let conversations: { getParticipantConversationOrFail: jest.Mock };
  let events: {
    messageSent: jest.Mock;
    messagesRead: jest.Mock;
    presenceChanged: jest.Mock;
  };
  let presence: { isOnline: jest.Mock };
  let service: MessagesService;

  beforeEach(() => {
    repository = {
      saveInConversation: jest.fn(async (message: Message) =>
        Object.assign(message, {
          id: 77,
          sentAt: new Date('2026-12-05T15:30:00.000Z'),
        }),
      ),
      findPage: jest.fn().mockResolvedValue([]),
      markReceivedAsRead: jest.fn().mockResolvedValue(2),
    };
    conversations = {
      getParticipantConversationOrFail: jest
        .fn()
        .mockResolvedValue(CONVERSATION),
    };
    events = {
      messageSent: jest.fn(),
      messagesRead: jest.fn(),
      presenceChanged: jest.fn(),
    };
    presence = { isOnline: jest.fn().mockReturnValue(true) };
    service = new MessagesService(
      repository as unknown as MessagesRepository,
      conversations as unknown as ConversationsService,
      events as unknown as IChatEventsPublisher,
      presence as unknown as IChatPresencePort,
      new ChatMapper(),
    );
  });

  describe('send', () => {
    it('guarda el texto sin espacios y lo publica a los dos (criterios 8 y 9)', async () => {
      const result = await service.send(ME, 4, '  Hola Dairo  ');
      const saved = repository.saveInConversation.mock.calls[0][0] as Message;
      expect(saved).toMatchObject({
        conversationId: 4,
        senderUserId: 10,
        content: 'Hola Dairo',
      });
      expect(result).toEqual({
        message: {
          id: 77,
          conversationId: 4,
          senderUserId: 10,
          content: 'Hola Dairo',
          sentAt: '2026-12-05T15:30:00.000Z',
          readAt: null,
        },
        recipientOnline: true,
      });
      expect(events.messageSent).toHaveBeenCalledWith({
        participantUserIds: [10, 20],
        message: result.message,
      });
      expect(presence.isOnline).toHaveBeenCalledWith(20);
    });

    it('destinatario desconectado: se guarda igual y avisa (criterio 5)', async () => {
      presence.isOnline.mockReturnValue(false);
      const result = await service.send(ME, 4, 'Hola');
      expect(repository.saveInConversation).toHaveBeenCalled();
      expect(result.recipientOnline).toBe(false);
    });

    it('mensaje vacío: 400 y no se guarda (criterio 13)', async () => {
      await expect(service.send(ME, 4, '   ')).rejects.toMatchObject({
        errorCase: ErrorCase.INVALID_OPERATION,
        message: 'No se puede enviar un mensaje vacío',
      });
      expect(repository.saveInConversation).not.toHaveBeenCalled();
    });

    it('si no es participante no guarda (criterio 12)', async () => {
      conversations.getParticipantConversationOrFail.mockRejectedValue(
        new Error('403'),
      );
      await expect(service.send(ME, 4, 'Hola')).rejects.toThrow('403');
      expect(repository.saveInConversation).not.toHaveBeenCalled();
    });

    it('si falla la publicación, la respuesta igual llega', async () => {
      events.messageSent.mockImplementation(() => {
        throw new Error('socket');
      });
      await expect(service.send(ME, 4, 'Hola')).resolves.toMatchObject({
        message: { id: 77 },
      });
    });
  });

  it('findHistory pagina con 50 por defecto (criterio 10)', async () => {
    await service.findHistory(ME, 4, { beforeId: 30 });
    expect(conversations.getParticipantConversationOrFail).toHaveBeenCalledWith(
      4,
      ME,
    );
    expect(repository.findPage).toHaveBeenCalledWith(4, {
      beforeId: 30,
      limit: 50,
    });
  });

  describe('markRead', () => {
    it('marca y avisa al otro participante (✓✓)', async () => {
      const result = await service.markRead(ME, 4);
      expect(repository.markReceivedAsRead).toHaveBeenCalledWith(
        4,
        10,
        expect.any(Date),
      );
      expect(result).toMatchObject({
        conversationId: 4,
        readerUserId: 10,
        updatedCount: 2,
      });
      expect(events.messagesRead).toHaveBeenCalledWith({
        conversationId: 4,
        readerUserId: 10,
        readAt: result.readAt,
        notifyUserIds: [20, 10],
      });
    });

    it('sin mensajes nuevos no emite', async () => {
      repository.markReceivedAsRead.mockResolvedValue(0);
      await service.markRead(ME, 4);
      expect(events.messagesRead).not.toHaveBeenCalled();
    });
  });
});
