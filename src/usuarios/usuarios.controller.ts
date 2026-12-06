import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
} from '@nestjs/common';
import { AuditarEntidad } from '../auditoria/auditoria.decorator.js';
import { EstablecerContraseniaDto } from '../auth/dto/auth-password.dto.js';
import { RolesPermitidos } from '../auth/roles.decorator.js';
import { Roles } from '../generated/prisma/enums.js';
import { MaintenanceScope } from '../maintenance/maintenance.decorator.js';
import { CreateUsuarioDto } from './dto/create-usuario.dto.js';
import { UpdateUsuarioDto } from './dto/update-usuario.dto.js';
import { UsuariosService } from './usuarios.service.js';

@AuditarEntidad({ entidad: 'Usuario', campoId: 'IdUsuario' })
@RolesPermitidos(Roles.Duenio, Roles.Administrador)
@MaintenanceScope('USUARIOS')
@Controller('usuarios')
export class UsuariosController {
  constructor(private readonly usuariosService: UsuariosService) {}

  @Post()
  create(@Body() dto: CreateUsuarioDto) {
    return this.usuariosService.create(dto);
  }

  @Get()
  findAll() {
    return this.usuariosService.findAll();
  }

  @Get(':id')
  findOne(@Param('id', ParseIntPipe) id: number) {
    return this.usuariosService.findOne(id);
  }

  @Patch(':id')
  update(@Param('id', ParseIntPipe) id: number, @Body() dto: UpdateUsuarioDto) {
    return this.usuariosService.update(id, dto);
  }

  @Patch(':id/contrasenia')
  establecerContrasenia(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: EstablecerContraseniaDto,
  ) {
    return this.usuariosService.establecerContrasenia(id, dto.Contrasenia);
  }

  @Delete(':id')
  remove(@Param('id', ParseIntPipe) id: number) {
    return this.usuariosService.remove(id);
  }
}
