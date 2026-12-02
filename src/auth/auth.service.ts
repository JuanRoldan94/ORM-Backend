import {
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import type { DecodedIdToken } from 'firebase-admin/auth';
import { Prisma } from '../generated/prisma/client.js';
import { Roles } from '../generated/prisma/enums.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { UsuarioAutenticado } from './usuario-actual.decorator.js';

const SIN_CONTRASENIA = { Contrasenia: true } as const;

@Injectable()
export class AuthService {
  constructor(private readonly prisma: PrismaService) {}

  async sincronizarUsuarioDesdeFirebase(
    decoded: DecodedIdToken,
  ): Promise<UsuarioAutenticado> {
    const email = decoded.email?.trim().toLowerCase();
    if (!email) {
      throw new UnauthorizedException(
        'La cuenta de Firebase no tiene un correo electrónico asociado',
      );
    }

    const existente = await this.prisma.usuario.findFirst({
      where: {
        OR: [{ FirebaseUid: decoded.uid }, { Mail: email }],
      },
      omit: SIN_CONTRASENIA,
    });

    if (existente) {
      if (!existente.Activo) {
        throw new ForbiddenException(
          'Tu cuenta de usuario está desactivada. Contactá a un administrador.',
        );
      }
      if (existente.FirebaseUid !== decoded.uid) {
        return this.prisma.usuario.update({
          where: { IdUsuario: existente.IdUsuario },
          data: { FirebaseUid: decoded.uid },
          omit: SIN_CONTRASENIA,
        });
      }
      return existente;
    }

    // Auto-registro en el primer login como Operador
    const nombreDisplay =
      typeof decoded.name === 'string' && decoded.name.trim().length > 0
        ? decoded.name.trim().slice(0, 191)
        : email.split('@')[0].slice(0, 191);

    try {
      return await this.prisma.usuario.create({
        data: {
          Nombre: nombreDisplay,
          Mail: email.slice(0, 191),
          FirebaseUid: decoded.uid,
          Contrasenia: null,
          Rol: Roles.Operador,
        },
        omit: SIN_CONTRASENIA,
      });
    } catch (error) {
      // Manejo de condición de carrera si dos peticiones llegan juntas en el primer login
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        const creado = await this.prisma.usuario.findFirst({
          where: { OR: [{ FirebaseUid: decoded.uid }, { Mail: email }] },
          omit: SIN_CONTRASENIA,
        });
        if (creado) {
          if (!creado.Activo) {
            throw new ForbiddenException(
              'Tu cuenta de usuario está desactivada. Contactá a un administrador.',
            );
          }
          return creado;
        }
      }
      throw error;
    }
  }
}
