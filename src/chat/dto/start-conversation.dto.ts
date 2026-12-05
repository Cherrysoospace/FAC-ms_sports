import { Transform } from 'class-transformer';
import { IsEmail, IsNotEmpty, IsString, MaxLength } from 'class-validator';

const toTrimmedLowerCase = ({ value }: { value: unknown }): unknown =>
  typeof value === 'string' ? value.trim().toLowerCase() : value;

// POST /me/conversations (criterio 3: se inicia con el correo del destinatario)
export class StartConversationDto {
  @Transform(toTrimmedLowerCase)
  @IsString({ message: 'El correo del destinatario debe ser texto' })
  @IsNotEmpty({ message: 'El correo del destinatario es obligatorio' })
  @MaxLength(150, { message: 'El correo no puede superar 150 caracteres' })
  @IsEmail({}, { message: 'El correo del destinatario no es válido' })
  recipientEmail!: string;
}

// GET /me/conversations/recipient?email= (vista previa antes de "Iniciar chat")
export class RecipientQueryDto {
  @Transform(toTrimmedLowerCase)
  @IsString({ message: 'El correo del destinatario debe ser texto' })
  @IsNotEmpty({ message: 'El correo del destinatario es obligatorio' })
  @MaxLength(150, { message: 'El correo no puede superar 150 caracteres' })
  @IsEmail({}, { message: 'El correo del destinatario no es válido' })
  email!: string;
}
