import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';
import { FirebaseService } from '../firebase/firebase.service.js';
import { Roles } from '../generated/prisma/enums.js';
import { AuthService } from './auth.service.js';
import { IS_PUBLIC_KEY } from './public.decorator.js';
import { ROLES_PERMITIDOS_KEY } from './roles.decorator.js';
import type { UsuarioAutenticado } from './usuario-actual.decorator.js';

@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly firebaseService: FirebaseService,
    private readonly authService: AuthService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const esPublica = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (esPublica) {
      return true;
    }

    const req = context
      .switchToHttp()
      .getRequest<Request & { user?: UsuarioAutenticado }>();

    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      throw new UnauthorizedException(
        'Falta el token de autenticación (Authorization: Bearer <token>)',
      );
    }

    const idToken = authHeader.slice(7).trim();
    if (!idToken) {
      throw new UnauthorizedException('Token de autenticación vacío');
    }

    let decoded;
    try {
      decoded = await this.firebaseService.verifyIdToken(idToken);
    } catch (error) {
      if (error instanceof UnauthorizedException) throw error;
      if (
        typeof error === 'object' &&
        error !== null &&
        'getStatus' in error &&
        typeof (error as { getStatus: () => number }).getStatus === 'function'
      ) {
        throw error;
      }
      throw new UnauthorizedException(
        'Token de Firebase inválido o expirado. Volvé a iniciar sesión.',
      );
    }

    const usuario = await this.authService.sincronizarUsuarioDesdeFirebase(decoded);
    req.user = usuario;

    const rolesPermitidos = this.reflector.getAllAndOverride<Roles[]>(
      ROLES_PERMITIDOS_KEY,
      [context.getHandler(), context.getClass()],
    );

    if (
      rolesPermitidos &&
      rolesPermitidos.length > 0 &&
      !rolesPermitidos.includes(usuario.Rol)
    ) {
      throw new ForbiddenException(
        'No tenés permisos suficientes para realizar esta acción',
      );
    }

    return true;
  }
}
