import { Injectable } from '@nestjs/common';
import type { IChatPresencePort } from '../../common/contracts';

/**
 * Presencia del chat ("En línea"): cuántos sockets tiene conectados cada
 * usuario (puede abrir varias pestañas). En memoria: sirve para una sola
 * instancia de ms-sports. Solo cambia si cambia cómo se decide "en línea".
 */
@Injectable()
export class PresenceTracker implements IChatPresencePort {
  private readonly sockets = new Map<number, number>();

  /** Suma un socket; true si es el primero (el usuario pasa a en línea). */
  connect(userId: number): boolean {
    const count = (this.sockets.get(userId) ?? 0) + 1;
    this.sockets.set(userId, count);
    return count === 1;
  }

  /** Resta un socket; true si era el último (el usuario pasa a desconectado). */
  disconnect(userId: number): boolean {
    const count = this.sockets.get(userId) ?? 0;
    if (count <= 1) {
      this.sockets.delete(userId);
      return count === 1;
    }
    this.sockets.set(userId, count - 1);
    return false;
  }

  isOnline(userId: number): boolean {
    return this.sockets.has(userId);
  }
}
