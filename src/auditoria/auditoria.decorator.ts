import { SetMetadata } from '@nestjs/common';
import type { AccionAuditoria } from '../generated/prisma/enums.js';
import type { EntidadCritica } from './auditoria.constants.js';

export const AUDITORIA_META_KEY = 'auditoria_entidad';

export interface ConfigAuditoria {
  entidad: EntidadCritica;
  campoId: string;
  accion?: AccionAuditoria;
}

export const AuditarEntidad = (config: ConfigAuditoria) =>
  SetMetadata(AUDITORIA_META_KEY, config);
