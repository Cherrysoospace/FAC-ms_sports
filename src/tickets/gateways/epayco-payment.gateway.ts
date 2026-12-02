import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHash, timingSafeEqual } from 'node:crypto';
import type {
  IPaymentGateway,
  PaymentCheckoutPayload,
  PaymentCheckoutRequest,
  PaymentConfirmationResult,
} from '../../common/contracts';
import { ApplicationException, ErrorCase } from '../../common/exceptions';
import { TicketPaymentStatus } from '../enums/ticket-payment-status.enum';

const EPAYCO_APPROVED_CODE = '1';
const EPAYCO_PENDING_CODE = '3';
const EPAYCO_REJECTED_CODES = new Set([
  '2',
  '4',
  '6',
  '9',
  '10',
  '11',
  '12',
]);

/**
 * Adaptador de ePayco (Checkout + verificación de firma SHA-256 del webhook).
 * Implementa `IPaymentGateway` para mantener desacoplado `TicketsService` (DIP).
 */
@Injectable()
export class EpaycoPaymentGateway implements IPaymentGateway {
  constructor(private readonly configService: ConfigService) {}

  buildCheckoutPayload(input: PaymentCheckoutRequest): PaymentCheckoutPayload {
    const publicKey = this.readConfig('EPAYCO_PUBLIC_KEY');
    if (!publicKey) {
      throw new ApplicationException(
        ErrorCase.INVALID_OPERATION,
        'La integración de ePayco no tiene configurada la variable EPAYCO_PUBLIC_KEY',
      );
    }

    const port = this.readConfig('PORT') || '3001';
    const confirmationUrl =
      this.readConfig('EPAYCO_CONFIRMATION_URL') ||
      `http://localhost:${port}/gestion-deportiva/tickets/epayco/confirmation`;
    const responseUrl =
      this.readConfig('EPAYCO_RESPONSE_URL') ||
      'http://localhost:3000/tickets/payment-response';
    const testMode =
      this.readConfig('EPAYCO_TEST').toLowerCase() !== 'false';

    const formattedAmount = input.amount.toFixed(2);

    return {
      publicKey,
      test: testMode,
      invoice: input.invoice,
      name: input.name,
      description: input.description,
      currency: 'COP',
      amount: formattedAmount,
      tax: '0',
      taxBase: formattedAmount,
      country: 'CO',
      lang: 'es',
      external: 'false',
      confirmationUrl,
      responseUrl,
      extra1: String(input.ticketId),
      extra2:
        input.fanPaymentMethodId !== null
          ? String(input.fanPaymentMethodId)
          : '',
      extra3: input.paymentMethodType ?? '',
      customer: input.customer,
    };
  }

  parseAndVerifyConfirmation(
    rawPayload: Record<string, unknown>,
  ): PaymentConfirmationResult {
    const pCustId = this.readConfig('EPAYCO_P_CUST_ID');
    const pKey = this.readConfig('EPAYCO_P_KEY');
    if (!pCustId || !pKey) {
      throw new ApplicationException(
        ErrorCase.INVALID_OPERATION,
        'La integración de ePayco no tiene configuradas EPAYCO_P_CUST_ID y EPAYCO_P_KEY',
      );
    }

    const invoice = this.readPayloadString(rawPayload, 'x_id_invoice');
    const gatewayRef = this.readPayloadString(rawPayload, 'x_ref_payco');
    const transactionId = this.readPayloadString(rawPayload, 'x_transaction_id');
    const rawAmount = this.readPayloadString(rawPayload, 'x_amount');
    const currencyCode = this.readPayloadString(rawPayload, 'x_currency_code');
    const signature = this.readPayloadString(rawPayload, 'x_signature');
    const rawResponseCode =
      this.readPayloadString(rawPayload, 'x_cod_response') ||
      this.readPayloadString(rawPayload, 'x_cod_transaction_state');

    if (
      !invoice ||
      !gatewayRef ||
      !transactionId ||
      !rawAmount ||
      !currencyCode ||
      !signature ||
      !rawResponseCode
    ) {
      throw new ApplicationException(
        ErrorCase.INVALID_OPERATION,
        'La confirmación de ePayco no incluye todos los campos requeridos',
      );
    }

    const amount = Number(rawAmount);
    if (!Number.isFinite(amount) || amount < 0) {
      throw new ApplicationException(
        ErrorCase.INVALID_OPERATION,
        'El monto recibido en la confirmación de ePayco no es válido',
      );
    }

    const custIdFromPayload = this.readPayloadString(
      rawPayload,
      'x_cust_id_cliente',
    );
    if (custIdFromPayload && custIdFromPayload !== pCustId) {
      throw new ApplicationException(
        ErrorCase.UNAUTHORIZED,
        'Firma de confirmación de ePayco inválida',
      );
    }

    const expectedSignature = this.computeSignature(
      pCustId,
      pKey,
      gatewayRef,
      transactionId,
      rawAmount,
      currencyCode,
    );
    if (!this.signaturesMatch(signature, expectedSignature)) {
      throw new ApplicationException(
        ErrorCase.UNAUTHORIZED,
        'Firma de confirmación de ePayco inválida',
      );
    }

    const status = this.mapResponseCode(rawResponseCode);
    const paidAt =
      status === TicketPaymentStatus.APPROVED
        ? this.parseTransactionDate(
            this.readPayloadString(rawPayload, 'x_transaction_date'),
          )
        : null;

    return {
      invoice,
      gatewayRef,
      transactionId,
      amount,
      currencyCode,
      status,
      rawResponseCode,
      paidAt,
    };
  }

  private computeSignature(
    pCustId: string,
    pKey: string,
    refPayco: string,
    transactionId: string,
    rawAmount: string,
    currencyCode: string,
  ): string {
    const raw = `${pCustId}^${pKey}^${refPayco}^${transactionId}^${rawAmount}^${currencyCode}`;
    return createHash('sha256').update(raw).digest('hex');
  }

  private signaturesMatch(received: string, expected: string): boolean {
    const receivedBuf = Buffer.from(received.toLowerCase(), 'utf8');
    const expectedBuf = Buffer.from(expected.toLowerCase(), 'utf8');
    if (receivedBuf.length !== expectedBuf.length) {
      return false;
    }
    return timingSafeEqual(receivedBuf, expectedBuf);
  }

  private mapResponseCode(code: string): TicketPaymentStatus {
    if (code === EPAYCO_APPROVED_CODE) {
      return TicketPaymentStatus.APPROVED;
    }
    if (code === EPAYCO_PENDING_CODE) {
      return TicketPaymentStatus.PENDING;
    }
    if (EPAYCO_REJECTED_CODES.has(code)) {
      return TicketPaymentStatus.REJECTED;
    }
    throw new ApplicationException(
      ErrorCase.INVALID_OPERATION,
      `Código de respuesta de ePayco no soportado: ${code}`,
    );
  }

  private parseTransactionDate(rawDate: string): Date {
    if (!rawDate) {
      return new Date();
    }
    const parsed = new Date(rawDate);
    return Number.isNaN(parsed.getTime()) ? new Date() : parsed;
  }

  private readConfig(key: string): string {
    const value = this.configService.get<string>(key);
    return typeof value === 'string' ? value.trim() : '';
  }

  private readPayloadString(
    payload: Record<string, unknown>,
    key: string,
  ): string {
    const value = payload?.[key];
    if (typeof value === 'string') {
      return value.trim();
    }
    if (typeof value === 'number' && Number.isFinite(value)) {
      return String(value);
    }
    return '';
  }
}

