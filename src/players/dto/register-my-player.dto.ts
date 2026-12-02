import { IsEmail, IsOptional, MaxLength } from 'class-validator';
import { NormalizeEmail } from '../../fans/dto/create-fan.dto';
import { CreatePlayerDto } from './create-player.dto';

// Autorregistro en POST /me/player. El securityUserId sale del JWT.
export class RegisterMyPlayerDto extends CreatePlayerDto {
  // Si no se envía en el cuerpo, se toma el email del token JWT.
  @NormalizeEmail()
  @IsOptional()
  @MaxLength(150, { message: 'El correo no puede superar los 150 caracteres' })
  @IsEmail({}, { message: 'El correo electrónico no tiene un formato válido' })
  email?: string;
}
