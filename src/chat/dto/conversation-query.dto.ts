import { IsOptional, IsString, MaxLength } from 'class-validator';
import { TrimSpaces } from '../../common/validation';

// Filtros de GET /me/conversations (buscador por nombre o correo del otro)
export class ConversationQueryDto {
  @TrimSpaces()
  @IsOptional()
  @IsString({ message: 'El texto de búsqueda debe ser texto' })
  @MaxLength(150, { message: 'La búsqueda no puede superar 150 caracteres' })
  search?: string;
}
