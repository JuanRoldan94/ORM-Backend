import { ForbiddenException, UnauthorizedException } from '@nestjs/common';
import type { DecodedIdToken } from 'firebase-admin/auth';
import { vi } from 'vitest';
import type { FirebaseService } from '../firebase/firebase.service.js';
import { Roles } from '../generated/prisma/enums.js';
import type { PrismaService } from '../prisma/prisma.service.js';
import { AuthService } from './auth.service.js';

const firebaseMock = {
  estaConfigurado: vi.fn().mockReturnValue(true),
  asegurarUsuarioConContrasenia: vi.fn().mockResolvedValue('fb-uid-123'),
} as unknown as FirebaseService;

function crearToken(overrides: Partial<DecodedIdToken> = {}): DecodedIdToken {
  return {
    uid: 'fb-uid-123',
    email: 'nuevo@remiseria.com',
    name: 'Nuevo Operador',
    aud: 'test',
    auth_time: 0,
    exp: 0,
    firebase: { identities: {}, sign_in_provider: 'password' },
    iat: 0,
    iss: 'test',
    sub: 'fb-uid-123',
    ...overrides,
  };
}

describe('AuthService', () => {
  it('auto-registra un usuario nuevo como Operador en su primer login', async () => {
    const usuarioCreado = {
      IdUsuario: 10,
      Nombre: 'Nuevo Operador',
      Mail: 'nuevo@remiseria.com',
      FirebaseUid: 'fb-uid-123',
      Rol: Roles.Operador,
      Activo: true,
      CreadoEl: new Date(),
      UltimaModif: new Date(),
    };

    const create = vi.fn().mockResolvedValue(usuarioCreado);
    const prisma = {
      usuario: {
        findFirst: vi.fn().mockResolvedValue(null),
        create,
        update: vi.fn(),
      },
    } as unknown as PrismaService;

    const service = new AuthService(prisma, firebaseMock);
    const resultado = await service.sincronizarUsuarioDesdeFirebase(crearToken());

    expect(resultado).toEqual(usuarioCreado);
    expect(create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          Mail: 'nuevo@remiseria.com',
          FirebaseUid: 'fb-uid-123',
          Rol: Roles.Operador,
          Contrasenia: null,
        }),
      }),
    );
  });

  it('vincula FirebaseUid a un usuario existente por Mail conservando su Rol real', async () => {
    const adminExistente = {
      IdUsuario: 1,
      Nombre: 'Ricardo Bianchi',
      Mail: 'duenio@remiseriarafaela.com.ar',
      FirebaseUid: null,
      Rol: Roles.Duenio,
      Activo: true,
      CreadoEl: new Date(),
      UltimaModif: new Date(),
    };
    const adminVinculado = { ...adminExistente, FirebaseUid: 'fb-admin-1' };

    const update = vi.fn().mockResolvedValue(adminVinculado);
    const create = vi.fn();
    const prisma = {
      usuario: {
        findFirst: vi.fn().mockResolvedValue(adminExistente),
        update,
        create,
      },
    } as unknown as PrismaService;

    const service = new AuthService(prisma, firebaseMock);
    const resultado = await service.sincronizarUsuarioDesdeFirebase(
      crearToken({ uid: 'fb-admin-1', email: 'duenio@remiseriarafaela.com.ar' }),
    );

    expect(resultado.Rol).toBe(Roles.Duenio);
    expect(resultado.FirebaseUid).toBe('fb-admin-1');
    expect(update).toHaveBeenCalledTimes(1);
    expect(create).not.toHaveBeenCalled();
  });

  it('rechaza usuarios desactivados en MySQL', async () => {
    const prisma = {
      usuario: {
        findFirst: vi.fn().mockResolvedValue({
          IdUsuario: 3,
          Mail: 'baja@remiseria.com',
          Activo: false,
          Rol: Roles.Operador,
        }),
      },
    } as unknown as PrismaService;

    const service = new AuthService(prisma, firebaseMock);
    await expect(
      service.sincronizarUsuarioDesdeFirebase(crearToken({ email: 'baja@remiseria.com' })),
    ).rejects.toThrow(ForbiddenException);
  });

  it('rechaza tokens sin email', async () => {
    const prisma = { usuario: {} } as unknown as PrismaService;
    const service = new AuthService(prisma, firebaseMock);
    await expect(
      service.sincronizarUsuarioDesdeFirebase(crearToken({ email: undefined })),
    ).rejects.toThrow(UnauthorizedException);
  });

  it('permite que el usuario autenticado establezca o cambie su contraseña en Firebase y MySQL', async () => {
    const update = vi.fn().mockResolvedValue({});
    const prisma = { usuario: { update } } as unknown as PrismaService;
    const asegurar = vi.fn().mockResolvedValue('fb-uid-nuevo');
    const fb = {
      estaConfigurado: vi.fn().mockReturnValue(true),
      asegurarUsuarioConContrasenia: asegurar,
    } as unknown as FirebaseService;

    const service = new AuthService(prisma, fb);
    const res = await service.establecerMiContrasenia(
      {
        IdUsuario: 5,
        Nombre: 'Operador',
        Mail: 'op@test.com',
        FirebaseUid: null,
        Rol: Roles.Operador,
        Activo: true,
        CreadoEl: new Date(),
        UltimaModif: new Date(),
      },
      'nuevaClave123',
    );

    expect(res).toEqual({ ok: true });
    expect(asegurar).toHaveBeenCalledWith(
      expect.objectContaining({
        email: 'op@test.com',
        password: 'nuevaClave123',
      }),
    );
    expect(update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { IdUsuario: 5 },
        data: expect.objectContaining({
          FirebaseUid: 'fb-uid-nuevo',
        }),
      }),
    );
  });

  it('prepara usuario en Firebase para recuperación si ya existía en MySQL sin FirebaseUid', async () => {
    const update = vi.fn().mockResolvedValue({});
    const prisma = {
      usuario: {
        findFirst: vi.fn().mockResolvedValue({
          IdUsuario: 1,
          Nombre: 'Dueño',
          Mail: 'duenio@remiseriarafaela.com.ar',
          FirebaseUid: null,
          Activo: true,
        }),
        update,
      },
    } as unknown as PrismaService;
    const asegurar = vi.fn().mockResolvedValue('fb-seed-1');
    const fb = {
      estaConfigurado: vi.fn().mockReturnValue(true),
      asegurarUsuarioConContrasenia: asegurar,
    } as unknown as FirebaseService;

    const service = new AuthService(prisma, fb);
    const res = await service.prepararRecuperacion('DUENIO@remiseriarafaela.com.ar');

    expect(res).toEqual({ ok: true });
    expect(asegurar).toHaveBeenCalledTimes(1);
    expect(update).toHaveBeenCalledWith({
      where: { IdUsuario: 1 },
      data: { FirebaseUid: 'fb-seed-1' },
    });
  });
});
