import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { runWithRequestToken } from './request-token.context';
import { SecurityProfilePhotoClient } from './security-profile-photo.client';

describe('SecurityProfilePhotoClient', () => {
  const originalFetch = global.fetch;
  const config = new ConfigService({ MS_SECURITY: 'http://ms-security:8181/' });

  beforeEach(() => {
    jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
  });

  afterEach(() => {
    global.fetch = originalFetch;
    jest.restoreAllMocks();
  });

  const mockFetch = (impl: () => Promise<unknown>) => {
    const fetchMock = jest.fn().mockImplementation(impl);
    global.fetch = fetchMock as unknown as typeof fetch;
    return fetchMock;
  };

  it('consulta las fotos con el token de la petición y devuelve un mapa por usuario', async () => {
    const fetchMock = mockFetch(() =>
      Promise.resolve({
        ok: true,
        json: () =>
          Promise.resolve([
            { userId: 3, photoUrl: '/api/profile/photos/a.png' },
            { userId: 4, photoUrl: 'https://lh3.googleusercontent.com/a/x' },
            { userId: 5, photoUrl: '' },
            { userId: 'x', photoUrl: '/api/profile/photos/b.png' },
          ]),
      }),
    );
    const client = new SecurityProfilePhotoClient(config);

    const photos = await runWithRequestToken('token-123', () =>
      client.findPhotoUrls([3, 4, 5, 3]),
    );

    expect(photos).toEqual(
      new Map([
        [3, '/api/profile/photos/a.png'],
        [4, 'https://lh3.googleusercontent.com/a/x'],
      ]),
    );
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('http://ms-security:8181/api/internal/profiles/photos');
    expect(init.method).toBe('POST');
    expect(init.headers).toMatchObject({ Authorization: 'Bearer token-123' });
    expect(JSON.parse(init.body as string)).toEqual({ userIds: [3, 4, 5] });
    expect(init.signal).toBeInstanceOf(AbortSignal);
  });

  it('devuelve un mapa vacío si ms_security responde con error HTTP', async () => {
    mockFetch(() => Promise.resolve({ ok: false, status: 500 }));
    const client = new SecurityProfilePhotoClient(config, () => 'token');

    await expect(client.findPhotoUrls([1])).resolves.toEqual(new Map());
  });

  it('devuelve un mapa vacío si se agota el tiempo o ms_security está caído', async () => {
    mockFetch(() =>
      Promise.reject(new DOMException('timeout', 'TimeoutError')),
    );
    const client = new SecurityProfilePhotoClient(config, () => 'token');

    await expect(client.findPhotoUrls([1])).resolves.toEqual(new Map());
  });

  it('devuelve un mapa vacío si la respuesta no es una lista', async () => {
    mockFetch(() =>
      Promise.resolve({ ok: true, json: () => Promise.resolve({ x: 1 }) }),
    );
    const client = new SecurityProfilePhotoClient(config, () => 'token');

    await expect(client.findPhotoUrls([1])).resolves.toEqual(new Map());
  });

  it('sin token no llama a ms_security y devuelve un mapa vacío', async () => {
    const fetchMock = mockFetch(() => Promise.resolve({ ok: true }));
    const client = new SecurityProfilePhotoClient(config, () => null);

    await expect(client.findPhotoUrls([1])).resolves.toEqual(new Map());
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('con la lista vacía no llama a ms_security', async () => {
    const fetchMock = mockFetch(() => Promise.resolve({ ok: true }));
    const client = new SecurityProfilePhotoClient(config, () => 'token');

    await expect(client.findPhotoUrls([])).resolves.toEqual(new Map());
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
