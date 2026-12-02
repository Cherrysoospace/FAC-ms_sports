import type { DataSource, EntityManager, Repository } from 'typeorm';
import type {
  IPaymentGateway,
  PaymentCheckoutPayload,
  PaymentConfirmationResult,
} from '../common/contracts';
import {
  ApplicationException,
  BusinessRuleException,
  ErrorCase,
} from '../common/exceptions';
import { Fan } from '../fans/entities/fan.entity';
import type { FansService } from '../fans/fans.service';
import { Location } from '../locations/entities/location.entity';
import type { LocationsService } from '../locations/locations.service';
import type { LocationsRepository } from '../locations/repositories/locations.repository';
import { Match } from '../matches/entities/match.entity';
import { MatchStatus } from '../matches/enums/match-status.enum';
import type { MatchesService } from '../matches/matches.service';
import { FanPaymentMethod } from '../payment-methods/entities/fan-payment-method.entity';
import { PaymentMethod } from '../payment-methods/entities/payment-method.entity';
import { PaymentMethodType } from '../payment-methods/enums/payment-method-type.enum';
import type { FanPaymentMethodsService } from '../payment-methods/fan-payment-methods.service';
import { GroupPhase } from '../phases/entities/group-phase.entity';
import type { AuthenticatedUser } from '../security/authenticated-user';
import { TournamentStatus } from '../tournaments/enums/tournament-status.enum';
import { Ticket } from './entities/ticket.entity';
import { TicketPaymentStatus } from './enums/ticket-payment-status.enum';
import { TicketMapper } from './mappers/ticket.mapper';
import type { TicketsRepository } from './repositories/tickets.repository';
import { TicketsService } from './tickets.service';

function createMatch(
  overrides: Partial<{
    id: number;
    status: MatchStatus;
    tournamentStatus: TournamentStatus;
    venueId: number;
  }> = {},
): Match {
  const phase = Object.assign(new GroupPhase(), {
    id: 4,
    name: 'Grupos',
    groupName: 'A',
    tournament: {
      id: 1,
      name: 'Copa Universitaria',
      status: overrides.tournamentStatus ?? TournamentStatus.IN_PROGRESS,
    },
  });

  return {
    id: overrides.id ?? 10,
    scheduledAt: new Date('2026-11-25T19:00:00.000Z'),
    status: overrides.status ?? MatchStatus.SCHEDULED,
    phase,
    homeTeam: { id: 1, name: 'Leones' },
    awayTeam: { id: 2, name: 'Tigres' },
    venue: {
      id: overrides.venueId ?? 3,
      name: 'Estadio Central',
    },
  } as unknown as Match;
}

function createLocation(
  overrides: Partial<{
    id: number;
    name: string;
    capacity: number;
    active: boolean;
    venueId: number;
  }> = {},
): Location {
  return {
    id: overrides.id ?? 7,
    name: overrides.name ?? 'Tribuna Norte',
    capacity: overrides.capacity ?? 100,
    active: overrides.active ?? true,
    venue: {
      id: overrides.venueId ?? 3,
      name: 'Estadio Central',
    },
  } as unknown as Location;
}

function createFan(overrides: Partial<Fan> = {}): Fan {
  return Object.assign(new Fan(), {
    id: 5,
    securityUserId: 77,
    fullName: 'Sofía Castro',
    documentNumber: '1009988776',
    email: 'sofia@correo.com',
    phone: '3001112233',
    active: true,
    ...overrides,
  });
}

function createFanPaymentMethod(
  overrides: Partial<FanPaymentMethod> = {},
): FanPaymentMethod {
  return Object.assign(new FanPaymentMethod(), {
    id: 12,
    alias: 'Mi Visa',
    reference: '****4242',
    active: true,
    fan: createFan(),
    paymentMethod: Object.assign(new PaymentMethod(), {
      id: 3,
      name: 'Tarjeta de crédito',
      type: PaymentMethodType.CARD,
      active: true,
    }),
    ...overrides,
  });
}

function createTicket(overrides: Partial<Ticket> = {}): Ticket {
  return Object.assign(new Ticket(), {
    id: 90,
    code: 'TKT-M10-L7-ABCDEF12',
    price: '45000.00',
    paymentStatus: TicketPaymentStatus.PENDING,
    epaycoRef: null,
    epaycoTransactionId: null,
    paidAt: null,
    purchasedAt: new Date('2026-11-21T02:00:00.000Z'),
    match: createMatch(),
    location: createLocation(),
    fan: createFan(),
    fanPaymentMethod: createFanPaymentMethod(),
    ...overrides,
  });
}

function createCheckoutPayload(
  overrides: Partial<PaymentCheckoutPayload> = {},
): PaymentCheckoutPayload {
  return {
    publicKey: 'pub_test_123',
    test: true,
    invoice: 'TKT-M10-L7-ABCDEF12',
    name: 'Boleto Leones vs Tigres',
    description: 'Localidad Tribuna Norte - Partido #10',
    currency: 'COP',
    amount: '35000.00',
    tax: '0',
    taxBase: '35000.00',
    country: 'CO',
    lang: 'es',
    external: 'false',
    confirmationUrl:
      'http://localhost:3001/gestion-deportiva/tickets/epayco/confirmation',
    responseUrl: 'http://localhost:3000/tickets/payment-response',
    extra1: '90',
    extra2: '12',
    extra3: 'CARD',
    customer: {
      name: 'Sofía Castro',
      email: 'sofia@correo.com',
      documentNumber: '1009988776',
      phone: '3001112233',
    },
    ...overrides,
  };
}

describe('TicketsService', () => {
  let service: TicketsService;
  const user: AuthenticatedUser = { id: 77, email: 'sofia@correo.com' };

  const ticketRepository = {
    remove: jest.fn(async () => undefined),
  };
  const ticketsRepository = {
    findByFilters: jest.fn(async () => [] as Ticket[]),
    findOneWithRelations: jest.fn(async () => null as Ticket | null),
    findByMatchAndFan: jest.fn(async () => null as Ticket | null),
    findByCodeForUpdate: jest.fn(async () => null as Ticket | null),
    countByMatchGroupedByLocation: jest.fn(
      async () => new Map<number, number>(),
    ),
    countByMatchAndLocation: jest.fn(async () => 0),
  };
  const matchesService = {
    getMatchOrFail: jest.fn(),
  };
  const locationsService = {
    getLocationOrFail: jest.fn(),
  };
  const locationsRepository = {
    findByFilters: jest.fn(async () => [] as Location[]),
  };
  const fansService = {
    getActiveFanOrFail: jest.fn(),
    getFanBySecurityUserOrFail: jest.fn(),
    getActiveFanBySecurityUserOrFail: jest.fn(),
  };
  const fanPaymentMethodsService = {
    getOwnedActiveMethodOrFail: jest.fn(),
  };
  const buildCheckoutPayloadMock = jest.fn(() => createCheckoutPayload());
  const parseAndVerifyConfirmationMock = jest.fn<
    PaymentConfirmationResult,
    [Record<string, unknown>]
  >();
  const paymentGateway: IPaymentGateway = {
    buildCheckoutPayload: buildCheckoutPayloadMock,
    parseAndVerifyConfirmation: parseAndVerifyConfirmationMock,
  };

  let txManager: {
    findOne: jest.Mock;
    save: jest.Mock;
  };
  let dataSource: {
    transaction: jest.Mock;
  };

  beforeEach(() => {
    jest.clearAllMocks();
    txManager = {
      findOne: jest.fn(),
      save: jest.fn(async (_entity: unknown, target: Ticket) =>
        Object.assign(target, { id: target.id ?? 90 }),
      ),
    };
    dataSource = {
      transaction: jest.fn(
        async (callback: (manager: EntityManager) => Promise<unknown>) =>
          callback(txManager as unknown as EntityManager),
      ),
    };

    service = new TicketsService(
      ticketRepository as unknown as Repository<Ticket>,
      ticketsRepository as unknown as TicketsRepository,
      new TicketMapper(),
      matchesService as unknown as MatchesService,
      locationsService as unknown as LocationsService,
      locationsRepository as unknown as LocationsRepository,
      fansService as unknown as FansService,
      fanPaymentMethodsService as unknown as FanPaymentMethodsService,
      paymentGateway,
      dataSource as unknown as DataSource,
    );
  });

  describe('getAvailability', () => {
    it('calcula aforo disponible por localidad en una sola consulta agrupada sin N+1', async () => {
      matchesService.getMatchOrFail.mockResolvedValueOnce(createMatch());
      locationsRepository.findByFilters.mockResolvedValueOnce([
        createLocation({ id: 7, name: 'Norte', capacity: 100 }),
        createLocation({ id: 8, name: 'VIP', capacity: 20 }),
      ]);
      ticketsRepository.countByMatchGroupedByLocation.mockResolvedValueOnce(
        new Map<number, number>([
          [7, 35],
          [8, 20],
        ]),
      );

      const availability = await service.getAvailability({ matchId: 10 });

      expect(locationsRepository.findByFilters).toHaveBeenCalledWith({
        venueId: 3,
        active: true,
      });
      expect(availability).toMatchObject({
        matchId: 10,
        venueId: 3,
        totalCapacity: 120,
        totalSold: 55,
        totalAvailable: 65,
      });
      expect(availability.locations).toEqual([
        {
          locationId: 7,
          locationName: 'Norte',
          active: true,
          capacity: 100,
          sold: 35,
          available: 65,
          soldOut: false,
        },
        {
          locationId: 8,
          locationName: 'VIP',
          active: true,
          capacity: 20,
          sold: 20,
          available: 0,
          soldOut: true,
        },
      ]);
    });
  });

  describe('purchaseMine', () => {
    it('emite boleto PENDING con método de pago propio, bloqueo pesimista y checkout ePayco', async () => {
      const fan = createFan();
      const fanMethod = createFanPaymentMethod();
      const match = createMatch();
      const location = createLocation({ capacity: 50 });
      const hydrated = createTicket({
        price: '35000.00',
        paymentStatus: TicketPaymentStatus.PENDING,
        fanPaymentMethod: fanMethod,
      });

      fansService.getActiveFanBySecurityUserOrFail.mockResolvedValueOnce(fan);
      fanPaymentMethodsService.getOwnedActiveMethodOrFail.mockResolvedValueOnce(
        fanMethod,
      );
      matchesService.getMatchOrFail.mockResolvedValueOnce(match);
      locationsService.getLocationOrFail.mockResolvedValueOnce(location);
      txManager.findOne
        .mockResolvedValueOnce(location)
        .mockResolvedValueOnce(match);
      ticketsRepository.findByMatchAndFan.mockResolvedValueOnce(null);
      ticketsRepository.countByMatchAndLocation.mockResolvedValueOnce(12);
      ticketsRepository.findOneWithRelations.mockResolvedValueOnce(hydrated);

      const result = await service.purchaseMine(user, {
        matchId: 10,
        locationId: 7,
        fanPaymentMethodId: 12,
        price: 35000,
      });

      expect(
        fanPaymentMethodsService.getOwnedActiveMethodOrFail,
      ).toHaveBeenCalledWith(5, 12);
      expect(txManager.findOne).toHaveBeenNthCalledWith(1, Location, {
        where: { id: 7 },
        lock: { mode: 'pessimistic_write' },
      });
      expect(txManager.findOne).toHaveBeenNthCalledWith(2, Match, {
        where: { id: 10 },
      });
      expect(ticketsRepository.countByMatchAndLocation).toHaveBeenCalledWith(
        10,
        7,
        txManager,
      );
      expect(buildCheckoutPayloadMock).toHaveBeenCalledWith(
        expect.objectContaining({
          invoice: 'TKT-M10-L7-ABCDEF12',
          amount: 35000,
          ticketId: 90,
          fanPaymentMethodId: 12,
          paymentMethodType: PaymentMethodType.CARD,
        }),
      );
      expect(result).toMatchObject({
        id: 90,
        code: 'TKT-M10-L7-ABCDEF12',
        price: 35000,
        paymentStatus: TicketPaymentStatus.PENDING,
        fan: { id: 5 },
        location: { id: 7 },
        match: { id: 10 },
        paymentMethod: { id: 12, alias: 'Mi Visa' },
        epaycoCheckout: {
          publicKey: 'pub_test_123',
          invoice: 'TKT-M10-L7-ABCDEF12',
          amount: '35000.00',
        },
      });
    });

    it('permite reintentar compra cuando el boleto previo del partido fue REJECTED', async () => {
      const fan = createFan();
      const fanMethod = createFanPaymentMethod();
      const match = createMatch();
      const location = createLocation({ capacity: 50 });
      const rejectedTicket = createTicket({
        id: 90,
        code: 'TKT-M10-L7-OLD00001',
        paymentStatus: TicketPaymentStatus.REJECTED,
        epaycoRef: '111222',
        epaycoTransactionId: 'TRX-OLD',
      });
      const reopenedTicket = createTicket({
        id: 90,
        code: 'TKT-M10-L7-NEW00002',
        price: '45000.00',
        paymentStatus: TicketPaymentStatus.PENDING,
        epaycoRef: null,
        epaycoTransactionId: null,
      });

      fansService.getActiveFanBySecurityUserOrFail.mockResolvedValueOnce(fan);
      fanPaymentMethodsService.getOwnedActiveMethodOrFail.mockResolvedValueOnce(
        fanMethod,
      );
      matchesService.getMatchOrFail.mockResolvedValueOnce(match);
      locationsService.getLocationOrFail.mockResolvedValueOnce(location);
      txManager.findOne
        .mockResolvedValueOnce(location)
        .mockResolvedValueOnce(match);
      ticketsRepository.findByMatchAndFan.mockResolvedValueOnce(rejectedTicket);
      ticketsRepository.countByMatchAndLocation.mockResolvedValueOnce(10);
      ticketsRepository.findOneWithRelations.mockResolvedValueOnce(
        reopenedTicket,
      );

      const result = await service.purchaseMine(user, {
        matchId: 10,
        locationId: 7,
        fanPaymentMethodId: 12,
        price: 45000,
      });

      expect(txManager.save).toHaveBeenCalledWith(
        Ticket,
        expect.objectContaining({
          id: 90,
          paymentStatus: TicketPaymentStatus.PENDING,
          epaycoRef: null,
          epaycoTransactionId: null,
          paidAt: null,
        }),
      );
      expect(result.paymentStatus).toBe(TicketPaymentStatus.PENDING);
    });

    it('rechaza con 409 cuando la localidad está agotada bajo bloqueo pesimista', async () => {
      const fan = createFan();
      const fanMethod = createFanPaymentMethod();
      const match = createMatch();
      const location = createLocation({ name: 'VIP', capacity: 30 });

      fansService.getActiveFanBySecurityUserOrFail.mockResolvedValueOnce(fan);
      fanPaymentMethodsService.getOwnedActiveMethodOrFail.mockResolvedValueOnce(
        fanMethod,
      );
      matchesService.getMatchOrFail.mockResolvedValueOnce(match);
      locationsService.getLocationOrFail.mockResolvedValueOnce(location);
      txManager.findOne
        .mockResolvedValueOnce(location)
        .mockResolvedValueOnce(match);
      ticketsRepository.findByMatchAndFan.mockResolvedValueOnce(null);
      ticketsRepository.countByMatchAndLocation.mockResolvedValueOnce(30);

      await expect(
        service.purchaseMine(user, {
          matchId: 10,
          locationId: 7,
          fanPaymentMethodId: 12,
          price: 35000,
        }),
      ).rejects.toThrow(BusinessRuleException);
      expect(txManager.save).not.toHaveBeenCalled();
    });

    it('rechaza con 409 cuando el aficionado ya tiene boleto PENDING o APPROVED para el mismo partido', async () => {
      const fan = createFan();
      const fanMethod = createFanPaymentMethod();
      const match = createMatch();
      const location = createLocation();

      fansService.getActiveFanBySecurityUserOrFail.mockResolvedValueOnce(fan);
      fanPaymentMethodsService.getOwnedActiveMethodOrFail.mockResolvedValueOnce(
        fanMethod,
      );
      matchesService.getMatchOrFail.mockResolvedValueOnce(match);
      locationsService.getLocationOrFail.mockResolvedValueOnce(location);
      txManager.findOne
        .mockResolvedValueOnce(location)
        .mockResolvedValueOnce(match);
      ticketsRepository.findByMatchAndFan.mockResolvedValueOnce(
        createTicket({ paymentStatus: TicketPaymentStatus.APPROVED }),
      );

      await expect(
        service.purchaseMine(user, {
          matchId: 10,
          locationId: 7,
          fanPaymentMethodId: 12,
          price: 35000,
        }),
      ).rejects.toThrow('ya tiene un boleto registrado');
      expect(txManager.save).not.toHaveBeenCalled();
    });

    it('rechaza si la localidad pertenece a otro escenario o el partido/torneo no permite compra', async () => {
      const fan = createFan();
      const fanMethod = createFanPaymentMethod();
      fansService.getActiveFanBySecurityUserOrFail.mockResolvedValue(fan);
      fanPaymentMethodsService.getOwnedActiveMethodOrFail.mockResolvedValue(
        fanMethod,
      );

      matchesService.getMatchOrFail.mockResolvedValueOnce(
        createMatch({ venueId: 3 }),
      );
      locationsService.getLocationOrFail.mockResolvedValueOnce(
        createLocation({ venueId: 99 }),
      );
      await expect(
        service.purchaseMine(user, {
          matchId: 10,
          locationId: 7,
          fanPaymentMethodId: 12,
          price: 35000,
        }),
      ).rejects.toThrow('no pertenece al escenario');

      matchesService.getMatchOrFail.mockResolvedValueOnce(
        createMatch({ status: MatchStatus.IN_PROGRESS }),
      );
      await expect(
        service.purchaseMine(user, {
          matchId: 10,
          locationId: 7,
          fanPaymentMethodId: 12,
          price: 35000,
        }),
      ).rejects.toThrow('solo se pueden comprar boletos');

      matchesService.getMatchOrFail.mockResolvedValueOnce(
        createMatch({ tournamentStatus: TournamentStatus.FINISHED }),
      );
      await expect(
        service.purchaseMine(user, {
          matchId: 10,
          locationId: 7,
          fanPaymentMethodId: 12,
          price: 35000,
        }),
      ).rejects.toThrow('ya terminó o fue cancelado');
      expect(dataSource.transaction).not.toHaveBeenCalled();
    });
  });

  describe('handleEpaycoConfirmation', () => {
    const makeConfirmation = (
      overrides: Partial<PaymentConfirmationResult> = {},
    ): PaymentConfirmationResult => ({
      invoice: 'TKT-M10-L7-ABCDEF12',
      gatewayRef: '192837465',
      transactionId: 'TRX-998877',
      amount: 45000,
      currencyCode: 'COP',
      status: TicketPaymentStatus.APPROVED,
      rawResponseCode: '1',
      paidAt: new Date('2026-12-02T19:15:00.000Z'),
      ...overrides,
    });

    it('aprueba el boleto y registra referencia ePayco y fecha de pago bajo bloqueo pesimista', async () => {
      const pendingTicket = createTicket({
        paymentStatus: TicketPaymentStatus.PENDING,
        price: '45000.00',
      });
      const confirmation = makeConfirmation();
      parseAndVerifyConfirmationMock.mockReturnValueOnce(
        confirmation,
      );
      ticketsRepository.findByCodeForUpdate.mockResolvedValueOnce(
        pendingTicket,
      );

      const response = await service.handleEpaycoConfirmation({
        x_id_invoice: 'TKT-M10-L7-ABCDEF12',
      });

      expect(ticketsRepository.findByCodeForUpdate).toHaveBeenCalledWith(
        'TKT-M10-L7-ABCDEF12',
        txManager,
      );
      expect(txManager.save).toHaveBeenCalledWith(
        Ticket,
        expect.objectContaining({
          paymentStatus: TicketPaymentStatus.APPROVED,
          epaycoRef: '192837465',
          epaycoTransactionId: 'TRX-998877',
          paidAt: confirmation.paidAt,
        }),
      );
      expect(response).toEqual({
        received: true,
        idempotent: false,
        ticketId: 90,
        code: 'TKT-M10-L7-ABCDEF12',
        paymentStatus: TicketPaymentStatus.APPROVED,
        epaycoRef: '192837465',
        epaycoTransactionId: 'TRX-998877',
        paidAt: confirmation.paidAt,
      });
    });

    it('marca el boleto como REJECTED sin fecha de pago cuando ePayco rechaza', async () => {
      const pendingTicket = createTicket({
        paymentStatus: TicketPaymentStatus.PENDING,
        price: '45000.00',
      });
      parseAndVerifyConfirmationMock.mockReturnValueOnce(
        makeConfirmation({
          status: TicketPaymentStatus.REJECTED,
          rawResponseCode: '2',
          paidAt: null,
        }),
      );
      ticketsRepository.findByCodeForUpdate.mockResolvedValueOnce(
        pendingTicket,
      );

      const response = await service.handleEpaycoConfirmation({
        x_id_invoice: 'TKT-M10-L7-ABCDEF12',
      });

      expect(txManager.save).toHaveBeenCalledWith(
        Ticket,
        expect.objectContaining({
          paymentStatus: TicketPaymentStatus.REJECTED,
          epaycoRef: '192837465',
          epaycoTransactionId: 'TRX-998877',
          paidAt: null,
        }),
      );
      expect(response).toMatchObject({
        received: true,
        idempotent: false,
        paymentStatus: TicketPaymentStatus.REJECTED,
        paidAt: null,
      });
    });

    it('rechaza firma inválida antes de abrir transacción o modificar la BD', async () => {
      parseAndVerifyConfirmationMock.mockImplementationOnce(() => {
        throw new ApplicationException(
          ErrorCase.UNAUTHORIZED,
          'Firma de confirmación de ePayco inválida',
        );
      });

      await expect(
        service.handleEpaycoConfirmation({ x_signature: 'tampered' }),
      ).rejects.toThrow('Firma de confirmación de ePayco inválida');
      expect(dataSource.transaction).not.toHaveBeenCalled();
      expect(txManager.save).not.toHaveBeenCalled();
    });

    it('rechaza si el monto confirmado por ePayco no coincide con el precio del boleto', async () => {
      const pendingTicket = createTicket({
        paymentStatus: TicketPaymentStatus.PENDING,
        price: '45000.00',
      });
      parseAndVerifyConfirmationMock.mockReturnValueOnce(
        makeConfirmation({ amount: 1000 }),
      );
      ticketsRepository.findByCodeForUpdate.mockResolvedValueOnce(
        pendingTicket,
      );

      await expect(service.handleEpaycoConfirmation({})).rejects.toThrow(
        'monto confirmado por ePayco no coincide',
      );
      expect(txManager.save).not.toHaveBeenCalled();
    });

    it('responde de forma idempotente sin sobrescribir un boleto ya APPROVED o REJECTED', async () => {
      const originalPaidAt = new Date('2026-12-02T18:00:00.000Z');
      const approvedTicket = createTicket({
        paymentStatus: TicketPaymentStatus.APPROVED,
        epaycoRef: '192837465',
        epaycoTransactionId: 'TRX-998877',
        paidAt: originalPaidAt,
        price: '45000.00',
      });

      parseAndVerifyConfirmationMock.mockReturnValueOnce(
        makeConfirmation({
          status: TicketPaymentStatus.APPROVED,
          paidAt: new Date('2026-12-02T20:00:00.000Z'),
        }),
      );
      ticketsRepository.findByCodeForUpdate.mockResolvedValueOnce(
        approvedTicket,
      );

      const firstDup = await service.handleEpaycoConfirmation({});
      expect(firstDup).toEqual({
        received: true,
        idempotent: true,
        ticketId: 90,
        code: 'TKT-M10-L7-ABCDEF12',
        paymentStatus: TicketPaymentStatus.APPROVED,
        epaycoRef: '192837465',
        epaycoTransactionId: 'TRX-998877',
        paidAt: originalPaidAt,
      });
      expect(txManager.save).not.toHaveBeenCalled();

      // Incluso si llegara un webhook tardío REJECTED, no degrada un boleto ya APPROVED.
      parseAndVerifyConfirmationMock.mockReturnValueOnce(
        makeConfirmation({
          status: TicketPaymentStatus.REJECTED,
          rawResponseCode: '2',
          paidAt: null,
        }),
      );
      ticketsRepository.findByCodeForUpdate.mockResolvedValueOnce(
        approvedTicket,
      );

      const lateRejected = await service.handleEpaycoConfirmation({});
      expect(lateRejected).toMatchObject({
        received: true,
        idempotent: true,
        paymentStatus: TicketPaymentStatus.APPROVED,
        paidAt: originalPaidAt,
      });
      expect(txManager.save).not.toHaveBeenCalled();

      // Confirmación duplicada sobre boleto ya REJECTED también es idempotente.
      const rejectedTicket = createTicket({
        paymentStatus: TicketPaymentStatus.REJECTED,
        epaycoRef: '555666',
        epaycoTransactionId: 'TRX-FAIL',
        paidAt: null,
        price: '45000.00',
      });
      parseAndVerifyConfirmationMock.mockReturnValueOnce(
        makeConfirmation({
          status: TicketPaymentStatus.REJECTED,
          gatewayRef: '555666',
          transactionId: 'TRX-FAIL',
          paidAt: null,
        }),
      );
      ticketsRepository.findByCodeForUpdate.mockResolvedValueOnce(
        rejectedTicket,
      );

      const dupRejected = await service.handleEpaycoConfirmation({});
      expect(dupRejected).toMatchObject({
        received: true,
        idempotent: true,
        paymentStatus: TicketPaymentStatus.REJECTED,
      });
      expect(txManager.save).not.toHaveBeenCalled();
    });
  });

  describe('propiedad y eliminación en /me/tickets', () => {
    it('rechaza con 403 al consultar o eliminar un boleto de otro aficionado', async () => {
      fansService.getFanBySecurityUserOrFail.mockResolvedValueOnce(
        createFan({ id: 5 }),
      );
      ticketsRepository.findOneWithRelations.mockResolvedValueOnce(
        createTicket({ fan: createFan({ id: 99 }) }),
      );

      await expect(service.findOneMine(user, 90)).rejects.toThrow(
        'boleto de otro aficionado',
      );

      fansService.getActiveFanBySecurityUserOrFail.mockResolvedValueOnce(
        createFan({ id: 5 }),
      );
      ticketsRepository.findOneWithRelations.mockResolvedValueOnce(
        createTicket({ fan: createFan({ id: 99 }) }),
      );

      await expect(service.removeMine(user, 90)).rejects.toThrow(
        'boleto de otro aficionado',
      );
      expect(ticketRepository.remove).not.toHaveBeenCalled();
    });

    it('bloquea la eliminación si el partido ya inició o finalizó', async () => {
      fansService.getActiveFanBySecurityUserOrFail.mockResolvedValueOnce(
        createFan({ id: 5 }),
      );
      ticketsRepository.findOneWithRelations.mockResolvedValueOnce(
        createTicket({ match: createMatch({ status: MatchStatus.FINISHED }) }),
      );

      await expect(service.removeMine(user, 90)).rejects.toThrow(
        'partido finalizado',
      );
      expect(ticketRepository.remove).not.toHaveBeenCalled();
    });
  });
});
