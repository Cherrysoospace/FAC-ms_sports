import { Type } from 'class-transformer';
import { IsInt, IsOptional, Max, Min } from 'class-validator';

// GET /me/conversations/:id/messages: página hacia atrás desde `beforeId`.
export class MessageHistoryQueryDto {
  @Type(() => Number)
  @IsOptional()
  @IsInt({ message: 'beforeId debe ser un entero' })
  @Min(1, { message: 'beforeId debe ser mayor que 0' })
  beforeId?: number;

  @Type(() => Number)
  @IsOptional()
  @IsInt({ message: 'limit debe ser un entero' })
  @Min(1, { message: 'limit debe ser al menos 1' })
  @Max(100, { message: 'limit no puede superar 100' })
  limit?: number;
}
