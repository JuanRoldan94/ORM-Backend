import { randomBytes } from 'node:crypto';
import {
  ForbiddenException,
  Injectable,
  Optional,
  UnauthorizedException,
} from '@nestjs/common';
import type { DecodedIdToken } from 'firebase-admin/auth';
import { AuditoriaService } from '../auditoria/auditoria.service.js';
import { hashContrasenia } from '../common/contrasenia.js';
import { FirebaseService } from '../firebase/firebase.service.js';
import { Prisma } from '../generated/prisma/client.js';
import { AccionAuditoria, Roles } from '../generated/prisma/enums.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { UsuarioAutenticado } from './usuario-actual.decorator.js';

const SIN_CONTRASENIA = { Contrasenia: true } as const;

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly firebaseService: FirebaseService,
    @Optional() private readonly auditoriaService?: AuditoriaService,
  ) {}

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
      const nuevoUsuario = await this.prisma.usuario.create({
        data: {
          Nombre: nombreDisplay,
          Mail: email.slice(0, 191),
          FirebaseUid: decoded.uid,
          Contrasenia: null,
          Rol: Roles.Operador,
        },
        omit: SIN_CONTRASENIA,
      });
      await this.auditoriaService?.registrar({
        Entidad: 'Usuario',
        EntidadId: String(nuevoUsuario.IdUsuario),
        Accion: AccionAuditoria.CREAR,
        IdUsuario: nuevoUsuario.IdUsuario,
        UsuarioNombre: nuevoUsuario.Nombre,
        UsuarioMail: nuevoUsuario.Mail,
        UsuarioRol: nuevoUsuario.Rol,
        Ruta: '/auth/session',
        Metodo: 'POST',
        Detalle: {
          origen: 'Auto-registro Firebase Auth',
          resumen: {
            Nombre: nuevoUsuario.Nombre,
            Mail: nuevoUsuario.Mail,
            Rol: nuevoUsuario.Rol,
          },
        },
      });
      return nuevoUsuario;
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

  async establecerMiContrasenia(
    usuario: UsuarioAutenticado,
    nuevaContrasenia: string,
  ): Promise<{ ok: true }> {
    const firebaseUid =
      await this.firebaseService.asegurarUsuarioConContrasenia({
        uid: usuario.FirebaseUid,
        email: usuario.Mail,
        password: nuevaContrasenia,
        displayName: usuario.Nombre,
        revocarTokens: false,
      });

    await this.prisma.usuario.update({
      where: { IdUsuario: usuario.IdUsuario },
      data: {
        Contrasenia: await hashContrasenia(nuevaContrasenia),
        ...(usuario.FirebaseUid !== firebaseUid ? { FirebaseUid: firebaseUid } : {}),
      },
    });

    return { ok: true };
  }

  async prepararRecuperacion(mail: string): Promise<{ ok: true }> {
    const emailNormalizado = mail.trim().toLowerCase();
    const usuario = await this.prisma.usuario.findFirst({
      where: { Mail: emailNormalizado, Activo: true },
    });

    if (usuario && !usuario.FirebaseUid && this.firebaseService.estaConfigurado()) {
      const claveTemporal = randomBytes(24).toString('base64url');
      const firebaseUid =
        await this.firebaseService.asegurarUsuarioConContrasenia({
          email: usuario.Mail,
          password: claveTemporal,
          displayName: usuario.Nombre,
        });
      await this.prisma.usuario.update({
        where: { IdUsuario: usuario.IdUsuario },
        data: { FirebaseUid: firebaseUid },
      });
    }

    return { ok: true };
  }
}
