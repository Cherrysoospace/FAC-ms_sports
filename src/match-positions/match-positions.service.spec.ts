import { MatchPositionsGateway } from '../gateways/match-positions/match-positions.gateway';
import { MatchStatus } from '../matches/enums/match-status.enum';
import { MatchesService } from '../matches/matches.service';
import { TeamPlayersService } from '../team-players/team-players.service';
import { BoardResponseDto } from './dto/board-response.dto';
import { MatchPositionsService } from './match-positions.service';
import { MatchPositionsRepository } from './repositories/match-positions.repository';

describe('MatchPositionsService.record (emisión por socket)', () => {
  const match = {
    id: 5,
    status: MatchStatus.IN_PROGRESS,
    homeTeam: { id: 1, name: 'Local' },
    awayTeam: { id: 2, name: 'Visita' },
    ball: { id: 9 },
    phase: { tournament: { sport: { id: 1, name: 'Fútbol' } } },
  };
  const board = { matchId: 5 } as unknown as BoardResponseDto;
  const dto = { matchId: 5, positions: [{ ball: true, x: 10, y: 20 }] };

  let saveSnapshot: jest.Mock;
  let broadcastBoard: jest.Mock;
  let service: MatchPositionsService;

  beforeEach(() => {
    saveSnapshot = jest.fn().mockResolvedValue(undefined);
    broadcastBoard = jest.fn();
    service = new MatchPositionsService(
      { saveSnapshot } as unknown as MatchPositionsRepository,
      {
        getMatchOrFail: jest.fn().mockResolvedValue(match),
      } as unknown as MatchesService,
      {
        findAll: jest.fn().mockResolvedValue([]),
      } as unknown as TeamPlayersService,
      { broadcastBoard } as unknown as MatchPositionsGateway,
    );
    jest.spyOn(service, 'board').mockResolvedValue(board);
  });

  it('tras guardar emite la pizarra del partido', async () => {
    const result = await service.record(dto as never);
    expect(broadcastBoard).toHaveBeenCalledWith(5, board);
    expect(result).toMatchObject({ matchId: 5, recorded: 1 });
  });

  it('si el guardado falla no emite', async () => {
    saveSnapshot.mockRejectedValue(new Error('db'));
    await expect(service.record(dto as never)).rejects.toThrow('db');
    expect(broadcastBoard).not.toHaveBeenCalled();
  });

  it('si la emisión falla, la petición igual responde', async () => {
    broadcastBoard.mockImplementation(() => {
      throw new Error('socket');
    });
    await expect(service.record(dto as never)).resolves.toMatchObject({
      recorded: 1,
    });
  });

  it('si construir la pizarra falla, la petición igual responde', async () => {
    jest.spyOn(service, 'board').mockRejectedValue(new Error('x'));
    await expect(service.record(dto as never)).resolves.toMatchObject({
      recorded: 1,
    });
    expect(broadcastBoard).not.toHaveBeenCalled();
  });
});
