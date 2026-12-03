import { Injectable, Logger } from '@nestjs/common';
import type { Socket } from 'socket.io';
import { PermissionValidationClient } from '../../security/permission-validation.client';
import {
  extractBearerToken,
  readUserFromToken,
} from '../../security/request-credentials';

export interface SocketPermission {
  // Misma ruta (con prefijo global) y método con que se registra el permiso HTTP
  url: string;
  method: string;
}

/**
 * Autentica el handshake de un socket contra ms_security.
 * Pensado para reutilizarse en otros namespaces (p. ej. /chat).
 */
@Injectable()
export class SocketAuthenticator {
  private readonly logger = new Logger(SocketAuthenticator.name);

  constructor(
    private readonly permissionValidationClient: PermissionValidationClient,
  ) {}

  /** true si el token es válido y tiene el permiso; deja `data.user` y `data.token`. */
  async authenticate(
    client: Socket,
    permission: SocketPermission,
  ): Promise<boolean> {
    const token = this.extractToken(client);
    if (!token) return false;

    try {
      const allowed = await this.permissionValidationClient.isAllowed(
        token,
        permission.url,
        permission.method,
      );
      if (!allowed) return false;
    } catch (error) {
      this.logger.warn(
        `No se pudo validar el socket ${client.id}: ${error instanceof Error ? error.message : String(error)}`,
      );
      return false;
    }

    client.data.user = readUserFromToken(token) ?? undefined;
    client.data.token = token;
    return true;
  }

  // auth.token del handshake; respaldo: encabezado Authorization: Bearer
  private extractToken(client: Socket): string | null {
    const authToken: unknown = client.handshake?.auth?.token;
    if (typeof authToken === 'string' && authToken.trim()) {
      return authToken.trim();
    }
    return extractBearerToken(client.handshake?.headers?.authorization);
  }
}
