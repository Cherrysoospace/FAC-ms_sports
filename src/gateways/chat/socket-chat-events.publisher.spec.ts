import { SocketChatEventsPublisher } from './socket-chat-events.publisher';

describe('SocketChatEventsPublisher', () => {
  it('sin namespace adjunto no emite ni falla', () => {
    const publisher = new SocketChatEventsPublisher();
    expect(() =>
      publisher.presenceChanged({
        userId: 1,
        online: true,
        notifyUserIds: [2],
      }),
    ).not.toThrow();
  });

  it('emite a la sala de cada usuario, sin repetir', () => {
    const emit = jest.fn();
    const to = jest.fn().mockReturnValue({ emit });
    const publisher = new SocketChatEventsPublisher();
    publisher.attach({ to });
    const message = {
      id: 1,
      conversationId: 4,
      senderUserId: 10,
      content: 'Hola',
      sentAt: '2026-12-05T15:30:00.000Z',
      readAt: null,
    };
    publisher.messageSent({ participantUserIds: [10, 20, 10], message });
    expect(to).toHaveBeenCalledWith(['user:10', 'user:20']);
    expect(emit).toHaveBeenCalledWith('message_received', message);
  });

  it('messages_read y presence_changed con su carga', () => {
    const emit = jest.fn();
    const to = jest.fn().mockReturnValue({ emit });
    const publisher = new SocketChatEventsPublisher();
    publisher.attach({ to });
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
    publisher.presenceChanged({
      userId: 20,
      online: false,
      notifyUserIds: [10],
    });
    expect(to).toHaveBeenLastCalledWith(['user:10']);
    expect(emit).toHaveBeenLastCalledWith('presence_changed', {
      userId: 20,
      online: false,
    });
  });

  it('sin destinatarios no emite', () => {
    const to = jest.fn();
    const publisher = new SocketChatEventsPublisher();
    publisher.attach({ to });
    publisher.presenceChanged({ userId: 1, online: true, notifyUserIds: [] });
    expect(to).not.toHaveBeenCalled();
  });
});
