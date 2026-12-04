import type { Permission, Role } from './auth.constants.js';

export type Actor = {
  id: string;
  role: Role;
  departmentId: string | null;
  groupId: string | null;
  subgroup: string | null;
  permissions: Permission[];
};

export function toActor(user: {
  id: string;
  role: string;
  departmentId?: string | null;
  groupId?: string | null;
  subgroup?: string | null;
  permissions?: string[] | null;
}): Actor {
  return {
    id: user.id,
    role: user.role as Role,
    departmentId: user.departmentId ?? null,
    groupId: user.groupId ?? null,
    subgroup: user.subgroup ?? null,
    permissions: (user.permissions ?? []) as Permission[],
  };
}
