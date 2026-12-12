import type { AuthUser } from './auth';

export function canAccess(
  user: AuthUser | null,
  allowedRoles: string[] = [],
  allowedPositions: string[] = [],
): boolean {
  if (!user) return false;
  if (user.vaiTro === 'ADMIN' || user.chucVu === 'ADMIN') return true;
  const roleOk = allowedRoles.length === 0 || allowedRoles.includes(user.vaiTro);
  const posOk = allowedPositions.length === 0 || (Boolean(user.chucVu) && allowedPositions.includes(user.chucVu!));
  return roleOk && posOk;
}
