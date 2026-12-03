import { Inject, Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import {
  PAYMENT_GATEWAY_PORT,
  type IPaymentGateway,
} from '../common/contracts';
import {
  ApplicationException,
  ErrorCase,
  ResourceNotFoundException,
} from '../common/exceptions';
import { Fan } from '../fans/entities/fan.entity';
import { FansService } from '../fans/fans.service';
import { Location } from '../locations/entities/location.entity';
import { LocationsService } from '../locations/locations.service';
import { LocationsRepository } from '../locations/repositories/locations.repository';
import { Match } from '../matches/entities/match.entity';
import { MatchesService } from '../matches/matches.service';
import { FanPaymentMethod } from '../payment-methods/entities/fan-payment-method.entity';
import { FanPaymentMethodsService } from '../payment-methods/fan-payment-methods.service';
import type { AuthenticatedUser } from '../security/authenticated-user';
import { TournamentStatusPolicy } from '../tournaments/policies/tournament-status.policy';
import { CreateTicketDto } from './dto/create-ticket.dto';
import { EpaycoConfirmationResponseDto } from './dto/epayco-confirmation-response.dto';
import { MyTicketQueryDto } from './dto/my-ticket-query.dto';
import { PurchaseTicketDto } from './dto/purchase-ticket.dto';
import { TicketAvailabilityQueryDto } from './dto/ticket-availability-query.dto';
import { MatchTicketAvailabilityResponseDto } from './dto/ticket-availability-response.dto';
import { TicketQueryDto } from './dto/ticket-query.dto';
import {
  TicketPurchaseResponseDto,
  TicketResponseDto,
} from './dto/ticket-response.dto';
import { Ticket } from './entities/ticket.entity';
import { TicketPaymentStatus } from './enums/ticket-payment-status.enum';
import { TicketMapper } from './mappers/ticket.mapper';
import { TicketRulesPolicy } from './policies/ticket-rules.policy';
import { TicketsRepository } from './repositories/tickets.repository';

@Injectable()
export class TicketsService {
  private readonly logger = new Logger(TicketsService.name);

  constructor(
    @InjectRepository(Ticket)
    private readonly ticketRepository: Repository<Ticket>,
    private readonly ticketsRepository: TicketsRepository,
    private readonly ticketMapper: TicketMapper,
    private readonly matchesService: MatchesService,
    private readonly locationsService: LocationsService,
    private readonly locationsRepository: LocationsRepository,
    private readonly fansService: FansService,
    private readonly fanPaymentMethodsService: FanPaymentMethodsService,
    @Inject(PAYMENT_GATEWAY_PORT)
    private readonly paymentGateway: IPaymentGateway,
    private readonly dataSource: DataSource,
  ) {}

  async getAvailability(
    query: TicketAvailabilityQueryDto,
  ): Promise<MatchTicketAvailabilityResponseDto> {
    const match = await this.matchesService.getMatchOrFail(query.matchId);
    const [locations, soldByLocation] = await Promise.all([
      this.locationsRepository.findByFilters({
        venueId: match.venue.id,
        active: true,
      }),
      this.ticketsRepository.countByMatchGroupedByLocation(match.id),
    ]);

    return this.ticketMapper.toAvailabilityDto(match, locations, soldByLocation);
  }

  async findAll(query: TicketQueryDto): Promise<TicketResponseDto[]> {
    const tickets = await this.ticketsRepository.findByFilters(query);
    return this.ticketMapper.toDtoList(tickets);
  }

  async findOne(id: number): Promise<TicketResponseDto> {
    const ticket = await this.getTicketOrFail(id);
    return this.ticketMapper.toDto(ticket);
  }

  async create(dto: CreateTicketDto): Promise<TicketResponseDto> {
    const fan = await this.fansService.getActiveFanOrFail(dto.fanId);
    const fanPaymentMethod =
      dto.fanPaymentMethodId !== undefined
        ? await this.fanPaymentMethodsService.getOwnedActiveMethodOrFail(
            fan.id,
            dto.fanPaymentMethodId,
          )
        : null;

    const ticket = await this.issueTicket(
      fan,
      dto.matchId,
      dto.locationId,
      dto.price,
      fanPaymentMethod,
    );
    return this.ticketMapper.toDto(ticket);
  }

  async remove(id: number): Promise<{ message: string }> {
    const ticket = await this.getTicketOrFail(id);
    TicketRulesPolicy.assertTicketDeletable(ticket.match.status);
    await this.ticketRepository.remove(ticket);
    return { message: `Boleto ${ticket.code} eliminado correctamente` };
  }

  async findMine(
    user: AuthenticatedUser,
    query: MyTicketQueryDto,
  ): Promise<TicketResponseDto[]> {
    const fan = await this.fansService.getFanBySecurityUserOrFail(user.id);
    const tickets = await this.ticketsRepository.findByFilters({
      matchId: query.matchId,
      locationId: query.locationId,
      tournamentId: query.tournamentId,
      paymentStatus: query.paymentStatus,
      fanId: fan.id,
    });
    return this.ticketMapper.toDtoList(tickets);
  }

  async findOneMine(
    user: AuthenticatedUser,
    id: number,
  ): Promise<TicketResponseDto> {
    const fan = await this.fansService.getFanBySecurityUserOrFail(user.id);
    const ticket = await this.getTicketOrFail(id);
    this.assertOwnership(ticket, fan.id);
    return this.ticketMapper.toDto(ticket);
  }

  async purchaseMine(
    user: AuthenticatedUser,
    dto: PurchaseTicketDto,
  ): Promise<TicketPurchaseResponseDto> {
    const fan = await this.fansService.getActiveFanBySecurityUserOrFail(
      user.id,
    );
    const fanPaymentMethod =
      await this.fanPaymentMethodsService.getOwnedActiveMethodOrFail(
        fan.id,
        dto.fanPaymentMethodId,
      );

    const ticket = await this.issueTicket(
      fan,
      dto.matchId,
      dto.locationId,
      dto.price,
      fanPaymentMethod,
    );

    const epaycoCheckout = this.paymentGateway.buildCheckoutPayload({
      invoice: ticket.code,
      amount: Number(ticket.price),
      name: `Boleto ${ticket.match.homeTeam.name} vs ${ticket.match.awayTeam.name}`,
      description: `Localidad ${ticket.location.name} - Partido #${ticket.match.id}`,
      ticketId: ticket.id,
      fanPaymentMethodId: ticket.fanPaymentMethod?.id ?? null,
      paymentMethodType:
        ticket.fanPaymentMethod?.paymentMethod?.type ?? null,
      customer: {
        name: fan.fullName,
        email: fan.email,
        documentNumber: fan.documentNumber,
        phone: fan.phone ?? null,
      },
    });

    return this.ticketMapper.toPurchaseDto(ticket, epaycoCheckout);
  }

  async handleEpaycoConfirmation(
    rawPayload: Record<string, unknown>,
  ): Promise<EpaycoConfirmationResponseDto> {
    const confirmation =
      this.paymentGateway.parseAndVerifyConfirmation(rawPayload);

    return this.dataSource.transaction(async (manager) => {
      const lockedTicket = await this.ticketsRepository.findByCodeForUpdate(
        confirmation.invoice,
        manager,
      );
      if (!lockedTicket) {
        throw new ResourceNotFoundException(
          `Boleto con código ${confirmation.invoice} no existe`,
        );
      }

      if (Math.abs(Number(lockedTicket.price) - confirmation.amount) > 0.01) {
        throw new ApplicationException(
          ErrorCase.INVALID_OPERATION,
          'El monto confirmado por ePayco no coincide con el precio del boleto',
        );
      }

      if (lockedTicket.paymentStatus !== TicketPaymentStatus.PENDING) {
        if (lockedTicket.paymentStatus !== confirmation.status) {
          this.logger.warn(
            `Confirmación tardía ignorada para boleto ${lockedTicket.code}: estado actual ${lockedTicket.paymentStatus}, recibido ${confirmation.status}`,
          );
        }
        return this.toConfirmationResponse(lockedTicket, true);
      }

      if (confirmation.status === TicketPaymentStatus.PENDING) {
        const unchanged =
          lockedTicket.epaycoRef === confirmation.gatewayRef &&
          lockedTicket.epaycoTransactionId === confirmation.transactionId;
        if (unchanged) {
          return this.toConfirmationResponse(lockedTicket, true);
        }

        lockedTicket.epaycoRef = confirmation.gatewayRef;
        lockedTicket.epaycoTransactionId = confirmation.transactionId;
        lockedTicket.paidAt = null;
        const saved = await manager.save(Ticket, lockedTicket);
        return this.toConfirmationResponse(saved, false);
      }

      lockedTicket.paymentStatus = confirmation.status;
      lockedTicket.epaycoRef = confirmation.gatewayRef;
      lockedTicket.epaycoTransactionId = confirmation.transactionId;
      lockedTicket.paidAt =
        confirmation.status === TicketPaymentStatus.APPROVED
          ? (confirmation.paidAt ?? new Date())
          : null;

      const saved = await manager.save(Ticket, lockedTicket);
      return this.toConfirmationResponse(saved, false);
    });
  }

  async removeMine(
    user: AuthenticatedUser,
    id: number,
  ): Promise<{ message: string }> {
    const fan = await this.fansService.getActiveFanBySecurityUserOrFail(
      user.id,
    );
    const ticket = await this.getTicketOrFail(id);
    this.assertOwnership(ticket, fan.id);
    TicketRulesPolicy.assertTicketDeletable(ticket.match.status);
    await this.ticketRepository.remove(ticket);
    return { message: `Boleto ${ticket.code} eliminado correctamente` };
  }

  private async issueTicket(
    fan: Fan,
    matchId: number,
    locationId: number,
    price: number | undefined,
    fanPaymentMethod: FanPaymentMethod | null,
  ): Promise<Ticket> {
    const match = await this.matchesService.getMatchOrFail(matchId);
    if (TournamentStatusPolicy.isClosed(match.phase.tournament.status)) {
      throw new ApplicationException(
        ErrorCase.INVALID_OPERATION,
        `El torneo ${match.phase.tournament.name} ya terminó o fue cancelado: no se pueden emitir boletos`,
      );
    }
    TicketRulesPolicy.assertMatchPurchasable(match.status);

    const location = await this.locationsService.getLocationOrFail(locationId);
    TicketRulesPolicy.assertLocationActive(location.active, location.name);
    TicketRulesPolicy.assertLocationBelongsToMatchVenue(
      location.venue.id,
      match.venue.id,
      location.name,
      match.venue.name,
    );

    const savedId = await this.dataSource.transaction(async (manager) => {
      // Bloqueo pesimista sobre la localidad sin joins para serializar la verificación de aforo.
      const lockedLocation = await manager.findOne(Location, {
        where: { id: locationId },
        lock: { mode: 'pessimistic_write' },
      });
      if (!lockedLocation) {
        throw ResourceNotFoundException.of('Localidad', locationId);
      }
      TicketRulesPolicy.assertLocationActive(
        lockedLocation.active,
        lockedLocation.name,
      );

      const currentMatch = await manager.findOne(Match, {
        where: { id: matchId },
      });
      if (!currentMatch) {
        throw ResourceNotFoundException.of('Partido', matchId);
      }
      TicketRulesPolicy.assertMatchPurchasable(currentMatch.status);

      const existing = await this.ticketsRepository.findByMatchAndFan(
        matchId,
        fan.id,
        manager,
      );
      if (
        existing &&
        existing.paymentStatus !== TicketPaymentStatus.REJECTED
      ) {
        throw new ApplicationException(
          ErrorCase.ALREADY_EXISTS,
          'El aficionado ya tiene un boleto registrado para este partido',
        );
      }

      const sold = await this.ticketsRepository.countByMatchAndLocation(
        matchId,
        locationId,
        manager,
      );
      TicketRulesPolicy.assertCapacityAvailable(
        sold,
        lockedLocation.capacity,
        lockedLocation.name,
      );

      const nextCode = TicketRulesPolicy.generateCode(matchId, locationId);
      if (existing) {
        // Reintento de pago tras rechazo previo: preserva UQ_tickets_match_fan y reinicia estado.
        existing.code = nextCode;
        existing.location = lockedLocation;
        existing.fanPaymentMethod = fanPaymentMethod;
        existing.price = (price ?? 0).toFixed(2);
        existing.paymentStatus = TicketPaymentStatus.PENDING;
        existing.epaycoRef = null;
        existing.epaycoTransactionId = null;
        existing.paidAt = null;
        existing.purchasedAt = new Date();
        const updated = await manager.save(Ticket, existing);
        return updated.id;
      }

      const entity = this.ticketMapper.toEntity(
        currentMatch,
        fan,
        lockedLocation,
        nextCode,
        price,
        fanPaymentMethod,
      );
      const saved = await manager.save(Ticket, entity);
      return saved.id;
    });

    return this.getTicketOrFail(savedId);
  }

  private toConfirmationResponse(
    ticket: Ticket,
    idempotent: boolean,
  ): EpaycoConfirmationResponseDto {
    const dto = new EpaycoConfirmationResponseDto();
    dto.received = true;
    dto.idempotent = idempotent;
    dto.ticketId = ticket.id;
    dto.code = ticket.code;
    dto.paymentStatus = ticket.paymentStatus;
    dto.epaycoRef = ticket.epaycoRef ?? null;
    dto.epaycoTransactionId = ticket.epaycoTransactionId ?? null;
    dto.paidAt = ticket.paidAt ?? null;
    return dto;
  }

  private async getTicketOrFail(id: number): Promise<Ticket> {
    const ticket = await this.ticketsRepository.findOneWithRelations(id);
    if (!ticket) {
      throw ResourceNotFoundException.of('Boleto', id);
    }
    return ticket;
  }

  private assertOwnership(ticket: Ticket, fanId: number): void {
    if (ticket.fan.id !== fanId) {
      throw new ApplicationException(
        ErrorCase.FORBIDDEN,
        'No tienes permiso para acceder o eliminar el boleto de otro aficionado',
      );
    }
  }
}
