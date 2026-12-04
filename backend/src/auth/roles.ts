export const ROLES = ['CAJERO', 'ALMACENERO', 'ADMIN'] as const
export type Role = typeof ROLES[number]

export const ROLE_PERMISSIONS: Record<Role, readonly string[]> = {
  CAJERO: ['inventory:read', 'sales:create', 'sales:read-own', 'sales:void-own', 'sales:return-own', 'cash:manage-own', 'reports:own'],
  ALMACENERO: ['inventory:read', 'inventory:create', 'inventory:update', 'inventory:receive', 'inventory:adjust', 'inventory:transfer', 'lots:manage', 'suppliers:manage', 'reports:inventory'],
  ADMIN: ['*']
}

export function hasPermission(role: string, permission: string): boolean {
  return ROLES.includes(role as Role) && (ROLE_PERMISSIONS[role as Role].includes('*') || ROLE_PERMISSIONS[role as Role].includes(permission))
}
