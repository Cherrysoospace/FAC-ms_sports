import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { IProfilePhotoLookupPort } from '../common/contracts';
import { getCurrentRequestToken } from './request-token.context';

// Las fotos son decorativas: si ms_security tarda, el chat sigue con iniciales
const TIMEOUT_MS = 2000;

interface UserPhotoResponse {
  userId: unknown;
  photoUrl: unknown;
}

/**
 * Adaptador de PROFILE_PHOTO_LOOKUP_PORT: POST /api/internal/profiles/photos de
 * ms_security con el token de la petición actual. Nunca lanza: ante cualquier
 * falla registra un warning y devuelve un mapa vacío.
 */
@Injectable()
export class SecurityProfilePhotoClient implements IProfilePhotoLookupPort {
  private readonly logger = new Logger(SecurityProfilePhotoClient.name);
  private readonly endpoint: string;

  constructor(
    config: ConfigService,
    private readonly getToken: () => string | null = getCurrentRequestToken,
  ) {
    const base = config.getOrThrow<string>('MS_SECURITY').replace(/\/+$/, '');
    this.endpoint = `${base}/api/internal/profiles/photos`;
  }

  async findPhotoUrls(
    userIds: readonly number[],
  ): Promise<Map<number, string>> {
    const ids = [...new Set(userIds)];
    if (ids.length === 0) return new Map();

    const token = this.getToken()?.trim();
    if (!token) {
      this.logger.warn('Sin token en contexto: el chat se muestra sin fotos');
      return new Map();
    }

    try {
      const response = await fetch(this.endpoint, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ userIds: ids }),
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      if (!response.ok) {
        this.logger.warn(
          `ms_security respondió ${response.status} al consultar fotos de perfil`,
        );
        return new Map();
      }
      return this.toPhotoMap(await response.json());
    } catch (cause) {
      this.logger.warn(
        `No se pudieron consultar las fotos de perfil en ${this.endpoint}: ${
          cause instanceof Error ? cause.message : String(cause)
        }`,
      );
      return new Map();
    }
  }

  private toPhotoMap(body: unknown): Map<number, string> {
    const photos = new Map<number, string>();
    if (!Array.isArray(body)) {
      this.logger.warn(
        'Respuesta inesperada de ms_security al consultar fotos',
      );
      return photos;
    }
    for (const item of body as UserPhotoResponse[]) {
      if (
        typeof item?.userId === 'number' &&
        typeof item.photoUrl === 'string' &&
        item.photoUrl.trim()
      ) {
        photos.set(item.userId, item.photoUrl);
      }
    }
    return photos;
  }
}
