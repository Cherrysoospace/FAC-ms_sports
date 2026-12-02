import { Type } from 'class-transformer';
import { IsInt, IsNumber, Max, Min } from 'class-validator';

// Compra de boleto del aficionado autenticado con pago ePayco (POST /me/tickets).
export class PurchaseTicketDto {
  @Type(() => Number)
  @Min(1, { message: 'El identificador del partido no es válido' })
  @IsInt({ message: 'El partido es obligatorio y debe ser un número entero' })
  matchId!: number;

  @Type(() => Number)
  @Min(1, { message: 'El identificador de la localidad no es válido' })
  @IsInt({
    message: 'La localidad es obligatoria y debe ser un número entero',
  })
  locationId!: number;

  @Type(() => Number)
  @Min(1, { message: 'El identificador del método de pago no es válido' })
  @IsInt({
    message: 'El método de pago es obligatorio y debe ser un número entero',
  })
  fanPaymentMethodId!: number;

  @Type(() => Number)
  @Max(99999999.99, {
    message: 'El precio del boleto supera el máximo permitido',
  })
  @Min(1, { message: 'El precio del boleto debe ser mayor a 0' })
  @IsNumber(
    { maxDecimalPlaces: 2 },
    { message: 'El precio del boleto debe ser un número válido' },
  )
  price!: number;
}
