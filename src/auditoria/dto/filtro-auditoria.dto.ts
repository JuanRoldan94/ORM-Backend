import { Type } from 'class-transformer';
import {
  IsEnum,
  IsIn,
  IsInt,
  IsISO8601,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { AccionAuditoria } from '../../generated/prisma/enums.js';
import { ENTIDADES_CRITICAS } from '../auditoria.constants.js';

export class FiltroAuditoriaDto {
  @IsOptional()
  @IsIn([...ENTIDADES_CRITICAS])
  Entidad?: string;

  @IsOptional()
  @IsEnum(AccionAuditoria)
  Accion?: AccionAuditoria;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  IdUsuario?: number;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  Busqueda?: string;

  @IsOptional()
  @IsISO8601()
  Desde?: string;

  @IsOptional()
  @IsISO8601()
  Hasta?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  Pagina?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(200)
  Limite?: number;
}
