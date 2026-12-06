export const ENTIDADES_CRITICAS = [
  'Usuario',
  'Viaje',
  'Chofer',
  'Vehiculo',
  'MaintenanceScope',
] as const;

export type EntidadCritica = (typeof ENTIDADES_CRITICAS)[number];

export const CAMPOS_SENSIBLES = new Set([
  'Contrasenia',
  'contrasenia',
  'password',
  'nuevaContrasenia',
  'token',
  'idToken',
]);
