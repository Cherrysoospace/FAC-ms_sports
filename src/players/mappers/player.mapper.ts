import { Player } from '../entities/player.entity';
import { CreatePlayerDto } from '../dto/create-player.dto';
import { UpdatePlayerDto } from '../dto/update-player.dto';
import { UpdateMyPlayerDto } from '../dto/update-my-player.dto';
import {
  PlayerResponseDto,
  PlayerTeamSummaryDto,
} from '../dto/player-response.dto';
import { PlayerAgePolicy } from '../policies/player-age.policy';

// Datos que no vienen en la entidad: los calcula el repositorio.
export interface PlayerExtras {
  currentTeams: PlayerTeamSummaryDto[];
}

// Usuario de ms_security dueño del perfil (autorregistro).
export interface PlayerOwner {
  securityUserId: number;
  email: string;
}

export class PlayerMapper {
  static toEntity(dto: CreatePlayerDto, owner?: PlayerOwner): Player {
    const entity = new Player();
    entity.securityUserId = owner?.securityUserId ?? null;
    entity.email = owner?.email ?? null;
    entity.fullName = dto.fullName;
    entity.documentNumber = dto.documentNumber;
    entity.birthDate = dto.birthDate;
    entity.nationality = dto.nationality;
    entity.position = dto.position;
    entity.heightCm = dto.heightCm;
    entity.dominantFoot = dto.dominantFoot ?? null;
    entity.active = true;
    return entity;
  }

  static mergeEntity(
    entity: Player,
    dto: UpdatePlayerDto | UpdateMyPlayerDto,
  ): Player {
    if (dto.fullName !== undefined) entity.fullName = dto.fullName;
    if (dto.documentNumber !== undefined) {
      entity.documentNumber = dto.documentNumber;
    }
    if (dto.birthDate !== undefined) entity.birthDate = dto.birthDate;
    if (dto.nationality !== undefined) entity.nationality = dto.nationality;
    if (dto.position !== undefined) entity.position = dto.position;
    if (dto.heightCm !== undefined) entity.heightCm = dto.heightCm;
    if (dto.dominantFoot !== undefined) {
      entity.dominantFoot = dto.dominantFoot ?? null;
    }
    if ('email' in dto && dto.email !== undefined) entity.email = dto.email;
    if ('active' in dto && dto.active !== undefined) entity.active = dto.active;
    return entity;
  }

  static toResponseDto(
    entity: Player,
    extras: PlayerExtras,
  ): PlayerResponseDto {
    const dto = new PlayerResponseDto();
    dto.id = entity.id;
    dto.securityUserId = entity.securityUserId ?? null;
    dto.email = entity.email ?? null;
    dto.fullName = entity.fullName;
    dto.documentNumber = entity.documentNumber;
    dto.birthDate = entity.birthDate;
    dto.age = PlayerAgePolicy.ageOn(entity.birthDate);
    dto.nationality = entity.nationality;
    dto.position = entity.position;
    dto.heightCm = entity.heightCm;
    dto.dominantFoot = entity.dominantFoot ?? null;
    dto.active = entity.active;
    dto.currentTeams = extras.currentTeams;
    return dto;
  }

  // `teamsById` trae los equipos vigentes de cada jugador; si falta, ninguno.
  static toResponseDtoList(
    entities: Player[],
    teamsById: Map<number, PlayerTeamSummaryDto[]>,
  ): PlayerResponseDto[] {
    return entities.map((e) =>
      PlayerMapper.toResponseDto(e, {
        currentTeams: teamsById.get(e.id) ?? [],
      }),
    );
  }
}
