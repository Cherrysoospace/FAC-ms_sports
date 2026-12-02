import { TicketPaymentStatus } from '../enums/ticket-payment-status.enum';

export class EpaycoConfirmationResponseDto {
  received!: boolean;
  idempotent!: boolean;
  ticketId!: number;
  code!: string;
  paymentStatus!: TicketPaymentStatus;
  epaycoRef!: string | null;
  epaycoTransactionId!: string | null;
  paidAt!: Date | null;
}

