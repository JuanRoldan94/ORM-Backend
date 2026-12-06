import { Body, Controller, Get, Patch, Post } from '@nestjs/common';
import { AuditarEntidad } from '../auditoria/auditoria.decorator.js';
import { AccionAuditoria } from '../generated/prisma/enums.js';
import { AuthService } from './auth.service.js';
import {
  EstablecerContraseniaDto,
  PrepararRecuperacionDto,
} from './dto/auth-password.dto.js';
import { Public } from './public.decorator.js';
import {
  UsuarioActual,
  type UsuarioAutenticado,
} from './usuario-actual.decorator.js';

@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Post('session')
  sincronizarSesion(@UsuarioActual() usuario: UsuarioAutenticado) {
    return usuario;
  }

  @Get('me')
  obtenerPerfil(@UsuarioActual() usuario: UsuarioAutenticado) {
    return usuario;
  }

  @AuditarEntidad({
    entidad: 'Usuario',
    campoId: 'IdUsuario',
    accion: AccionAuditoria.MODIFICAR,
  })
  @Patch('contrasenia')
  establecerMiContrasenia(
    @UsuarioActual() usuario: UsuarioAutenticado,
    @Body() dto: EstablecerContraseniaDto,
  ) {
    return this.authService.establecerMiContrasenia(usuario, dto.Contrasenia);
  }

  @Public()
  @Post('preparar-recuperacion')
  prepararRecuperacion(@Body() dto: PrepararRecuperacionDto) {
    return this.authService.prepararRecuperacion(dto.Mail);
  }
}
