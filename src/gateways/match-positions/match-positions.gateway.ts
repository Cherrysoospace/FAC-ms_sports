import { Logger } from '@nestjs/common';
import {
  ConnectedSocket,
  MessageBody,
  OnGatewayConnection,
  OnGatewayDisconnect,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import { Server, Socket } from 'socket.io';
import { corsOrigins } from '../../common/config/cors-origins';
import { BoardResponseDto } from '../../match-positions/dto/board-response.dto';
import { SocketAuthenticator } from '../shared/socket-authenticator';

// Permiso exigido: el mismo que ver la pizarra por HTTP
const BOARD_PERMISSION = {
  url: '/gestion-deportiva/match-positions',
  method: 'GET',
};

export const matchRoom = (matchId: number): string => `match:${matchId}`;

interface MatchPayload {
  matchId?: unknown;
}

type AckResult = { ok: true } | { ok: false; message: string };

/** Pizarra en vivo: emite `board_updated` a la sala del partido. */
@WebSocketGateway({
  namespace: 'match-positions',
  cors: { origin: corsOrigins() },
})
export class MatchPositionsGateway
  implements OnGatewayConnection, OnGatewayDisconnect
{
  private readonly logger = new Logger(MatchPositionsGateway.name);

  @WebSocketServer()
  server?: Server;

  constructor(private readonly authenticator: SocketAuthenticator) {}

  async handleConnection(client: Socket): Promise<void> {
    const allowed = await this.authenticator.authenticate(
      client,
      BOARD_PERMISSION,
    );
    if (!allowed) {
      client.emit('auth_error', {
        message: 'No autorizado para ver la pizarra',
      });
      client.disconnect(true);
      return;
    }
    this.logger.log(`Cliente conectado: ${client.id}`);
  }

  handleDisconnect(client: Socket): void {
    this.logger.log(`Cliente desconectado: ${client.id}`);
  }

  @SubscribeMessage('join_match')
  async joinMatch(
    @ConnectedSocket() client: Socket,
    @MessageBody() body: MatchPayload,
  ): Promise<AckResult> {
    const matchId = this.parseMatchId(body);
    if (matchId === null) return this.invalidMatch();
    await client.join(matchRoom(matchId));
    return { ok: true };
  }

  @SubscribeMessage('leave_match')
  async leaveMatch(
    @ConnectedSocket() client: Socket,
    @MessageBody() body: MatchPayload,
  ): Promise<AckResult> {
    const matchId = this.parseMatchId(body);
    if (matchId === null) return this.invalidMatch();
    await client.leave(matchRoom(matchId));
    return { ok: true };
  }

  /** Publica la pizarra completa a quienes siguen el partido. */
  broadcastBoard(matchId: number, board: BoardResponseDto): void {
    this.server?.to(matchRoom(matchId)).emit('board_updated', board);
  }

  private parseMatchId(body: MatchPayload | undefined): number | null {
    const id = body?.matchId;
    return typeof id === 'number' && Number.isInteger(id) && id > 0 ? id : null;
  }

  private invalidMatch(): AckResult {
    return { ok: false, message: 'matchId debe ser un entero positivo' };
  }
}
