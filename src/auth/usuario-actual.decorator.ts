import { createParamDecorator, ExecutionContext } from '@nestjs/common';
import type { Request } from 'express';
import type { Roles } from '../generated/prisma/enums.js';

export interface UsuarioAutenticado {
  IdUsuario: number;
  Nombre: string;
  Mail: string;
  FirebaseUid: string | null;
  Rol: Roles;
  Activo: boolean;
  CreadoEl: Date;
  UltimaModif: Date;
}

export const UsuarioActual = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): UsuarioAutenticado | undefined => {
    const req = ctx
      .switchToHttp()
      .getRequest<Request & { user?: UsuarioAutenticado }>();
    return req.user;
  },
);
