import { TicketPaymentStatus } from '../../tickets/enums/ticket-payment-status.enum';

/**
 * Token de inyección para desacoplar `TicketsService` del proveedor de pagos (DIP).
 */
export const PAYMENT_GATEWAY_PORT = Symbol('PAYMENT_GATEWAY_PORT');

export interface PaymentCheckoutCustomer {
  name: string;
  email: string;
  documentNumber: string;
  phone: string | null;
}

export interface PaymentCheckoutRequest {
  invoice: string;
  amount: number;
  name: string;
  description: string;
  ticketId: number;
  fanPaymentMethodId: number | null;
  paymentMethodType: string | null;
  customer: PaymentCheckoutCustomer;
}

export interface PaymentCheckoutPayload {
  publicKey: string;
  test: boolean;
  invoice: string;
  name: string;
  description: string;
  currency: string;
  amount: string;
  tax: string;
  taxBase: string;
  country: string;
  lang: string;
  external: string;
  confirmationUrl: string;
  responseUrl: string;
  extra1: string;
  extra2: string;
  extra3: string;
  customer: PaymentCheckoutCustomer;
}

export interface PaymentConfirmationResult {
  invoice: string;
  gatewayRef: string;
  transactionId: string;
  amount: number;
  currencyCode: string;
  status: TicketPaymentStatus;
  rawResponseCode: string;
  paidAt: Date | null;
}

/**
 * Puerto de pasarela de pago electrónico para checkout y verificación de webhooks (DIP).
 */
export interface IPaymentGateway {
  buildCheckoutPayload(input: PaymentCheckoutRequest): PaymentCheckoutPayload;
  parseAndVerifyConfirmation(
    rawPayload: Record<string, unknown>,
  ): PaymentConfirmationResult;
}

