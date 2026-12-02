import { Controller, Get, Post } from '@nestjs/common';
import {
  UsuarioActual,
  type UsuarioAutenticado,
} from './usuario-actual.decorator.js';

@Controller('auth')
export class AuthController {
  @Post('session')
  sincronizarSesion(@UsuarioActual() usuario: UsuarioAutenticado) {
    return usuario;
  }

  @Get('me')
  obtenerPerfil(@UsuarioActual() usuario: UsuarioAutenticado) {
    return usuario;
  }
}
