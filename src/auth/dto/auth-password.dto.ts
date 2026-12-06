import { IsEmail, IsString, MaxLength, MinLength } from 'class-validator';

export class EstablecerContraseniaDto {
  @IsString()
  @MinLength(6, { message: 'La contraseña debe tener al menos 6 caracteres' })
  @MaxLength(100)
  Contrasenia: string;
}

export class PrepararRecuperacionDto {
  @IsEmail({}, { message: 'Ingresá un correo electrónico válido' })
  @MaxLength(191)
  Mail: string;
}
