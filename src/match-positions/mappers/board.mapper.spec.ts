import { Match } from '../../matches/entities/match.entity';
import { MatchStatus } from '../../matches/enums/match-status.enum';
import { BoardMapper } from './board.mapper';

describe('BoardMapper.toResponseDto', () => {
  const match = {
    id: 5,
    status: MatchStatus.IN_PROGRESS,
    homeTeam: { id: 1, name: 'Local' },
    awayTeam: { id: 2, name: 'Visita' },
    ball: { id: 9, brand: 'Marca', model: 'Modelo' },
    phase: { tournament: { sport: { id: 3, name: 'Baloncesto' } } },
  } as unknown as Match;

  it('toma el deporte del torneo del partido', () => {
    const dto = BoardMapper.toResponseDto(match, [], []);
    expect(dto.sport).toEqual({ id: 3, name: 'Baloncesto' });
  });
});
