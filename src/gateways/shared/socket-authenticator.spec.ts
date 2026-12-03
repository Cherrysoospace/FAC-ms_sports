import { ServiceUnavailableException } from '@nestjs/common';
import type { Socket } from 'socket.io';
import { PermissionValidationClient } from '../../security/permission-validation.client';
import { SocketAuthenticator } from './socket-authenticator';

const TOKEN = `h.${Buffer.from(JSON.stringify({ sub: '3', email: 'a@uc.edu.co' })).toString('base64url')}.f`;
const PERMISSION = { url: '/gestion-deportiva/match-positions', method: 'GET' };

function socketWith(auth: object, headers: object = {}): Socket {
  return {
    id: 's1',
    data: {},
    handshake: { auth, headers },
  } as unknown as Socket;
}

describe('SocketAuthenticator', () => {
  let isAllowed: jest.Mock;
  let authenticator: SocketAuthenticator;

  beforeEach(() => {
    isAllowed = jest.fn().mockResolvedValue(true);
    authenticator = new SocketAuthenticator({
      isAllowed,
    } as unknown as PermissionValidationClient);
  });

  it('acepta el token de handshake.auth y guarda usuario y token', async () => {
    const client = socketWith({ token: TOKEN });
    await expect(authenticator.authenticate(client, PERMISSION)).resolves.toBe(
      true,
    );
    expect(isAllowed).toHaveBeenCalledWith(TOKEN, PERMISSION.url, 'GET');
    expect(client.data.user).toEqual({ id: 3, email: 'a@uc.edu.co' });
    expect(client.data.token).toBe(TOKEN);
  });

  it('acepta el header Authorization Bearer como respaldo', async () => {
    const client = socketWith({}, { authorization: `Bearer ${TOKEN}` });
    await expect(authenticator.authenticate(client, PERMISSION)).resolves.toBe(
      true,
    );
    expect(isAllowed).toHaveBeenCalledWith(TOKEN, PERMISSION.url, 'GET');
  });

  it('sin token devuelve false sin consultar ms_security', async () => {
    await expect(
      authenticator.authenticate(socketWith({}), PERMISSION),
    ).resolves.toBe(false);
    expect(isAllowed).not.toHaveBeenCalled();
  });

  it('sin permiso devuelve false y no guarda usuario', async () => {
    isAllowed.mockResolvedValue(false);
    const client = socketWith({ token: TOKEN });
    await expect(authenticator.authenticate(client, PERMISSION)).resolves.toBe(
      false,
    );
    expect(client.data.user).toBeUndefined();
  });

  it('si ms_security falla devuelve false', async () => {
    isAllowed.mockRejectedValue(new ServiceUnavailableException());
    await expect(
      authenticator.authenticate(socketWith({ token: TOKEN }), PERMISSION),
    ).resolves.toBe(false);
  });
});
