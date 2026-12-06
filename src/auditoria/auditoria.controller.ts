import { Controller, Get, Query } from '@nestjs/common';
import { RolesPermitidos } from '../auth/roles.decorator.js';
import { Roles } from '../generated/prisma/enums.js';
import { AuditoriaService } from './auditoria.service.js';
import { FiltroAuditoriaDto } from './dto/filtro-auditoria.dto.js';

@RolesPermitidos(Roles.Duenio, Roles.Administrador)
@Controller('auditoria')
export class AuditoriaController {
  constructor(private readonly auditoriaService: AuditoriaService) {}

  @Get()
  listar(@Query() filtro: FiltroAuditoriaDto) {
    return this.auditoriaService.listar(filtro);
  }
}
