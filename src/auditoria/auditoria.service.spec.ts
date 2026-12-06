import { vi } from 'vitest';
import { AccionAuditoria } from '../generated/prisma/enums.js';
import type { PrismaService } from '../prisma/prisma.service.js';
import { AuditoriaService, sanitizarValorAuditoria } from './auditoria.service.js';

describe('AuditoriaService', () => {
  it('enmascara campos sensibles como Contrasenia al sanitizar detalles', () => {
    const limpio = sanitizarValorAuditoria({
      Nombre: 'Laura',
      Contrasenia: 'secreto123',
      datos: { password: 'abc', Rol: 'Operador' },
    });

    expect(limpio).toEqual({
      Nombre: 'Laura',
      Contrasenia: '[OCULTO]',
      datos: { password: '[OCULTO]', Rol: 'Operador' },
    });
  });

  it('registra en BD con los campos esperados y contraseña oculta', async () => {
    const create = vi.fn().mockResolvedValue({ IdAuditoria: 1 });
    const prisma = { auditoria: { create } } as unknown as PrismaService;
    const service = new AuditoriaService(prisma);

    await service.registrar({
      Entidad: 'Usuario',
      EntidadId: '2',
      Accion: AccionAuditoria.MODIFICAR,
      IdUsuario: 1,
      UsuarioNombre: 'Ricardo Bianchi',
      UsuarioMail: 'duenio@remiseriarafaela.com.ar',
      UsuarioRol: 'Duenio',
      Ruta: '/usuarios/2/contrasenia',
      Metodo: 'PATCH',
      Detalle: { datos: { Contrasenia: '123456' } },
    });

    expect(create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        Entidad: 'Usuario',
        EntidadId: '2',
        Accion: AccionAuditoria.MODIFICAR,
        IdUsuario: 1,
        UsuarioNombre: 'Ricardo Bianchi',
        Detalle: { datos: { Contrasenia: '[OCULTO]' } },
      }),
    });
  });

  it('lista auditorías con filtros y paginación', async () => {
    const findMany = vi.fn().mockResolvedValue([]);
    const count = vi.fn().mockResolvedValue(0);
    const prisma = { auditoria: { findMany, count } } as unknown as PrismaService;
    const service = new AuditoriaService(prisma);

    const res = await service.listar({
      Entidad: 'Viaje',
      Accion: AccionAuditoria.CREAR,
      Pagina: 2,
      Limite: 10,
    });

    expect(res.pagina).toBe(2);
    expect(res.limite).toBe(10);
    expect(findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          Entidad: 'Viaje',
          Accion: AccionAuditoria.CREAR,
        }),
        skip: 10,
        take: 10,
      }),
    );
  });
});
