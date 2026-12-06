import {
  CallHandler,
  ExecutionContext,
  Injectable,
  NestInterceptor,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';
import { Observable, tap } from 'rxjs';
import type { UsuarioAutenticado } from '../auth/usuario-actual.decorator.js';
import { AccionAuditoria } from '../generated/prisma/enums.js';
import { ENTIDADES_CRITICAS } from './auditoria.constants.js';
import {
  AUDITORIA_META_KEY,
  type ConfigAuditoria,
} from './auditoria.decorator.js';
import { AuditoriaService } from './auditoria.service.js';

const METODO_A_ACCION: Record<string, AccionAuditoria | undefined> = {
  POST: AccionAuditoria.CREAR,
  PATCH: AccionAuditoria.MODIFICAR,
  PUT: AccionAuditoria.MODIFICAR,
  DELETE: AccionAuditoria.ELIMINAR,
};

@Injectable()
export class AuditoriaInterceptor implements NestInterceptor {
  constructor(
    private readonly reflector: Reflector,
    private readonly auditoriaService: AuditoriaService,
  ) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const config = this.reflector.getAllAndOverride<ConfigAuditoria | undefined>(
      AUDITORIA_META_KEY,
      [context.getHandler(), context.getClass()],
    );

    if (!config || !ENTIDADES_CRITICAS.includes(config.entidad)) {
      return next.handle();
    }

    const req = context.switchToHttp().getRequest<
      Request & { user?: UsuarioAutenticado }
    >();

    const accion = config.accion ?? METODO_A_ACCION[req.method.toUpperCase()];
    if (!accion) {
      return next.handle();
    }

    return next.handle().pipe(
      tap((respuesta) => {
        const entidadId = this.extraerEntidadId(
          respuesta,
          req,
          config.campoId,
        );
        const usuario = req.user;

        const detalle: Record<string, unknown> = {};
        if (
          req.body &&
          typeof req.body === 'object' &&
          Object.keys(req.body as Record<string, unknown>).length > 0
        ) {
          detalle.datos = req.body;
        }
        const resumen = this.extraerResumen(respuesta);
        if (resumen) {
          detalle.resumen = resumen;
        }

        void this.auditoriaService.registrar({
          Entidad: config.entidad,
          EntidadId: entidadId,
          Accion: accion,
          IdUsuario: usuario?.IdUsuario ?? null,
          UsuarioNombre: usuario?.Nombre ?? 'Sistema',
          UsuarioMail: usuario?.Mail ?? '-',
          UsuarioRol: usuario?.Rol ?? 'Sistema',
          Ruta: req.originalUrl || req.url || req.path,
          Metodo: req.method.toUpperCase(),
          Detalle: Object.keys(detalle).length > 0 ? detalle : undefined,
        });
      }),
    );
  }

  private valorAString(val: unknown): string | null {
    if (
      typeof val === 'string' ||
      typeof val === 'number' ||
      typeof val === 'bigint'
    ) {
      return String(val);
    }
    return null;
  }

  private extraerEntidadId(
    respuesta: unknown,
    req: Request & { user?: UsuarioAutenticado },
    campoId: string,
  ): string {
    if (
      typeof respuesta === 'object' &&
      respuesta !== null &&
      campoId in respuesta
    ) {
      const idResp = this.valorAString(
        (respuesta as Record<string, unknown>)[campoId],
      );
      if (idResp !== null) {
        return idResp;
      }
    }

    const params = req.params as Record<string, unknown> | undefined;
    if (params) {
      for (const candidato of [params[campoId], params.id, params.scope]) {
        const idParam = this.valorAString(candidato);
        if (idParam !== null) return idParam;
      }
    }

    if (req.user?.IdUsuario !== undefined) {
      return String(req.user.IdUsuario);
    }

    return 'N/A';
  }

  private extraerResumen(respuesta: unknown): Record<string, unknown> | null {
    if (typeof respuesta !== 'object' || respuesta === null) return null;
    const obj = respuesta as Record<string, unknown>;
    const clavesRelevantes = [
      'Nombre',
      'Mail',
      'Rol',
      'Patente',
      'EstadoOperativo',
      'EstadoChofer',
      'EstadoViaje',
      'IdChofer',
      'IdVehiculo',
      'IdVehiculoActual',
      'MaxViajes',
      'scope',
      'isActive',
      'Activo',
    ];
    const resumen: Record<string, unknown> = {};
    for (const clave of clavesRelevantes) {
      if (obj[clave] !== undefined) {
        resumen[clave] = obj[clave];
      }
    }
    return Object.keys(resumen).length > 0 ? resumen : null;
  }
}
