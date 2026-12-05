import { HttpException } from '@nestjs/common';
import { ApplicationException } from '../../common/exceptions';

/** Respuesta (ack) de los eventos del socket /chat. */
export type ChatAck<T = undefined> =
  | ({ ok: true; data?: T } & Record<string, unknown>)
  | { ok: false; message: string };

/**
 * Traduce un error a ack con el MISMO mensaje que daría la ruta HTTP. Los
 * errores no previstos no exponen detalles internos.
 */
export function toErrorAck(error: unknown): { ok: false; message: string } {
  if (error instanceof ApplicationException || error instanceof HttpException) {
    return { ok: false, message: error.message };
  }
  return { ok: false, message: 'No se pudo procesar la solicitud del chat' };
}

/** Entero positivo o null (los eventos del socket no pasan por ValidationPipe). */
export function positiveIntOrNull(value: unknown): number | null {
  return typeof value === 'number' && Number.isInteger(value) && value > 0
    ? value
    : null;
}
