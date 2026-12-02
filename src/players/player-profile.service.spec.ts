import type { Repository } from 'typeorm';
import type { AuthenticatedUser } from '../security/authenticated-user';
import type { Player } from './entities/player.entity';
import type { PlayersRepository } from './repositories/players.repository';
import type { PlayersService } from './players.service';
import type { RegisterMyPlayerDto } from './dto/register-my-player.dto';
import { PlayerProfileService } from './player-profile.service';

const makePlayer = (overrides: Partial<Player> = {}) =>
  ({
    id: 7,
    securityUserId: 88,
    email: 'dayro@correo.com',
    fullName: 'Dayro Moreno',
    documentNumber: '1053245678',
    birthDate: '1985-09-16',
    active: true,
    ...overrides,
  }) as Player;

const registerDto = (
  overrides: Partial<RegisterMyPlayerDto> = {},
): RegisterMyPlayerDto => ({
  fullName: 'Dayro Moreno',
  documentNumber: '1053245678',
  birthDate: '1985-09-16',
  nationality: 'Colombia',
  position: 'DEL',
  heightCm: 178,
  ...overrides,
});

describe('PlayerProfileService', () => {
  let service: PlayerProfileService;
  const user: AuthenticatedUser = { id: 88, email: 'Dayro@Correo.com ' };
  const playerRepository = {
    save: jest.fn(async (player: Player) => Object.assign(player, { id: 7 })),
  };
  const playersRepository = {
    findBySecurityUserId: jest.fn(async (): Promise<Player | null> => null),
    findByEmailIgnoringCase: jest.fn(async (): Promise<Player | null> => null),
  };
  const playersService = {
    findOne: jest.fn(async (id: number) => ({ id })),
    assertDocumentAvailable: jest.fn(async () => undefined),
  };

  beforeEach(() => {
    jest.clearAllMocks();
    service = new PlayerProfileService(
      playerRepository as unknown as Repository<Player>,
      playersRepository as unknown as PlayersRepository,
      playersService as unknown as PlayersService,
    );
  });

  describe('registerMyProfile', () => {
    it('liga el jugador al usuario del JWT y usa su correo normalizado', async () => {
      await expect(
        service.registerMyProfile(user, registerDto()),
      ).resolves.toEqual({ id: 7 });

      expect(playerRepository.save).toHaveBeenCalledWith(
        expect.objectContaining({
          securityUserId: 88,
          email: 'dayro@correo.com',
          active: true,
        }),
      );
    });

    it('rechaza el registro si ni el DTO ni el JWT tienen correo', async () => {
      await expect(
        service.registerMyProfile({ id: 88, email: null }, registerDto()),
      ).rejects.toThrow('correo electrónico es obligatorio');
      expect(playerRepository.save).not.toHaveBeenCalled();
    });

    it('rechaza un segundo perfil de jugador para el mismo usuario', async () => {
      playersRepository.findBySecurityUserId.mockResolvedValueOnce(
        makePlayer(),
      );

      await expect(
        service.registerMyProfile(user, registerDto()),
      ).rejects.toThrow('Ya tienes un perfil de jugador registrado');
      expect(playerRepository.save).not.toHaveBeenCalled();
    });

    it('rechaza un correo que ya usa otro jugador', async () => {
      playersRepository.findByEmailIgnoringCase.mockResolvedValueOnce(
        makePlayer({ id: 9, securityUserId: 12 }),
      );

      await expect(
        service.registerMyProfile(user, registerDto({ email: 'otro@x.com' })),
      ).rejects.toThrow('Ya existe un jugador registrado con el correo');
      expect(playerRepository.save).not.toHaveBeenCalled();
    });
  });

  describe('updateMyProfile', () => {
    it('actualiza el perfil sin permitir cambiar el estado active', async () => {
      playersRepository.findBySecurityUserId.mockResolvedValueOnce(
        makePlayer(),
      );

      await service.updateMyProfile(user, { position: 'MED' });

      expect(playerRepository.save).toHaveBeenCalledWith(
        expect.objectContaining({ position: 'MED', active: true }),
      );
    });

    it('rechaza la edición si el perfil está inactivo', async () => {
      playersRepository.findBySecurityUserId.mockResolvedValueOnce(
        makePlayer({ active: false }),
      );

      await expect(
        service.updateMyProfile(user, { position: 'MED' }),
      ).rejects.toThrow('inactivo');
      expect(playerRepository.save).not.toHaveBeenCalled();
    });

    it('responde 404 si el usuario no tiene perfil de jugador', async () => {
      await expect(service.findMyProfile(user)).rejects.toThrow(
        'No tienes un perfil de jugador registrado',
      );
    });
  });
});
