import { IsString } from 'class-validator';

/**
 * POST /me/conversations/:id/messages (respaldo HTTP del evento `send_message`).
 * Vacío y largo máximo los valida ChatRulesPolicy (criterio 13), igual por
 * HTTP y por socket, para que el mensaje de error sea el mismo.
 */
export class SendMessageDto {
  @IsString({ message: 'El mensaje debe ser texto' })
  content!: string;
}
