import { SetMetadata } from '@nestjs/common';
import { Roles } from '../generated/prisma/enums.js';

export const ROLES_PERMITIDOS_KEY = 'roles_permitidos';
export const RolesPermitidos = (...roles: Roles[]) =>
  SetMetadata(ROLES_PERMITIDOS_KEY, roles);
