import { createHash } from 'node:crypto';
import type { ConfigService } from '@nestjs/config';
import { ApplicationException, ErrorCase } from '../../common/exceptions';
import { TicketPaymentStatus } from '../enums/ticket-payment-status.enum';
import { EpaycoPaymentGateway } from './epayco-payment.gateway';

function makeConfigService(
  overrides: Record<string, string | undefined> = {},
): ConfigService {
  const values: Record<string, string | undefined> = {
    PORT: '3001',
    EPAYCO_PUBLIC_KEY: 'pub_test_123',
    EPAYCO_PRIVATE_KEY: 'priv_secret_999',
    EPAYCO_P_CUST_ID: '100200',
    EPAYCO_P_KEY: 'p_key_secret_abc',
    EPAYCO_TEST: 'true',
    EPAYCO_CONFIRMATION_URL:
      'https://ngrok.example/gestion-deportiva/tickets/epayco/confirmation',
    EPAYCO_RESPONSE_URL: 'http://localhost:3000/boletos/respuesta',
    ...overrides,
  };

  return {
    get: jest.fn((key: string) => values[key]),
  } as unknown as ConfigService;
}

function signEpaycoPayload(params: {
  pCustId: string;
  pKey: string;
  refPayco: string;
  transactionId: string;
  amount: string;
  currencyCode: string;
}): string {
  const raw = `${params.pCustId}^${params.pKey}^${params.refPayco}^${params.transactionId}^${params.amount}^${params.currencyCode}`;
  return createHash('sha256').update(raw).digest('hex');
}

describe('EpaycoPaymentGateway', () => {
  it('construye los parámetros de checkout sin exponer llaves privadas', () => {
    const gateway = new EpaycoPaymentGateway(makeConfigService());

    const payload = gateway.buildCheckoutPayload({
      invoice: 'TKT-M10-L7-ABCDEF12',
      amount: 45000,
      name: 'Boleto Leones vs Tigres',
      description: 'Localidad Tribuna Norte - Partido #10',
      ticketId: 90,
      fanPaymentMethodId: 12,
      paymentMethodType: 'CARD',
      customer: {
        name: 'Sofía Castro',
        email: 'sofia@correo.com',
        documentNumber: '1009988776',
        phone: '3001112233',
      },
    });

    expect(payload).toMatchObject({
      publicKey: 'pub_test_123',
      test: true,
      invoice: 'TKT-M10-L7-ABCDEF12',
      currency: 'COP',
      amount: '45000.00',
      tax: '0',
      taxBase: '45000.00',
      confirmationUrl:
        'https://ngrok.example/gestion-deportiva/tickets/epayco/confirmation',
      responseUrl: 'http://localhost:3000/boletos/respuesta',
      extra1: '90',
      extra2: '12',
      extra3: 'CARD',
    });
    expect(JSON.stringify(payload)).not.toContain('priv_secret_999');
    expect(JSON.stringify(payload)).not.toContain('p_key_secret_abc');
  });

  it('usa http://localhost:3000/boletos/respuesta como fallback cuando EPAYCO_RESPONSE_URL no está definida', () => {
    const gateway = new EpaycoPaymentGateway(
      makeConfigService({ EPAYCO_RESPONSE_URL: undefined }),
    );

    const payload = gateway.buildCheckoutPayload({
      invoice: 'TKT-M10-L7-ABCDEF12',
      amount: 45000,
      name: 'Boleto Leones vs Tigres',
      description: 'Localidad Tribuna Norte - Partido #10',
      ticketId: 90,
      fanPaymentMethodId: 12,
      paymentMethodType: 'CARD',
      customer: {
        name: 'Sofía Castro',
        email: 'sofia@correo.com',
        documentNumber: '1009988776',
        phone: null,
      },
    });

    expect(payload.responseUrl).toBe('http://localhost:3000/boletos/respuesta');
  });

  it('lanza error si falta EPAYCO_PUBLIC_KEY al generar el checkout', () => {
    const gateway = new EpaycoPaymentGateway(
      makeConfigService({ EPAYCO_PUBLIC_KEY: '' }),
    );

    expect(() =>
      gateway.buildCheckoutPayload({
        invoice: 'TKT-M10-L7-ABCDEF12',
        amount: 45000,
        name: 'Boleto',
        description: 'Desc',
        ticketId: 90,
        fanPaymentMethodId: 12,
        paymentMethodType: 'CARD',
        customer: {
          name: 'Sofía Castro',
          email: 'sofia@correo.com',
          documentNumber: '1009988776',
          phone: null,
        },
      }),
    ).toThrow('EPAYCO_PUBLIC_KEY');
  });

  it('verifica firma x_signature válida para pago aprobado (form-urlencoded)', () => {
    const gateway = new EpaycoPaymentGateway(makeConfigService());
    const signature = signEpaycoPayload({
      pCustId: '100200',
      pKey: 'p_key_secret_abc',
      refPayco: '192837465',
      transactionId: 'TRX-998877',
      amount: '45000.00',
      currencyCode: 'COP',
    });

    const result = gateway.parseAndVerifyConfirmation({
      x_cust_id_cliente: '100200',
      x_id_invoice: 'TKT-M10-L7-ABCDEF12',
      x_ref_payco: '192837465',
      x_transaction_id: 'TRX-998877',
      x_amount: '45000.00',
      x_currency_code: 'COP',
      x_cod_response: '1',
      x_transaction_date: '2026-12-02T19:15:00.000Z',
      x_signature: signature.toUpperCase(),
    });

    expect(result).toEqual({
      invoice: 'TKT-M10-L7-ABCDEF12',
      gatewayRef: '192837465',
      transactionId: 'TRX-998877',
      amount: 45000,
      currencyCode: 'COP',
      status: TicketPaymentStatus.APPROVED,
      rawResponseCode: '1',
      paidAt: new Date('2026-12-02T19:15:00.000Z'),
    });
  });

  it.each(['2', '4', '11'])(
    'mapea código de respuesta %s a REJECTED y soporta payload JSON numérico',
    (code) => {
      const gateway = new EpaycoPaymentGateway(makeConfigService());
      const signature = signEpaycoPayload({
        pCustId: '100200',
        pKey: 'p_key_secret_abc',
        refPayco: '555666',
        transactionId: 'TRX-FAIL',
        amount: '45000',
        currencyCode: 'COP',
      });

      const result = gateway.parseAndVerifyConfirmation({
        x_id_invoice: 'TKT-M10-L7-ABCDEF12',
        x_ref_payco: 555666,
        x_transaction_id: 'TRX-FAIL',
        x_amount: 45000,
        x_currency_code: 'COP',
        x_cod_response: Number(code),
        x_signature: signature,
      });

      expect(result.status).toBe(TicketPaymentStatus.REJECTED);
      expect(result.paidAt).toBeNull();
    },
  );

  it('mapea código 3 a PENDING sin fecha de pago', () => {
    const gateway = new EpaycoPaymentGateway(makeConfigService());
    const signature = signEpaycoPayload({
      pCustId: '100200',
      pKey: 'p_key_secret_abc',
      refPayco: '777888',
      transactionId: 'TRX-PEND',
      amount: '45000.00',
      currencyCode: 'COP',
    });

    const result = gateway.parseAndVerifyConfirmation({
      x_id_invoice: 'TKT-M10-L7-ABCDEF12',
      x_ref_payco: '777888',
      x_transaction_id: 'TRX-PEND',
      x_amount: '45000.00',
      x_currency_code: 'COP',
      x_cod_transaction_state: '3',
      x_signature: signature,
    });

    expect(result.status).toBe(TicketPaymentStatus.PENDING);
    expect(result.paidAt).toBeNull();
  });

  it('rechaza con UNAUTHORIZED cuando x_signature o x_cust_id_cliente no coinciden', () => {
    const gateway = new EpaycoPaymentGateway(makeConfigService());
    const validSignature = signEpaycoPayload({
      pCustId: '100200',
      pKey: 'p_key_secret_abc',
      refPayco: '192837465',
      transactionId: 'TRX-998877',
      amount: '45000.00',
      currencyCode: 'COP',
    });

    try {
      gateway.parseAndVerifyConfirmation({
        x_id_invoice: 'TKT-M10-L7-ABCDEF12',
        x_ref_payco: '192837465',
        x_transaction_id: 'TRX-998877',
        x_amount: '45000.00',
        x_currency_code: 'COP',
        x_cod_response: '1',
        x_signature: '0'.repeat(64),
      });
      fail('Debió rechazar la firma inválida');
    } catch (error) {
      expect(error).toBeInstanceOf(ApplicationException);
      expect((error as ApplicationException).errorCase).toBe(
        ErrorCase.UNAUTHORIZED,
      );
    }

    expect(() =>
      gateway.parseAndVerifyConfirmation({
        x_cust_id_cliente: '999999',
        x_id_invoice: 'TKT-M10-L7-ABCDEF12',
        x_ref_payco: '192837465',
        x_transaction_id: 'TRX-998877',
        x_amount: '45000.00',
        x_currency_code: 'COP',
        x_cod_response: '1',
        x_signature: validSignature,
      }),
    ).toThrow('Firma de confirmación de ePayco inválida');
  });

  it('rechaza con INVALID_OPERATION si faltan campos requeridos o el código no es soportado', () => {
    const gateway = new EpaycoPaymentGateway(makeConfigService());

    expect(() =>
      gateway.parseAndVerifyConfirmation({
        x_id_invoice: 'TKT-M10-L7-ABCDEF12',
      }),
    ).toThrow('no incluye todos los campos requeridos');

    const signature = signEpaycoPayload({
      pCustId: '100200',
      pKey: 'p_key_secret_abc',
      refPayco: '192837465',
      transactionId: 'TRX-998877',
      amount: '45000.00',
      currencyCode: 'COP',
    });

    expect(() =>
      gateway.parseAndVerifyConfirmation({
        x_id_invoice: 'TKT-M10-L7-ABCDEF12',
        x_ref_payco: '192837465',
        x_transaction_id: 'TRX-998877',
        x_amount: '45000.00',
        x_currency_code: 'COP',
        x_cod_response: '99',
        x_signature: signature,
      }),
    ).toThrow('Código de respuesta de ePayco no soportado');
  });
});

