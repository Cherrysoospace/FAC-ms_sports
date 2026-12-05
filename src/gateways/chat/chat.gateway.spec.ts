import type { Socket } from 'socket.io';
import { ApplicationException, ErrorCase } from '../../common/exceptions';
import type { ConversationsService } from '../../chat/conversations.service';
import type { MessagesService } from '../../chat/messages.service';
import type { SocketAuthenticator } from '../shared/socket-authenticator';
import { ChatGateway } from './chat.gateway';
import { PresenceTracker } from './presence-tracker';
import { SocketChatEventsPublisher } from './socket-chat-events.publisher';

function fakeClient(id: string, userId?: number) {
  return {
    id,
    data: {} as { user?: { id: number; email: string | null } },
    emit: jest.fn(),
    disconnect: jest.fn(),
    join: jest.fn().mockResolvedValue(undefined),
    userId,
  };
}

describe('ChatGateway', () => {
  let authenticate: jest.Mock;
  let messages: { send: jest.Mock; markRead: jest.Mock };
  let conversations: { findContactUserIds: jest.Mock };
  let presence: PresenceTracker;
  let publisher: SocketChatEventsPublisher;
  let presenceChanged: jest.SpyInstance;
  let gateway: ChatGateway;

  beforeEach(() => {
    // El autenticador real deja el usuario en client.data.user
    authenticate = jest.fn(async (client: ReturnType<typeof fakeClient>) => {
      if (client.userId === undefined) return false;
      client.data.user = { id: client.userId, email: null };
      return true;
    });
    messages = { send: jest.fn(), markRead: jest.fn() };
    conversations = { findContactUserIds: jest.fn().mockResolvedValue([20]) };
    presence = new PresenceTracker();
    publisher = new SocketChatEventsPublisher();
    presenceChanged = jest.spyOn(publisher, 'presenceChanged');
    gateway = new ChatGateway(
      { authenticate } as unknown as SocketAuthenticator,
      messages as unknown as MessagesService,
      conversations as unknown as ConversationsService,
      presence,
      publisher,
    );
  });

  const connect = async (client: ReturnType<typeof fakeClient>) =>
    gateway.handleConnection(client as unknown as Socket);

  it('sin permiso: emite auth_error y desconecta', async () => {
    const client = fakeClient('s0');
    await connect(client);
    expect(client.emit).toHaveBeenCalledWith('auth_error', {
      message: 'No autorizado para usar el chat',
    });
    expect(client.disconnect).toHaveBeenCalledWith(true);
    expect(client.join).not.toHaveBeenCalled();
  });

  it('pide el permiso de GET /me/conversations y une a la sala del usuario', async () => {
    const client = fakeClient('s1', 10);
    await connect(client);
    expect(authenticate).toHaveBeenCalledWith(client, {
      url: '/gestion-deportiva/me/conversations',
      method: 'GET',
    });
    expect(client.join).toHaveBeenCalledWith('user:10');
    expect(client.disconnect).not.toHaveBeenCalled();
  });

  it('presencia con dos pestañas: solo cambia al abrir la primera y cerrar la última', async () => {
    const tab1 = fakeClient('s1', 10);
    const tab2 = fakeClient('s2', 10);
    await connect(tab1);
    await connect(tab2);
    expect(presenceChanged).toHaveBeenCalledTimes(1);
    expect(presenceChanged).toHaveBeenLastCalledWith({
      userId: 10,
      online: true,
      notifyUserIds: [20],
    });

    await gateway.handleDisconnect(tab1 as unknown as Socket);
    expect(presenceChanged).toHaveBeenCalledTimes(1);
    expect(presence.isOnline(10)).toBe(true);

    await gateway.handleDisconnect(tab2 as unknown as Socket);
    expect(presenceChanged).toHaveBeenCalledTimes(2);
    expect(presenceChanged).toHaveBeenLastCalledWith({
      userId: 10,
      online: false,
      notifyUserIds: [20],
    });
  });

  it('desconexión de un socket rechazado no toca la presencia', async () => {
    const client = fakeClient('s0');
    await gateway.handleDisconnect(client as unknown as Socket);
    expect(presenceChanged).not.toHaveBeenCalled();
  });

  describe('send_message', () => {
    it('ack de éxito con el mensaje y recipientOnline', async () => {
      const client = fakeClient('s1', 10);
      await connect(client);
      const message = { id: 1, content: 'Hola' };
      messages.send.mockResolvedValue({ message, recipientOnline: false });
      const ack = await gateway.sendMessage(client as unknown as Socket, {
        conversationId: 4,
        content: 'Hola',
      });
      expect(messages.send).toHaveBeenCalledWith(
        { id: 10, email: null },
        4,
        'Hola',
      );
      expect(ack).toEqual({ ok: true, data: message, recipientOnline: false });
    });

    it('ack con el mensaje de error de la política', async () => {
      const client = fakeClient('s1', 10);
      await connect(client);
      messages.send.mockRejectedValue(
        new ApplicationException(
          ErrorCase.INVALID_OPERATION,
          'No se puede enviar un mensaje vacío',
        ),
      );
      await expect(
        gateway.sendMessage(client as unknown as Socket, {
          conversationId: 4,
          content: ' ',
        }),
      ).resolves.toEqual({
        ok: false,
        message: 'No se puede enviar un mensaje vacío',
      });
    });

    it('error no previsto: mensaje genérico', async () => {
      const client = fakeClient('s1', 10);
      await connect(client);
      messages.send.mockRejectedValue(new Error('ER_LOCK'));
      await expect(
        gateway.sendMessage(client as unknown as Socket, {
          conversationId: 4,
          content: 'x',
        }),
      ).resolves.toEqual({
        ok: false,
        message: 'No se pudo procesar la solicitud del chat',
      });
    });

    it.each([{}, { conversationId: '4' }, { conversationId: 0 }, undefined])(
      'conversationId inválido (%p) no llama al servicio',
      async (body) => {
        const client = fakeClient('s1', 10);
        const ack = await gateway.sendMessage(
          client as unknown as Socket,
          body as never,
        );
        expect(ack).toEqual({ ok: false, message: expect.any(String) });
        expect(messages.send).not.toHaveBeenCalled();
      },
    );
  });

  it('mark_read delega y devuelve el recibo', async () => {
    const client = fakeClient('s1', 10);
    await connect(client);
    const receipt = {
      conversationId: 4,
      readerUserId: 10,
      readAt: 'x',
      updatedCount: 1,
    };
    messages.markRead.mockResolvedValue(receipt);
    await expect(
      gateway.markRead(client as unknown as Socket, { conversationId: 4 }),
    ).resolves.toEqual({ ok: true, data: receipt });
  });

  it('messages_read llega al otro participante por el publicador', () => {
    const emit = jest.fn();
    gateway.afterInit({ to: jest.fn().mockReturnValue({ emit }) } as never);
    publisher.messagesRead({
      conversationId: 4,
      readerUserId: 20,
      readAt: 'x',
      notifyUserIds: [10, 20],
    });
    expect(emit).toHaveBeenCalledWith('messages_read', {
      conversationId: 4,
      readerUserId: 20,
      readAt: 'x',
    });
  });

  it('get_presence solo informa de sus contactos', async () => {
    const me = fakeClient('s1', 10);
    const other = fakeClient('s2', 20);
    conversations.findContactUserIds.mockResolvedValue([20]);
    await connect(me);
    await connect(other);
    await expect(
      gateway.getPresence(me as unknown as Socket, { userIds: [20, 30, 'x'] }),
    ).resolves.toEqual({ ok: true, data: [{ userId: 20, online: true }] });
  });
});
