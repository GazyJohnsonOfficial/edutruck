import { z } from 'zod';
import {
  e164PhoneSchema,
  ghanaPhoneSchema,
  membershipStatusSchema,
  profileKindSchema,
} from './enums';
import { PERMISSIONS } from './permissions';

export const permissionKeySchema = z.enum(
  Object.values(PERMISSIONS) as [string, ...string[]],
);

export const profileSchema = z.object({
  id: z.string().uuid(),
  full_name: z.string(),
  email: z.string().email().nullable(),
  phone_e164: e164PhoneSchema.nullable(),
  kind: profileKindSchema,
  is_active: z.boolean(),
});

export const schoolSchema = z.object({
  id: z.string().uuid(),
  name: z.string(),
  slug: z.string(),
  status: z.enum(['active', 'suspended', 'archived']),
  timezone: z.string(),
  currency: z.string().length(3),
  settings: z.record(z.unknown()),
});

export const membershipSchema = z.object({
  id: z.string().uuid(),
  school_id: z.string().uuid(),
  user_id: z.string().uuid(),
  status: membershipStatusSchema,
});

export const roleSchema = z.object({
  id: z.string().uuid(),
  school_id: z.string().uuid(),
  key: z.string(),
  name: z.string(),
  is_system: z.boolean(),
});

export const inviteUserSchema = z.object({
  school_id: z.string().uuid(),
  email: z.string().email(),
  full_name: z.string().min(1).max(200),
  role_ids: z.array(z.string().uuid()).min(1),
});

export const setMembershipRolesSchema = z.object({
  membership_id: z.string().uuid(),
  role_ids: z.array(z.string().uuid()),
});

export const otpRequestSchema = z.object({
  phone: ghanaPhoneSchema,
});

export type Profile = z.infer<typeof profileSchema>;
export type School = z.infer<typeof schoolSchema>;
export type Membership = z.infer<typeof membershipSchema>;
export type Role = z.infer<typeof roleSchema>;
export type InviteUserInput = z.infer<typeof inviteUserSchema>;
