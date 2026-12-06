import type { CallHandler, ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { lastValueFrom, of } from 'rxjs';
import { vi } from 'vitest';
import { AccionAuditoria, Roles } from '../generated/prisma/enums.js';
import { AuditoriaInterceptor } from './auditoria.interceptor.js';
import type { AuditoriaService } from './auditoria.service.js';

function crearCtx(method: string, params: Record<string, string> = {}, body: unknown = {}) {
  const req = {
    method,
    params,
    body,
    originalUrl: '/viajes/42/asignar',
    url: '/viajes/42/asignar',
    path: '/viajes/42/asignar',
    user: {
      IdUsuario: 1,
      Nombre: 'Ricardo Bianchi',
      Mail: 'duenio@remiseriarafaela.com.ar',
      Rol: Roles.Duenio,
    },
  };
  return {
    getHandler: () => ({}),
    getClass: () => ({}),
    switchToHttp: () => ({ getRequest: () => req }),
  } as unknown as ExecutionContext;
}

describe('AuditoriaInterceptor', () => {
  it('registra automáticamente mutaciones en entidades críticas decoradas', async () => {
    const reflector = {
      getAllAndOverride: vi.fn().mockReturnValue({
        entidad: 'Viaje',
        campoId: 'IdViaje',
      }),
    } as unknown as Reflector;
    const registrar = vi.fn().mockResolvedValue(undefined);
    const service = { registrar } as unknown as AuditoriaService;

    const interceptor = new AuditoriaInterceptor(reflector, service);
    const next: CallHandler = {
      handle: () => of({ IdViaje: 42, EstadoViaje: 'Asignado', IdChofer: 3 }),
    };

    await lastValueFrom(
      interceptor.intercept(crearCtx('PATCH', { id: '42' }, { IdChofer: 3 }), next),
    );

    expect(registrar).toHaveBeenCalledWith(
      expect.objectContaining({
        Entidad: 'Viaje',
        EntidadId: '42',
        Accion: AccionAuditoria.MODIFICAR,
        IdUsuario: 1,
        UsuarioNombre: 'Ricardo Bianchi',
        UsuarioRol: Roles.Duenio,
      }),
    );
  });

  it('omite peticiones GET y rutas sin decorador @AuditarEntidad', async () => {
    const reflector = {
      getAllAndOverride: vi.fn().mockReturnValue({
        entidad: 'Viaje',
        campoId: 'IdViaje',
      }),
    } as unknown as Reflector;
    const registrar = vi.fn().mockResolvedValue(undefined);
    const service = { registrar } as unknown as AuditoriaService;

    const interceptor = new AuditoriaInterceptor(reflector, service);
    const next: CallHandler = { handle: () => of([]) };

    await lastValueFrom(interceptor.intercept(crearCtx('GET'), next));
    expect(registrar).not.toHaveBeenCalled();

    const reflectorSinMeta = {
      getAllAndOverride: vi.fn().mockReturnValue(undefined),
    } as unknown as Reflector;
    const interceptor2 = new AuditoriaInterceptor(reflectorSinMeta, service);
    await lastValueFrom(interceptor2.intercept(crearCtx('POST'), next));
    expect(registrar).not.toHaveBeenCalled();
  });
});
