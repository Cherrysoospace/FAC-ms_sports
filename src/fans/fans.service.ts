import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { Fan } from './entities/fan.entity';
import { FansRepository } from './repositories/fans.repository';
import { FanMapper } from './mappers/fan.mapper';
import { CreateFanDto } from './dto/create-fan.dto';
import { UpdateFanDto } from './dto/update-fan.dto';
import { RegisterMyFanDto } from './dto/register-my-fan.dto';
import { UpdateMyFanDto } from './dto/update-my-fan.dto';
import { FanQueryDto } from './dto/fan-query.dto';
import { FanResponseDto } from './dto/fan-response.dto';
import { PersonDocumentPolicy } from '../person-identity/person-document.policy';
import type { AuthenticatedUser } from '../security/authenticated-user';
import { joinList, plural } from '../common/text/spanish-list';
import {
  ApplicationException,
  BusinessRuleException,
  ErrorCase,
  ResourceNotFoundException,
} from '../common/exceptions';

@Injectable()
export class FansService {
  constructor(
    @InjectRepository(Fan)
    private readonly fanRepository: Repository<Fan>,
    private readonly fansRepository: FansRepository,
    private readonly fanMapper: FanMapper,
    private readonly personDocumentPolicy: PersonDocumentPolicy,
    private readonly dataSource: DataSource,
  ) { }

  async findAll(query: FanQueryDto): Promise<FanResponseDto[]> {
    const fans = await this.fansRepository.findByFilters(query);
    const favoriteCounts =
      await this.fansRepository.countFavoriteTeamsByFanIds(
        fans.map((fan) => fan.id),
      );
    return this.fanMapper.toDtoListWithCounts(fans, favoriteCounts);
  }

  async findOne(id: number): Promise<FanResponseDto> {
    const fan = await this.getFanOrFail(id);
    const favoriteTeamsCount = await this.fansRepository.countFavoriteTeams(id);
    return this.fanMapper.toDtoWithCount(fan, favoriteTeamsCount);
  }

  async create(dto: CreateFanDto): Promise<FanResponseDto> {
    await this.assertUniqueFields({
      securityUserId: dto.securityUserId,
      documentNumber: dto.documentNumber,
      email: dto.email,
    });
    await this.personDocumentPolicy.assertDocumentBelongsTo({
      userId: dto.securityUserId,
      documentNumber: dto.documentNumber,
      profile: 'FAN',
    });

    const saved = await this.fanRepository.save(this.fanMapper.toEntity(dto));
    return this.findOne(saved.id);
  }

  async update(id: number, dto: UpdateFanDto): Promise<FanResponseDto> {
    const fan = await this.getFanOrFail(id);
    await this.assertUniqueFields(
      {
        documentNumber:
          dto.documentNumber !== undefined &&
            dto.documentNumber !== fan.documentNumber
            ? dto.documentNumber
            : undefined,
        email:
          dto.email !== undefined && dto.email !== fan.email
            ? dto.email
            : undefined,
      },
      id,
    );
    const documentChanged = await this.assertDocumentChange(
      fan,
      dto.documentNumber,
    );

    await this.saveFan(this.fanMapper.mergeEntity(fan, dto), documentChanged);
    return this.findOne(id);
  }

  async remove(id: number): Promise<{ message: string }> {
    const fan = await this.getFanOrFail(id);
    const [favoriteTeams, paymentMethods, tickets, bets] = await Promise.all([
      this.fansRepository.countFavoriteTeams(id),
      this.fansRepository.countPaymentMethods(id),
      this.fansRepository.countTickets(id),
      this.fansRepository.countBets(id),
    ]);

    const dependencies = [
      plural(favoriteTeams, 'equipo favorito', 'equipos favoritos'),
      plural(paymentMethods, 'método de pago', 'métodos de pago'),
      plural(tickets, 'boleto', 'boletos'),
      plural(bets, 'apuesta', 'apuestas'),
    ].filter((dependency): dependency is string => dependency !== null);

    if (dependencies.length > 0) {
      throw new BusinessRuleException(
        `No se puede eliminar el aficionado porque tiene ${joinList(dependencies)} ` +
        'asociados. Desactívelo con PATCH { "active": false }',
      );
    }

    await this.fanRepository.remove(fan);
    return { message: `Aficionado #${id} eliminado correctamente` };
  }

  async findMyProfile(user: AuthenticatedUser): Promise<FanResponseDto> {
    const fan = await this.getFanBySecurityUserOrFail(user.id);
    const favoriteTeamsCount = await this.fansRepository.countFavoriteTeams(
      fan.id,
    );
    return this.fanMapper.toDtoWithCount(fan, favoriteTeamsCount);
  }

  async registerMyProfile(
    user: AuthenticatedUser,
    dto: RegisterMyFanDto,
  ): Promise<FanResponseDto> {
    const email = dto.email ?? user.email?.trim().toLowerCase();
    if (!email) {
      throw new ApplicationException(
        ErrorCase.INVALID_OPERATION,
        'El correo electrónico es obligatorio para registrar tu perfil de aficionado',
      );
    }

    await this.assertUniqueFields({
      securityUserId: user.id,
      documentNumber: dto.documentNumber,
      email,
    });
    await this.personDocumentPolicy.assertDocumentBelongsTo({
      userId: user.id,
      documentNumber: dto.documentNumber,
      profile: 'FAN',
    });

    const saved = await this.fanRepository.save(
      this.fanMapper.toEntity({
        securityUserId: user.id,
        fullName: dto.fullName,
        documentNumber: dto.documentNumber,
        email,
        phone: dto.phone,
      }),
    );
    return this.findOne(saved.id);
  }

  async updateMyProfile(
    user: AuthenticatedUser,
    dto: UpdateMyFanDto,
  ): Promise<FanResponseDto> {
    const fan = await this.getActiveFanBySecurityUserOrFail(user.id);
    await this.assertUniqueFields(
      {
        documentNumber:
          dto.documentNumber !== undefined &&
            dto.documentNumber !== fan.documentNumber
            ? dto.documentNumber
            : undefined,
        email:
          dto.email !== undefined && dto.email !== fan.email
            ? dto.email
            : undefined,
      },
      fan.id,
    );
    const documentChanged = await this.assertDocumentChange(
      fan,
      dto.documentNumber,
    );

    await this.saveFan(this.fanMapper.mergeEntity(fan, dto), documentChanged);
    return this.findOne(fan.id);
  }

  async getFanOrFail(id: number): Promise<Fan> {
    const fan = await this.fanRepository.findOne({ where: { id } });
    if (!fan) throw ResourceNotFoundException.of('Aficionado', id);
    return fan;
  }

  async getActiveFanOrFail(id: number): Promise<Fan> {
    const fan = await this.getFanOrFail(id);
    this.assertActiveFan(fan);
    return fan;
  }

  async getFanBySecurityUserOrFail(securityUserId: number): Promise<Fan> {
    const fan = await this.fansRepository.findBySecurityUserId(securityUserId);
    if (!fan) {
      throw new ResourceNotFoundException(
        'No tienes un perfil de aficionado registrado',
      );
    }
    return fan;
  }

  async getActiveFanBySecurityUserOrFail(securityUserId: number): Promise<Fan> {
    const fan = await this.getFanBySecurityUserOrFail(securityUserId);
    this.assertActiveFan(fan);
    return fan;
  }

  // Valida el documento nuevo contra el otro perfil; devuelve true si cambió.
  private async assertDocumentChange(
    fan: Fan,
    documentNumber: string | undefined,
  ): Promise<boolean> {
    if (documentNumber === undefined || documentNumber === fan.documentNumber) {
      return false;
    }
    await this.personDocumentPolicy.assertDocumentBelongsTo({
      userId: fan.securityUserId,
      documentNumber,
      profile: 'FAN',
      profileId: fan.id,
    });
    return true;
  }

  // Si el documento cambió, lo propaga al perfil de jugador en la misma transacción.
  private async saveFan(fan: Fan, documentChanged: boolean): Promise<void> {
    if (!documentChanged) {
      await this.fanRepository.save(fan);
      return;
    }
    await this.dataSource.transaction(async (manager) => {
      await manager.save(Fan, fan);
      await this.personDocumentPolicy.propagateDocument(manager, {
        userId: fan.securityUserId,
        documentNumber: fan.documentNumber,
        from: 'FAN',
      });
    });
  }

  private assertActiveFan(fan: Fan): void {
    if (!fan.active) {
      throw new ApplicationException(
        ErrorCase.INVALID_OPERATION,
        `El aficionado ${fan.fullName} está inactivo`,
      );
    }
  }

  private async assertUniqueFields(
    fields: {
      securityUserId?: number;
      documentNumber?: string;
      email?: string;
    },
    excludeId?: number,
  ): Promise<void> {
    const [byUser, byDocument, byEmail] = await Promise.all([
      fields.securityUserId !== undefined
        ? this.fansRepository.findBySecurityUserId(fields.securityUserId)
        : Promise.resolve(null),
      fields.documentNumber !== undefined
        ? this.fansRepository.findByDocumentNumber(
          fields.documentNumber,
          excludeId,
        )
        : Promise.resolve(null),
      fields.email !== undefined
        ? this.fansRepository.findByEmailIgnoringCase(fields.email, excludeId)
        : Promise.resolve(null),
    ]);

    if (byUser && byUser.id !== excludeId) {
      throw new ApplicationException(
        ErrorCase.ALREADY_EXISTS,
        'Ya existe un perfil de aficionado asociado a este usuario',
      );
    }
    if (byDocument) {
      throw new ApplicationException(
        ErrorCase.ALREADY_EXISTS,
        `Ya existe un aficionado registrado con el documento ${fields.documentNumber}`,
      );
    }
    if (byEmail) {
      throw new ApplicationException(
        ErrorCase.ALREADY_EXISTS,
        `Ya existe un aficionado registrado con el correo ${fields.email}`,
      );
    }
  }
}
