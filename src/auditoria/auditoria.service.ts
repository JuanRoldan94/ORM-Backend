import { Injectable, Logger } from '@nestjs/common';
import { Prisma } from '../generated/prisma/client.js';
import type { AccionAuditoria } from '../generated/prisma/enums.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { CAMPOS_SENSIBLES, ENTIDADES_CRITICAS } from './auditoria.constants.js';
import type { FiltroAuditoriaDto } from './dto/filtro-auditoria.dto.js';

export interface RegistrarAuditoriaInput {
  Entidad: string;
  EntidadId: string;
  Accion: AccionAuditoria;
  IdUsuario?: number | null;
  UsuarioNombre: string;
  UsuarioMail: string;
  UsuarioRol: string;
  Ruta: string;
  Metodo: string;
  Detalle?: Record<string, unknown>;
}

export function sanitizarValorAuditoria(valor: unknown): unknown {
  if (valor === null || valor === undefined) return valor;
  if (valor instanceof Date) return valor.toISOString();
  if (Array.isArray(valor)) {
    return valor.slice(0, 30).map((item) => sanitizarValorAuditoria(item));
  }
  if (typeof valor === 'object') {
    const salida: Record<string, unknown> = {};
    for (const [clave, val] of Object.entries(valor as Record<string, unknown>)) {
      if (val === undefined || typeof val === 'function') continue;
      salida[clave] = CAMPOS_SENSIBLES.has(clave)
        ? '[OCULTO]'
        : sanitizarValorAuditoria(val);
    }
    return salida;
  }
  return valor;
}

@Injectable()
export class AuditoriaService {
  private readonly logger = new Logger(AuditoriaService.name);

  constructor(private readonly prisma: PrismaService) {}

  async registrar(datos: RegistrarAuditoriaInput): Promise<void> {
    try {
      const detalleLimpio = datos.Detalle
        ? (sanitizarValorAuditoria(datos.Detalle) as Prisma.InputJsonValue)
        : undefined;

      await this.prisma.auditoria.create({
        data: {
          Entidad: datos.Entidad,
          EntidadId: datos.EntidadId,
          Accion: datos.Accion,
          IdUsuario: datos.IdUsuario ?? null,
          UsuarioNombre: datos.UsuarioNombre,
          UsuarioMail: datos.UsuarioMail,
          UsuarioRol: datos.UsuarioRol,
          Ruta: datos.Ruta.slice(0, 191),
          Metodo: datos.Metodo,
          ...(detalleLimpio !== undefined ? { Detalle: detalleLimpio } : {}),
        },
      });
    } catch (error) {
      this.logger.error(
        `No se pudo registrar auditoría (${datos.Accion} ${datos.Entidad} #${datos.EntidadId})`,
        error,
      );
    }
  }

  async listar(filtro: FiltroAuditoriaDto) {
    const limite = filtro.Limite ?? 50;
    const pagina = filtro.Pagina ?? 1;
    const skip = (pagina - 1) * limite;

    const where: Prisma.AuditoriaWhereInput = {};

    if (filtro.Entidad) {
      where.Entidad = filtro.Entidad;
    }
    if (filtro.Accion) {
      where.Accion = filtro.Accion;
    }
    if (filtro.IdUsuario) {
      where.IdUsuario = filtro.IdUsuario;
    }

    if (filtro.Desde || filtro.Hasta) {
      const rango: Prisma.DateTimeFilter = {};
      if (filtro.Desde) {
        rango.gte = new Date(filtro.Desde);
      }
      if (filtro.Hasta) {
        const hasta = new Date(filtro.Hasta);
        // Si viene como fecha corta YYYY-MM-DD, incluir todo el día hasta 23:59:59.999
        if (filtro.Hasta.length === 10) {
          hasta.setUTCHours(23, 59, 59, 999);
        }
        rango.lte = hasta;
      }
      where.CreadoEl = rango;
    }

    const busqueda = filtro.Busqueda?.trim();
    if (busqueda) {
      where.OR = [
        { EntidadId: { contains: busqueda } },
        { UsuarioNombre: { contains: busqueda } },
        { UsuarioMail: { contains: busqueda } },
        { Ruta: { contains: busqueda } },
      ];
    }

    const [items, total] = await Promise.all([
      this.prisma.auditoria.findMany({
        where,
        orderBy: [{ CreadoEl: 'desc' }, { IdAuditoria: 'desc' }],
        skip,
        take: limite,
      }),
      this.prisma.auditoria.count({ where }),
    ]);

    return {
      items,
      total,
      pagina,
      limite,
      entidades: [...ENTIDADES_CRITICAS],
    };
  }
}
