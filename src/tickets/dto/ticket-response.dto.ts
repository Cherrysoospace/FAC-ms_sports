import { MatchStatus } from '../../matches/enums/match-status.enum';
import { PaymentMethodType } from '../../payment-methods/enums/payment-method-type.enum';
import { TicketPaymentStatus } from '../enums/ticket-payment-status.enum';

export class TicketMatchSummaryDto {
  id!: number;
  scheduledAt!: Date;
  status!: MatchStatus;
  homeTeamName!: string;
  awayTeamName!: string;
  venueId!: number;
  venueName!: string;
}

export class TicketLocationSummaryDto {
  id!: number;
  name!: string;
  capacity!: number;
}

export class TicketFanSummaryDto {
  id!: number;
  fullName!: string;
  documentNumber!: string;
  email!: string;
}

export class TicketPaymentMethodSummaryDto {
  id!: number;
  alias!: string;
  reference!: string;
  paymentMethodId!: number;
  paymentMethodName!: string;
  paymentMethodType!: PaymentMethodType;
}

export class TicketResponseDto {
  id!: number;
  code!: string;
  price!: number;
  paymentStatus!: TicketPaymentStatus;
  epaycoRef!: string | null;
  epaycoTransactionId!: string | null;
  paidAt!: Date | null;
  purchasedAt!: Date;
  match!: TicketMatchSummaryDto;
  location!: TicketLocationSummaryDto;
  fan!: TicketFanSummaryDto;
  paymentMethod!: TicketPaymentMethodSummaryDto | null;
}

export class EpaycoCheckoutCustomerDto {
  name!: string;
  email!: string;
  documentNumber!: string;
  phone!: string | null;
}

export class EpaycoCheckoutResponseDto {
  publicKey!: string;
  test!: boolean;
  invoice!: string;
  name!: string;
  description!: string;
  currency!: string;
  amount!: string;
  tax!: string;
  taxBase!: string;
  country!: string;
  lang!: string;
  external!: string;
  confirmationUrl!: string;
  responseUrl!: string;
  extra1!: string;
  extra2!: string;
  extra3!: string;
  customer!: EpaycoCheckoutCustomerDto;
}

export class TicketPurchaseResponseDto extends TicketResponseDto {
  epaycoCheckout!: EpaycoCheckoutResponseDto;
}
