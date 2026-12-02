import {
  ExecutionContext,
  ForbiddenException,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { vi } from 'vitest';
import type { FirebaseService } from '../firebase/firebase.service.js';
import { Roles } from '../generated/prisma/enums.js';
import { AuthGuard } from './auth.guard.js';
import type { AuthService } from './auth.service.js';
import { IS_PUBLIC_KEY } from './public.decorator.js';
import { ROLES_PERMITIDOS_KEY } from './roles.decorator.js';

function crearContexto(headers: Record<string, string> = {}) {
  const req: { headers: Record<string, string>; user?: unknown } = { headers };
  return {
    req,
    context: {
      getHandler: () => ({}),
      getClass: () => ({}),
      switchToHttp: () => ({
        getRequest: () => req,
      }),
    } as unknown as ExecutionContext,
  };
}

describe('AuthGuard', () => {
  it('permite rutas marcadas como @Public() sin token', async () => {
    const reflector = {
      getAllAndOverride: vi.fn().mockReturnValue(true),
    } as unknown as Reflector;
    const guard = new AuthGuard(
      reflector,
      {} as FirebaseService,
      {} as AuthService,
    );
    const { context } = crearContexto();

    await expect(guard.canActivate(context)).resolves.toBe(true);
  });

  it('rechaza peticiones sin header Authorization Bearer', async () => {
    const reflector = {
      getAllAndOverride: vi.fn().mockReturnValue(false),
    } as unknown as Reflector;
    const guard = new AuthGuard(
      reflector,
      {} as FirebaseService,
      {} as AuthService,
    );
    const { context } = crearContexto();

    await expect(guard.canActivate(context)).rejects.toThrow(UnauthorizedException);
  });

  it('adjunta req.user desde MySQL y valida roles permitidos', async () => {
    const reflector = {
      getAllAndOverride: vi.fn((key: string) => {
        if (key === IS_PUBLIC_KEY) return false;
        if (key === ROLES_PERMITIDOS_KEY) return [Roles.Administrador, Roles.Duenio];
        return undefined;
      }),
    } as unknown as Reflector;

    const firebaseService = {
      verifyIdToken: vi.fn().mockResolvedValue({ uid: 'u1', email: 'op@test.com' }),
    } as unknown as FirebaseService;

    const authService = {
      sincronizarUsuarioDesdeFirebase: vi.fn().mockResolvedValue({
        IdUsuario: 5,
        Mail: 'op@test.com',
        Rol: Roles.Operador,
        Activo: true,
      }),
    } as unknown as AuthService;

    const guard = new AuthGuard(reflector, firebaseService, authService);
    const { context, req } = crearContexto({ authorization: 'Bearer token-valido' });

    await expect(guard.canActivate(context)).rejects.toThrow(ForbiddenException);
    expect(req.user).toMatchObject({ IdUsuario: 5, Rol: Roles.Operador });
  });
});
