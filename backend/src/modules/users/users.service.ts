import { HttpError } from '../../shared/http-error.js';
import { isUniqueViolation, uniqueViolationConstraint } from '../../shared/db-errors.js';
import { recordAudit } from '../audit/audit.repository.js';
import type { Actor } from '../auth/auth.actor.js';
import {
  DEFAULT_STAFF_PERMISSIONS,
  PERMISSIONS,
  type Permission,
  type Role,
} from '../auth/auth.constants.js';
import { findDepartmentById, findGroupById } from '../departments/departments.repository.js';
import {
  assertDepartmentInActorFaculty,
  listActorDepartmentIds,
} from '../departments/faculty-access.service.js';
import {
  createUserWithPassword,
  countStaffSupervisedBy,
  deleteUser as deleteUserRecord,
  emailExists,
  findActiveChefForDepartment,
  findUserById,
  registrationNumberExists,
  listUsers as listUserRecords,
  updateUser as updateUserRecord,
  type UpdateUserRecord,
  type UserProfile,
} from './users.repository.js';
import type { CreateUserInput, ListUsersQuery, UpdateUserInput } from './users.validation.js';

function normalizePermissions(
  input: Permission[] | undefined,
  fallback: Permission[],
): Permission[] {
  return [...new Set((input ?? fallback).filter((value) => PERMISSIONS.includes(value)))];
}

async function requireDepartment(id: string | null | undefined): Promise<string | null> {
  if (!id) {
    return null;
  }

  if (!(await findDepartmentById(id))) {
    throw new HttpError(400, 'INVALID_DEPARTMENT', 'The selected department does not exist');
  }

  return id;
}

async function resolveStaffSupervisor(
  departmentId: string | null,
  doyenId: string,
  allowDoyenFallback = false,
  excludeUserId?: string,
): Promise<string> {
  if (!departmentId) {
    return doyenId;
  }

  const chef = await findActiveChefForDepartment(departmentId, excludeUserId);
  if (!chef) {
    if (allowDoyenFallback) {
      return doyenId;
    }
    throw new HttpError(400, 'NO_ACTIVE_CHEF', 'This department has no active Chef de département');
  }

  return chef.id;
}

async function ensureChefSlot(departmentId: string, excludeUserId?: string): Promise<void> {
  const existing = await findActiveChefForDepartment(departmentId, excludeUserId);
  if (existing) {
    throw new HttpError(
      409,
      'CHEF_EXISTS',
      'This department already has an active Chef de département',
    );
  }
}

async function resolveGroupId(
  groupId: string | null | undefined,
  departmentId: string | null,
): Promise<string | null> {
  if (!groupId) {
    return null;
  }

  if (!departmentId) {
    throw new HttpError(400, 'DEPARTMENT_REQUIRED', 'Assign a department before a group');
  }

  const group = await findGroupById(groupId);
  if (!group || group.departmentId !== departmentId) {
    throw new HttpError(
      400,
      'INVALID_GROUP',
      'The selected group does not belong to this department',
    );
  }

  return group.id;
}

export async function getCurrentProfile(userId: string): Promise<UserProfile> {
  const profile = await findUserById(userId);
  if (!profile) {
    throw new HttpError(404, 'USER_NOT_FOUND', 'User not found');
  }
  return profile;
}

export async function listManagedUsers(
  actor: Actor,
  filters: ListUsersQuery,
): Promise<UserProfile[]> {
  if (actor.role === 'DOYEN') {
    return listUserRecords({ ...filters, departmentIds: await listActorDepartmentIds(actor) });
  }

  if (actor.role === 'CHEF_DE_DEPARTEMENT' && actor.departmentId) {
    return listUserRecords({
      ...filters,
      departmentId: actor.departmentId,
      departmentIds: [actor.departmentId],
    });
  }

  throw new HttpError(403, 'FORBIDDEN', 'You cannot manage users');
}

function requireValue(value: string | undefined, code: string, message: string): string {
  if (!value || !value.trim()) {
    throw new HttpError(400, code, message);
  }
  return value.trim();
}

export async function createManagedUser(
  actor: Actor,
  input: CreateUserInput,
): Promise<UserProfile> {
  let role: Role;
  let departmentId: string | null = null;
  let groupId: string | null = null;
  let supervisorId: string | null = null;
  let permissions: Permission[] = [];
  let registrationNumber: string | null = null;
  let email: string;
  let password: string;

  if (actor.role === 'CHEF_DE_DEPARTEMENT') {
    if (input.role !== 'STAFF') {
      throw new HttpError(403, 'FORBIDDEN', 'Chefs can only create Staff accounts');
    }
    if (!actor.departmentId) {
      throw new HttpError(403, 'FORBIDDEN', 'You are not assigned to a department');
    }
    if (input.departmentId && input.departmentId !== actor.departmentId) {
      throw new HttpError(403, 'FORBIDDEN', 'You can only manage your own department');
    }

    role = 'STAFF';
    departmentId = actor.departmentId;
    supervisorId = actor.id;
    permissions = normalizePermissions(input.permissions, DEFAULT_STAFF_PERMISSIONS);
    email = requireValue(input.email, 'EMAIL_REQUIRED', 'An email is required').toLowerCase();
    password = requireValue(input.password, 'PASSWORD_REQUIRED', 'A password is required');
  } else if (actor.role === 'DOYEN') {
    if (input.role === 'CHEF_DE_DEPARTEMENT') {
      if (!input.departmentId) {
        throw new HttpError(400, 'DEPARTMENT_REQUIRED', 'A department is required for a Chef');
      }

      departmentId = await requireDepartment(input.departmentId);
      if (!departmentId) {
        throw new HttpError(400, 'DEPARTMENT_REQUIRED', 'A department is required for a Chef');
      }
      await ensureChefSlot(departmentId);
      role = 'CHEF_DE_DEPARTEMENT';
      supervisorId = actor.id;
      email = requireValue(input.email, 'EMAIL_REQUIRED', 'An email is required').toLowerCase();
      password = requireValue(input.password, 'PASSWORD_REQUIRED', 'A password is required');
    } else if (input.role === 'STAFF') {
      departmentId = await requireDepartment(input.departmentId);
      role = 'STAFF';
      supervisorId = await resolveStaffSupervisor(departmentId, actor.id);
      permissions = normalizePermissions(input.permissions, DEFAULT_STAFF_PERMISSIONS);
      email = requireValue(input.email, 'EMAIL_REQUIRED', 'An email is required').toLowerCase();
      password = requireValue(input.password, 'PASSWORD_REQUIRED', 'A password is required');
    } else if (input.role === 'TEACHER') {
      departmentId = await requireDepartment(input.departmentId);
      if (!departmentId) {
        throw new HttpError(400, 'DEPARTMENT_REQUIRED', 'A department is required for a teacher');
      }
      role = 'TEACHER';
      supervisorId = actor.id;
      email = requireValue(input.email, 'EMAIL_REQUIRED', 'An email is required').toLowerCase();
      // Initial password: the first-name portion of the email address.
      password = input.password?.trim() || email.split('@')[0] || input.firstName;
    } else if (input.role === 'STUDENT') {
      const registration = requireValue(
        input.registrationNumber,
        'REGISTRATION_REQUIRED',
        'A registration number is required for a student',
      );
      if (!input.groupId) {
        throw new HttpError(400, 'GROUP_REQUIRED', 'A group is required for a student');
      }
      const group = await findGroupById(input.groupId);
      if (!group) {
        throw new HttpError(400, 'INVALID_GROUP', 'The selected group does not exist');
      }
      role = 'STUDENT';
      departmentId = group.departmentId;
      groupId = group.id;
      registrationNumber = registration;
      // Students log in with the registration number; the internal alias keeps
      // Better Auth's email-based identity unchanged.
      email = `${registration.toLowerCase()}@students.local`;
      password = input.password?.trim() || input.firstName;
    } else {
      throw new HttpError(400, 'INVALID_ROLE', 'Unsupported account role');
    }
  } else {
    throw new HttpError(403, 'FORBIDDEN', 'You cannot create accounts');
  }

  if (actor.role === 'DOYEN') {
    if (!departmentId) {
      throw new HttpError(400, 'DEPARTMENT_REQUIRED', 'Select a department in your faculty');
    }
    await assertDepartmentInActorFaculty(actor, departmentId);
  }

  if (await emailExists(email)) {
    throw new HttpError(409, 'EMAIL_EXISTS', 'An account with this email already exists');
  }
  if (registrationNumber && (await registrationNumberExists(registrationNumber))) {
    throw new HttpError(
      409,
      'REGISTRATION_EXISTS',
      'An account with this registration number already exists',
    );
  }

  let created: UserProfile;
  try {
    created = await createUserWithPassword({
      firstName: input.firstName,
      lastName: input.lastName,
      email,
      password,
      registrationNumber,
      role,
      status: 'ACTIVE',
      departmentId,
      groupId,
      supervisorId,
      permissions,
    });
  } catch (error) {
    const constraint = uniqueViolationConstraint(error);
    if (constraint === 'user_active_chef_department_idx') {
      throw new HttpError(
        409,
        'CHEF_EXISTS',
        'This department already has an active Chef de département',
      );
    }
    if (constraint === 'user_registration_number_idx') {
      throw new HttpError(
        409,
        'REGISTRATION_EXISTS',
        'An account with this registration number already exists',
      );
    }
    if (isUniqueViolation(error)) {
      throw new HttpError(409, 'EMAIL_EXISTS', 'An account with this email already exists');
    }
    throw error;
  }

  await recordAudit({
    actorId: actor.id,
    targetUserId: created.id,
    action: 'USER_CREATED',
    details: { role, departmentId },
  });

  return created;
}

export async function updateManagedUser(
  actor: Actor,
  targetId: string,
  input: UpdateUserInput,
): Promise<UserProfile> {
  const target = await findUserById(targetId);
  if (!target) {
    throw new HttpError(404, 'USER_NOT_FOUND', 'User not found');
  }

  if (target.role === 'RECTORAT') {
    throw new HttpError(403, 'FORBIDDEN', 'Rectorat accounts can only be managed by provisioning');
  }

  if (targetId === actor.id && input.role !== undefined) {
    throw new HttpError(403, 'SELF_ROLE_CHANGE', 'You cannot change your own role');
  }

  if (target.role === 'DOYEN') {
    return updateDoyenSelf(actor, target, input);
  }

  if (actor.role === 'CHEF_DE_DEPARTEMENT') {
    return updateAsChef(actor, target, input);
  }

  if (actor.role !== 'DOYEN') {
    throw new HttpError(403, 'FORBIDDEN', 'You cannot update users');
  }

  return updateAsDoyen(actor, target, input);
}

async function updateDoyenSelf(
  actor: Actor,
  target: UserProfile,
  input: UpdateUserInput,
): Promise<UserProfile> {
  if (actor.role !== 'DOYEN' || actor.id !== target.id) {
    throw new HttpError(403, 'FORBIDDEN', 'The Doyen account cannot be modified by another user');
  }

  const forbidden = ['role', 'status', 'departmentId', 'groupId', 'permissions'] as const;
  if (forbidden.some((field) => input[field] !== undefined)) {
    throw new HttpError(403, 'FORBIDDEN', 'You cannot change these fields on the Doyen account');
  }

  const patch: UpdateUserRecord = {};
  if (input.firstName !== undefined) {
    patch.firstName = input.firstName;
  }
  if (input.lastName !== undefined) {
    patch.lastName = input.lastName;
  }

  if (Object.keys(patch).length === 0) {
    throw new HttpError(400, 'NO_CHANGES', 'No allowed changes were provided');
  }

  const updated = await updateUserRecord(target.id, patch);
  if (!updated) {
    throw new HttpError(404, 'USER_NOT_FOUND', 'User not found');
  }
  return updated;
}

async function updateAsChef(
  actor: Actor,
  target: UserProfile,
  input: UpdateUserInput,
): Promise<UserProfile> {
  if (!actor.departmentId || target.departmentId !== actor.departmentId) {
    throw new HttpError(403, 'FORBIDDEN', 'You can only manage users in your own department');
  }

  if (target.role === 'CHEF_DE_DEPARTEMENT') {
    throw new HttpError(403, 'FORBIDDEN', 'A Chef cannot modify another Chef');
  }

  const allowedKeys = new Set<keyof UpdateUserInput>([
    'firstName',
    'lastName',
    'permissions',
    'groupId',
  ]);
  for (const key of Object.keys(input) as (keyof UpdateUserInput)[]) {
    if (input[key] !== undefined && !allowedKeys.has(key)) {
      throw new HttpError(403, 'FORBIDDEN', `Chefs cannot change ${key}`);
    }
  }

  const patch: UpdateUserRecord = {};
  if (input.firstName !== undefined) {
    patch.firstName = input.firstName;
  }
  if (input.lastName !== undefined) {
    patch.lastName = input.lastName;
  }

  if (input.permissions !== undefined) {
    if (target.role !== 'STAFF' || target.supervisorId !== actor.id) {
      throw new HttpError(
        403,
        'FORBIDDEN',
        'You can only change permissions for Staff directly under you',
      );
    }
    patch.permissions = normalizePermissions(input.permissions, DEFAULT_STAFF_PERMISSIONS);
  }

  if (input.groupId !== undefined) {
    if (target.role !== 'STUDENT') {
      throw new HttpError(403, 'FORBIDDEN', 'Only students can be assigned to a group');
    }
    patch.groupId = await resolveGroupId(input.groupId, actor.departmentId);
  }

  if (Object.keys(patch).length === 0) {
    throw new HttpError(400, 'NO_CHANGES', 'No allowed changes were provided');
  }

  const updated = await updateUserRecord(target.id, patch);
  if (!updated) {
    throw new HttpError(404, 'USER_NOT_FOUND', 'User not found');
  }

  if (patch.permissions !== undefined) {
    await recordAudit({
      actorId: actor.id,
      targetUserId: target.id,
      action: 'STAFF_PERMISSIONS_CHANGED',
      details: { from: target.permissions, to: patch.permissions },
    });
  }

  return updated;
}

async function updateAsDoyen(
  actor: Actor,
  target: UserProfile,
  input: UpdateUserInput,
): Promise<UserProfile> {
  const nextRole = (input.role ?? target.role) as Role;

  if (nextRole === 'DOYEN') {
    throw new HttpError(403, 'FORBIDDEN', 'The Doyen role cannot be assigned');
  }
  if (nextRole === 'RECTORAT') {
    throw new HttpError(403, 'FORBIDDEN', 'The Rectorat role can only be assigned by provisioning');
  }

  const roleChanged = nextRole !== target.role;
  const nextDepartmentId =
    input.departmentId !== undefined
      ? await requireDepartment(input.departmentId)
      : target.departmentId;
  if (target.departmentId) await assertDepartmentInActorFaculty(actor, target.departmentId);
  if (nextDepartmentId) await assertDepartmentInActorFaculty(actor, nextDepartmentId);
  const nextStatus = input.status ?? (roleChanged ? 'ACTIVE' : target.status);

  if (input.permissions !== undefined && nextRole !== 'STAFF') {
    throw new HttpError(400, 'INVALID_PERMISSIONS', 'Permissions can only be set for Staff');
  }

  if (input.groupId !== undefined && nextRole !== 'STUDENT') {
    throw new HttpError(400, 'INVALID_GROUP', 'Only students can be assigned to a group');
  }

  if (target.role === 'CHEF_DE_DEPARTEMENT') {
    const supervisedStaff = await countStaffSupervisedBy(target.id);
    const keepsActiveAssignment =
      nextRole === 'CHEF_DE_DEPARTEMENT' &&
      nextStatus === 'ACTIVE' &&
      nextDepartmentId === target.departmentId;

    if (supervisedStaff > 0 && !keepsActiveAssignment) {
      throw new HttpError(
        409,
        'CHEF_HAS_STAFF',
        "Reassign this Chef's Staff before changing the Chef assignment",
      );
    }
  }

  let nextSupervisorId: string | null = null;
  let nextGroupId: string | null = null;
  let nextPermissions: Permission[] = [];

  if (nextRole === 'CHEF_DE_DEPARTEMENT') {
    if (!nextDepartmentId) {
      throw new HttpError(400, 'DEPARTMENT_REQUIRED', 'A Chef must be assigned to a department');
    }
    if (nextStatus === 'ACTIVE') {
      await ensureChefSlot(nextDepartmentId, target.id);
    }
    nextSupervisorId = actor.id;
  } else if (nextRole === 'STAFF') {
    nextSupervisorId = await resolveStaffSupervisor(nextDepartmentId, actor.id, true, target.id);
    nextPermissions = normalizePermissions(
      input.permissions,
      target.role === 'STAFF' ? target.permissions : DEFAULT_STAFF_PERMISSIONS,
    );
  } else if (nextRole === 'STUDENT') {
    nextGroupId = await resolveGroupId(
      input.groupId !== undefined ? input.groupId : target.groupId,
      nextDepartmentId,
    );
  } else if (nextRole === 'TEACHER') {
    if (nextStatus === 'ACTIVE' && !nextDepartmentId) {
      throw new HttpError(
        400,
        'DEPARTMENT_REQUIRED',
        'Assign a department before activating a Teacher',
      );
    }
  }

  const patch: UpdateUserRecord = {
    role: nextRole,
    status: nextStatus,
    departmentId: nextDepartmentId,
    groupId: nextGroupId,
    supervisorId: nextSupervisorId,
    permissions: nextPermissions,
  };

  if (input.firstName !== undefined) {
    patch.firstName = input.firstName;
  }
  if (input.lastName !== undefined) {
    patch.lastName = input.lastName;
  }

  let updated: UserProfile | undefined;
  try {
    updated = await updateUserRecord(target.id, patch);
  } catch (error) {
    if (isUniqueViolation(error)) {
      throw new HttpError(
        409,
        'CHEF_EXISTS',
        'This department already has an active Chef de département',
      );
    }
    throw error;
  }

  if (!updated) {
    throw new HttpError(404, 'USER_NOT_FOUND', 'User not found');
  }

  if (roleChanged) {
    await recordAudit({
      actorId: actor.id,
      targetUserId: target.id,
      action: 'USER_ROLE_CHANGED',
      details: { from: target.role, to: nextRole },
    });
  }
  if (nextStatus !== target.status) {
    await recordAudit({
      actorId: actor.id,
      targetUserId: target.id,
      action: 'USER_STATUS_CHANGED',
      details: { from: target.status, to: nextStatus },
    });
  }
  if (nextDepartmentId !== target.departmentId) {
    await recordAudit({
      actorId: actor.id,
      targetUserId: target.id,
      action: 'USER_DEPARTMENT_CHANGED',
      details: { from: target.departmentId, to: nextDepartmentId },
    });
  }

  return updated;
}

export async function approveTeacher(
  actor: Actor,
  targetId: string,
  departmentId: string,
): Promise<UserProfile> {
  const target = await findUserById(targetId);
  if (!target) {
    throw new HttpError(404, 'USER_NOT_FOUND', 'User not found');
  }

  if (target.role !== 'TEACHER') {
    throw new HttpError(400, 'INVALID_ROLE', 'Only Teacher accounts can be approved');
  }
  if (target.status !== 'PENDING_APPROVAL') {
    throw new HttpError(409, 'ALREADY_APPROVED', 'This Teacher account is not pending approval');
  }

  const resolvedDepartment = await requireDepartment(departmentId);
  if (!resolvedDepartment) {
    throw new HttpError(400, 'DEPARTMENT_REQUIRED', 'A department is required');
  }
  await assertDepartmentInActorFaculty(actor, resolvedDepartment);

  const updated = await updateUserRecord(target.id, {
    status: 'ACTIVE',
    departmentId: resolvedDepartment,
    groupId: null,
    supervisorId: null,
    permissions: [],
  });

  if (!updated) {
    throw new HttpError(404, 'USER_NOT_FOUND', 'User not found');
  }

  await recordAudit({
    actorId: actor.id,
    targetUserId: target.id,
    action: 'TEACHER_APPROVED',
    details: { departmentId: resolvedDepartment },
  });

  return updated;
}

export async function deleteManagedUser(actor: Actor, targetId: string): Promise<void> {
  const target = await findUserById(targetId);
  if (!target) {
    throw new HttpError(404, 'USER_NOT_FOUND', 'User not found');
  }

  if (target.id === actor.id) {
    throw new HttpError(403, 'FORBIDDEN', 'You cannot delete your own account');
  }
  if (target.role === 'DOYEN') {
    throw new HttpError(403, 'FORBIDDEN', 'The Doyen account cannot be deleted');
  }
  if (target.role === 'RECTORAT') {
    throw new HttpError(403, 'FORBIDDEN', 'Rectorat accounts can only be managed by provisioning');
  }

  if (actor.role === 'DOYEN') {
    if (!target.departmentId) {
      throw new HttpError(403, 'FORBIDDEN', 'This account is not assigned to a department in your faculty');
    }
    await assertDepartmentInActorFaculty(actor, target.departmentId);
  }

  if (actor.role === 'CHEF_DE_DEPARTEMENT') {
    if (
      target.role !== 'STAFF' ||
      target.departmentId !== actor.departmentId ||
      target.supervisorId !== actor.id
    ) {
      throw new HttpError(403, 'FORBIDDEN', 'You can only delete Staff directly under you');
    }
  } else if (actor.role !== 'DOYEN') {
    throw new HttpError(403, 'FORBIDDEN', 'You cannot delete users');
  } else if (target.role === 'CHEF_DE_DEPARTEMENT') {
    const supervisedStaff = await countStaffSupervisedBy(target.id);
    if (supervisedStaff > 0) {
      throw new HttpError(
        409,
        'CHEF_HAS_STAFF',
        "Reassign this Chef's Staff before deleting the Chef",
      );
    }
  }

  await deleteUserRecord(target.id);
  await recordAudit({
    actorId: actor.id,
    action: 'USER_DELETED',
    details: { deletedUserId: target.id, email: target.email, role: target.role },
  });
}
