import { vi } from 'vitest';
import type { FirebaseService } from '../firebase/firebase.service.js';
import { Roles } from '../generated/prisma/enums.js';
import type { PrismaService } from '../prisma/prisma.service.js';
import { UsuariosService } from './usuarios.service.js';

describe('UsuariosService', () => {
  it('permite que el administrador establezca la contraseña de una cuenta existente en Firebase y MySQL', async () => {
    const existente = {
      IdUsuario: 2,
      Nombre: 'Carla Rinaldi',
      Mail: 'crinaldi@remiseriarafaela.com.ar',
      FirebaseUid: null,
      Rol: Roles.Operador,
      Activo: true,
      CreadoEl: new Date(),
      UltimaModif: new Date(),
    };
    const actualizado = { ...existente, FirebaseUid: 'fb-carla-1' };

    const update = vi.fn().mockResolvedValue(actualizado);
    const prisma = {
      usuario: {
        findFirst: vi.fn().mockResolvedValue(existente),
        update,
      },
    } as unknown as PrismaService;

    const asegurar = vi.fn().mockResolvedValue('fb-carla-1');
    const firebase = {
      estaConfigurado: vi.fn().mockReturnValue(true),
      asegurarUsuarioConContrasenia: asegurar,
    } as unknown as FirebaseService;

    const service = new UsuariosService(prisma, firebase);
    const res = await service.establecerContrasenia(2, 'nuevaClave456');

    expect(res.FirebaseUid).toBe('fb-carla-1');
    expect(asegurar).toHaveBeenCalledWith(
      expect.objectContaining({
        email: 'crinaldi@remiseriarafaela.com.ar',
        password: 'nuevaClave456',
        revocarTokens: true,
      }),
    );
    expect(update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { IdUsuario: 2 },
        data: expect.objectContaining({
          FirebaseUid: 'fb-carla-1',
        }),
      }),
    );
  });
});
