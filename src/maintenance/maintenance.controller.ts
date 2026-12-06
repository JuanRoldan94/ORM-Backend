import {
  Body,
  Controller,
  ForbiddenException,
  Get,
  Param,
  Patch,
} from '@nestjs/common';
import { AuditarEntidad } from '../auditoria/auditoria.decorator.js';
import { Public } from '../auth/public.decorator.js';
import { RolesPermitidos } from '../auth/roles.decorator.js';
import {
  UsuarioActual,
  type UsuarioAutenticado,
} from '../auth/usuario-actual.decorator.js';
import { Roles } from '../generated/prisma/enums.js';
import { UpdateMaintenanceDto } from './dto/update-maintenance.dto.js';
import { MaintenanceService } from './maintenance.service.js';

@Controller()
export class MaintenanceController {
  constructor(private readonly maintenanceService: MaintenanceService) {}

  // GET /system/maintenance-status (público)
  @Public()
  @Get('system/maintenance-status')
  async getStatus() {
    const checkGlobal = await this.maintenanceService.checkMaintenance('GLOBAL');
    const activeScopes = await this.maintenanceService.getActiveScopes();
    const allScopes = await this.maintenanceService.getAllScopes();

    return {
      global: {
        isActive: checkGlobal.blocked && checkGlobal.scope === 'GLOBAL',
        message: checkGlobal.message,
      },
      activeScopes,
      allScopes,
    };
  }

  // PATCH /admin/maintenance/:scope (protegido para administradores)
  @AuditarEntidad({ entidad: 'MaintenanceScope', campoId: 'scope' })
  @RolesPermitidos(Roles.Duenio, Roles.Administrador)
  @Patch('admin/maintenance/:scope')
  async updateScope(
    @Param('scope') scope: string,
    @Body() dto: UpdateMaintenanceDto,
    @UsuarioActual() usuario?: UsuarioAutenticado,
  ) {
    if (
      !usuario ||
      (usuario.Rol !== Roles.Duenio && usuario.Rol !== Roles.Administrador)
    ) {
      throw new ForbiddenException(
        'Solo los usuarios con rol Dueño o Administrador pueden configurar el modo mantenimiento',
      );
    }

    return this.maintenanceService.updateScope(
      scope.toUpperCase(),
      dto.isActive,
      dto.message,
    );
  }
}
