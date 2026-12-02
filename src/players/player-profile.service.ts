import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { Player } from './entities/player.entity';
import { PlayersRepository } from './repositories/players.repository';
import { PlayersService } from './players.service';
import { PlayerMapper } from './mappers/player.mapper';
import { PlayerAgePolicy } from './policies/player-age.policy';
import { RegisterMyPlayerDto } from './dto/register-my-player.dto';
import { UpdateMyPlayerDto } from './dto/update-my-player.dto';
import { PlayerResponseDto } from './dto/player-response.dto';
import { PersonDocumentPolicy } from '../person-identity/person-document.policy';
import type { AuthenticatedUser } from '../security/authenticated-user';
import {
  ApplicationException,
  ErrorCase,
  ResourceNotFoundException,
} from '../common/exceptions';

// Perfil de jugador propio del usuario autenticado (claim `sub` del JWT).
@Injectable()
export class PlayerProfileService {
  constructor(
    @InjectRepository(Player)
    private readonly playerRepository: Repository<Player>,
    private readonly playersRepository: PlayersRepository,
    private readonly playersService: PlayersService,
    private readonly personDocumentPolicy: PersonDocumentPolicy,
    private readonly dataSource: DataSource,
  ) {}

  async findMyProfile(user: AuthenticatedUser): Promise<PlayerResponseDto> {
    const player = await this.getPlayerBySecurityUserOrFail(user.id);
    return this.playersService.findOne(player.id);
  }

  async registerMyProfile(
    user: AuthenticatedUser,
    dto: RegisterMyPlayerDto,
  ): Promise<PlayerResponseDto> {
    const email = dto.email ?? user.email?.trim().toLowerCase();
    if (!email) {
      throw new ApplicationException(
        ErrorCase.INVALID_OPERATION,
        'El correo electrónico es obligatorio para registrar tu perfil de jugador',
      );
    }

    if (await this.playersRepository.findBySecurityUserId(user.id)) {
      throw new ApplicationException(
        ErrorCase.ALREADY_EXISTS,
        'Ya tienes un perfil de jugador registrado',
      );
    }
    PlayerAgePolicy.assertValidBirthDate(dto.birthDate);
    await this.playersService.assertDocumentAvailable(dto.documentNumber);
    await this.personDocumentPolicy.assertDocumentBelongsTo({
      userId: user.id,
      documentNumber: dto.documentNumber,
      profile: 'PLAYER',
    });
    await this.assertEmailAvailable(email);

    const saved = await this.playerRepository.save(
      PlayerMapper.toEntity(dto, { securityUserId: user.id, email }),
    );
    return this.playersService.findOne(saved.id);
  }

  async updateMyProfile(
    user: AuthenticatedUser,
    dto: UpdateMyPlayerDto,
  ): Promise<PlayerResponseDto> {
    const player = await this.getPlayerBySecurityUserOrFail(user.id);
    if (!player.active) {
      throw new ApplicationException(
        ErrorCase.INVALID_OPERATION,
        'Tu perfil de jugador está inactivo',
      );
    }

    if (dto.birthDate !== undefined && dto.birthDate !== player.birthDate) {
      PlayerAgePolicy.assertValidBirthDate(dto.birthDate);
    }
    const newDocument =
      dto.documentNumber !== undefined &&
      dto.documentNumber !== player.documentNumber
        ? dto.documentNumber
        : undefined;
    if (newDocument !== undefined) {
      await this.playersService.assertDocumentAvailable(newDocument, player.id);
      await this.personDocumentPolicy.assertDocumentBelongsTo({
        userId: user.id,
        documentNumber: newDocument,
        profile: 'PLAYER',
        profileId: player.id,
      });
    }
    if (dto.email !== undefined && dto.email !== player.email) {
      await this.assertEmailAvailable(dto.email, player.id);
    }

    const merged = PlayerMapper.mergeEntity(player, dto);
    if (newDocument === undefined) {
      await this.playerRepository.save(merged);
    } else {
      // El documento nuevo se propaga al perfil de hincha en la misma transacción.
      await this.dataSource.transaction(async (manager) => {
        await manager.save(Player, merged);
        await this.personDocumentPolicy.propagateDocument(manager, {
          userId: user.id,
          documentNumber: newDocument,
          from: 'PLAYER',
        });
      });
    }
    return this.playersService.findOne(player.id);
  }

  private async getPlayerBySecurityUserOrFail(
    securityUserId: number,
  ): Promise<Player> {
    const player =
      await this.playersRepository.findBySecurityUserId(securityUserId);
    if (!player) {
      throw new ResourceNotFoundException(
        'No tienes un perfil de jugador registrado',
      );
    }
    return player;
  }

  private async assertEmailAvailable(
    email: string,
    excludeId?: number,
  ): Promise<void> {
    const existing = await this.playersRepository.findByEmailIgnoringCase(
      email,
      excludeId,
    );
    if (existing) {
      throw new ApplicationException(
        ErrorCase.ALREADY_EXISTS,
        `Ya existe un jugador registrado con el correo ${email}`,
      );
    }
  }
}
