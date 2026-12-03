import type { Server, Socket } from 'socket.io';
import { BoardResponseDto } from '../../match-positions/dto/board-response.dto';
import { SocketAuthenticator } from '../shared/socket-authenticator';
import { MatchPositionsGateway } from './match-positions.gateway';

function fakeClient() {
  return {
    id: 's1',
    emit: jest.fn(),
    disconnect: jest.fn(),
    join: jest.fn().mockResolvedValue(undefined),
    leave: jest.fn().mockResolvedValue(undefined),
  };
}

describe('MatchPositionsGateway', () => {
  let authenticate: jest.Mock;
  let gateway: MatchPositionsGateway;

  beforeEach(() => {
    authenticate = jest.fn();
    gateway = new MatchPositionsGateway({
      authenticate,
    } as unknown as SocketAuthenticator);
  });

  it('conexión no autorizada: emite auth_error y desconecta', async () => {
    authenticate.mockResolvedValue(false);
    const client = fakeClient();
    await gateway.handleConnection(client as unknown as Socket);
    expect(client.emit).toHaveBeenCalledWith('auth_error', {
      message: expect.any(String),
    });
    expect(client.disconnect).toHaveBeenCalledWith(true);
  });

  it('conexión autorizada: no desconecta', async () => {
    authenticate.mockResolvedValue(true);
    const client = fakeClient();
    await gateway.handleConnection(client as unknown as Socket);
    expect(authenticate).toHaveBeenCalledWith(client, {
      url: '/gestion-deportiva/match-positions',
      method: 'GET',
    });
    expect(client.disconnect).not.toHaveBeenCalled();
  });

  it.each([{}, { matchId: 'x' }, { matchId: 0 }, { matchId: 1.5 }, undefined])(
    'join_match inválido (%p): ok false y sin join',
    async (body) => {
      const client = fakeClient();
      const result = await gateway.joinMatch(
        client as unknown as Socket,
        body as never,
      );
      expect(result).toEqual({ ok: false, message: expect.any(String) });
      expect(client.join).not.toHaveBeenCalled();
    },
  );

  it('join_match válido entra a la sala match:<id>', async () => {
    const client = fakeClient();
    await expect(
      gateway.joinMatch(client as unknown as Socket, { matchId: 7 }),
    ).resolves.toEqual({ ok: true });
    expect(client.join).toHaveBeenCalledWith('match:7');
  });

  it('leave_match sale de la sala', async () => {
    const client = fakeClient();
    await expect(
      gateway.leaveMatch(client as unknown as Socket, { matchId: 7 }),
    ).resolves.toEqual({ ok: true });
    expect(client.leave).toHaveBeenCalledWith('match:7');
  });

  it('broadcastBoard emite board_updated a la sala del partido', () => {
    const emit = jest.fn();
    const to = jest.fn().mockReturnValue({ emit });
    gateway.server = { to } as unknown as Server;
    const board = { matchId: 7 } as unknown as BoardResponseDto;

    gateway.broadcastBoard(7, board);

    expect(to).toHaveBeenCalledWith('match:7');
    expect(emit).toHaveBeenCalledWith('board_updated', board);
  });

  it('broadcastBoard sin server no falla', () => {
    expect(() =>
      gateway.broadcastBoard(1, {} as BoardResponseDto),
    ).not.toThrow();
  });
});
