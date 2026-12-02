import { OmitType } from '@nestjs/mapped-types';
import { IsEmail, IsNotEmpty, MaxLength } from 'class-validator';
import { NotNullIfPresent } from '../../common/validation';
import { NormalizeEmail } from '../../fans/dto/create-fan.dto';
import { UpdatePlayerDto } from './update-player.dto';

// Autoedición en PATCH /me/player: el jugador no cambia su estado `active`.
export class UpdateMyPlayerDto extends OmitType(UpdatePlayerDto, [
  'active',
] as const) {
  @NormalizeEmail()
  @NotNullIfPresent()
  @MaxLength(150, { message: 'El correo no puede superar los 150 caracteres' })
  @IsEmail({}, { message: 'El correo electrónico no tiene un formato válido' })
  @IsNotEmpty({ message: 'El correo electrónico no puede quedar vacío' })
  email?: string;
}
