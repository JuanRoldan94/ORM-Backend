import { ForbiddenException, UnauthorizedException } from '@nestjs/common';
import type { DecodedIdToken } from 'firebase-admin/auth';
import { vi } from 'vitest';
import { Roles } from '../generated/prisma/enums.js';
import type { PrismaService } from '../prisma/prisma.service.js';
import { AuthService } from './auth.service.js';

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

    const service = new AuthService(prisma);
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

    const service = new AuthService(prisma);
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

    const service = new AuthService(prisma);
    await expect(
      service.sincronizarUsuarioDesdeFirebase(crearToken({ email: 'baja@remiseria.com' })),
    ).rejects.toThrow(ForbiddenException);
  });

  it('rechaza tokens sin email', async () => {
    const prisma = { usuario: {} } as unknown as PrismaService;
    const service = new AuthService(prisma);
    await expect(
      service.sincronizarUsuarioDesdeFirebase(crearToken({ email: undefined })),
    ).rejects.toThrow(UnauthorizedException);
  });
});
