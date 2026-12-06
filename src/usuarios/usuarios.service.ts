import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { hashContrasenia } from '../common/contrasenia.js';
import { FirebaseService } from '../firebase/firebase.service.js';
import { Roles } from '../generated/prisma/enums.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { CreateUsuarioDto } from './dto/create-usuario.dto.js';
import { UpdateUsuarioDto } from './dto/update-usuario.dto.js';

// La contraseña nunca sale en las respuestas.
const SIN_CONTRASENIA = { Contrasenia: true } as const;

@Injectable()
export class UsuariosService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly firebaseService: FirebaseService,
  ) {}

  async create(dto: CreateUsuarioDto) {
    const { Contrasenia, Mail, Nombre, ...datos } = dto;
    const mailNormalizado = Mail.trim().toLowerCase();

    const firebaseUid = this.firebaseService.estaConfigurado()
      ? await this.firebaseService.asegurarUsuarioConContrasenia({
          email: mailNormalizado,
          password: Contrasenia,
          displayName: Nombre.trim(),
        })
      : null;

    return this.prisma.usuario.create({
      data: {
        ...datos,
        Nombre: Nombre.trim(),
        Mail: mailNormalizado,
        Contrasenia: await hashContrasenia(Contrasenia),
        ...(firebaseUid ? { FirebaseUid: firebaseUid } : {}),
      },
      omit: SIN_CONTRASENIA,
    });
  }

  findAll() {
    return this.prisma.usuario.findMany({
      where: { Activo: true },
      omit: SIN_CONTRASENIA,
      orderBy: { IdUsuario: 'asc' },
    });
  }

  async findOne(id: number) {
    const usuario = await this.prisma.usuario.findFirst({
      where: { IdUsuario: id, Activo: true },
      omit: SIN_CONTRASENIA,
    });
    if (!usuario) {
      throw new NotFoundException(`No existe un usuario con id ${id}`);
    }
    return usuario;
  }

  async update(id: number, dto: UpdateUsuarioDto) {
    const actual = await this.findOne(id);
    const { Contrasenia, Mail, Nombre, ...datos } = dto;
    const mailFinal = Mail ? Mail.trim().toLowerCase() : actual.Mail;
    const nombreFinal = Nombre ? Nombre.trim() : actual.Nombre;

    let firebaseUid = actual.FirebaseUid;
    if (Contrasenia && this.firebaseService.estaConfigurado()) {
      firebaseUid = await this.firebaseService.asegurarUsuarioConContrasenia({
        uid: actual.FirebaseUid,
        email: mailFinal,
        password: Contrasenia,
        displayName: nombreFinal,
        revocarTokens: true,
      });
    } else if (actual.FirebaseUid && (Mail || Nombre)) {
      await this.firebaseService.actualizarPerfilEnFirebase({
        uid: actual.FirebaseUid,
        email: Mail ? mailFinal : undefined,
        displayName: Nombre ? nombreFinal : undefined,
      });
    }

    return this.prisma.usuario.update({
      where: { IdUsuario: id },
      data: {
        ...datos,
        ...(Mail ? { Mail: mailFinal } : {}),
        ...(Nombre ? { Nombre: nombreFinal } : {}),
        ...(firebaseUid !== actual.FirebaseUid ? { FirebaseUid: firebaseUid } : {}),
        ...(Contrasenia ? { Contrasenia: await hashContrasenia(Contrasenia) } : {}),
      },
      omit: SIN_CONTRASENIA,
    });
  }

  async establecerContrasenia(id: number, nuevaContrasenia: string) {
    const usuario = await this.findOne(id);
    const firebaseUid = await this.firebaseService.asegurarUsuarioConContrasenia({
      uid: usuario.FirebaseUid,
      email: usuario.Mail,
      password: nuevaContrasenia,
      displayName: usuario.Nombre,
      revocarTokens: true,
    });

    return this.prisma.usuario.update({
      where: { IdUsuario: id },
      data: {
        Contrasenia: await hashContrasenia(nuevaContrasenia),
        ...(usuario.FirebaseUid !== firebaseUid ? { FirebaseUid: firebaseUid } : {}),
      },
      omit: SIN_CONTRASENIA,
    });
  }

  async remove(id: number) {
    const usuario = await this.findOne(id);
    if (usuario.Rol === Roles.Duenio || usuario.Rol === Roles.Administrador) {
      const adminsRestantes = await this.prisma.usuario.count({
        where: {
          Activo: true,
          Rol: { in: [Roles.Duenio, Roles.Administrador] },
          IdUsuario: { not: id },
        },
      });
      if (adminsRestantes === 0) {
        throw new ConflictException(
          'No se puede desactivar al único usuario con rol Dueño o Administrador del sistema',
        );
      }
    }

    if (usuario.FirebaseUid) {
      await this.firebaseService.deshabilitarUsuario(usuario.FirebaseUid);
    }

    return this.prisma.usuario.update({
      where: { IdUsuario: id },
      data: { Activo: false },
      omit: SIN_CONTRASENIA,
    });
  }
}
