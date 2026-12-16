import { z } from 'zod';

// Enums mirror check constraints in the database.
export const SCHOOL_STATUSES = ['active', 'suspended', 'archived'] as const;
export const MEMBERSHIP_STATUSES = ['invited', 'active', 'suspended', 'ended'] as const;
export const PROFILE_KINDS = ['staff', 'guardian'] as const;
export const STUDENT_STATUSES = ['active', 'suspended', 'graduated', 'withdrawn'] as const;
export const GENDERS = ['male', 'female', 'other'] as const;
export const RELATIONSHIPS = [
  'mother',
  'father',
  'guardian',
  'sibling',
  'grandparent',
  'other',
] as const;
export const VERIFICATION_STATUSES = ['pending', 'verified', 'revoked'] as const;
export const MARK_SHEET_STATUSES = ['draft', 'submitted', 'returned', 'approved'] as const;
export const MARK_STATUSES = [
  'entered',
  'absent_approved',
  'absent_unapproved',
  'makeup_pending',
  'not_assessed',
] as const;
export const PAYMENT_STATUSES = ['pending', 'verified', 'failed', 'reversed'] as const;
export const PAYMENT_METHODS = ['cash', 'mobile_money', 'bank', 'card', 'online'] as const;
export const TERM_STATUSES = ['open', 'closed'] as const;
export const CASHIER_SESSION_KINDS = ['fees', 'store'] as const;

export const schoolStatusSchema = z.enum(SCHOOL_STATUSES);
export const membershipStatusSchema = z.enum(MEMBERSHIP_STATUSES);
export const profileKindSchema = z.enum(PROFILE_KINDS);
export const studentStatusSchema = z.enum(STUDENT_STATUSES);
export const genderSchema = z.enum(GENDERS);
export const relationshipSchema = z.enum(RELATIONSHIPS);
export const verificationStatusSchema = z.enum(VERIFICATION_STATUSES);
export const markSheetStatusSchema = z.enum(MARK_SHEET_STATUSES);
export const markStatusSchema = z.enum(MARK_STATUSES);
export const paymentStatusSchema = z.enum(PAYMENT_STATUSES);
export const paymentMethodSchema = z.enum(PAYMENT_METHODS);
export const termStatusSchema = z.enum(TERM_STATUSES);
export const cashierSessionKindSchema = z.enum(CASHIER_SESSION_KINDS);

export type SchoolStatus = z.infer<typeof schoolStatusSchema>;
export type MembershipStatus = z.infer<typeof membershipStatusSchema>;
export type ProfileKind = z.infer<typeof profileKindSchema>;
export type StudentStatus = z.infer<typeof studentStatusSchema>;
export type Gender = z.infer<typeof genderSchema>;
export type Relationship = z.infer<typeof relationshipSchema>;
export type VerificationStatus = z.infer<typeof verificationStatusSchema>;
export type MarkSheetStatus = z.infer<typeof markSheetStatusSchema>;
export type MarkStatus = z.infer<typeof markStatusSchema>;
export type PaymentStatus = z.infer<typeof paymentStatusSchema>;
export type PaymentMethod = z.infer<typeof paymentMethodSchema>;
export type TermStatus = z.infer<typeof termStatusSchema>;
export type CashierSessionKind = z.infer<typeof cashierSessionKindSchema>;

// Ghana phone numbers, E.164.
export const GHANA_PHONE_REGEX = /^\+233[0-9]{9}$/;
export const e164PhoneSchema = z
  .string()
  .regex(/^\+[1-9][0-9]{7,14}$/, 'Phone number must be in E.164 format');
export const ghanaPhoneSchema = z.string().regex(GHANA_PHONE_REGEX, 'Expected a +233 Ghana number');

// Money is always integer pesewas in the database; never floats.
export const pesewasSchema = z.number().int().nonnegative();

// Scores are numeric(48,30) in the database, exposed to the UI as display
// strings truncated to 2 decimals — never parsed into a JS number.
export const SCORE_DISPLAY_REGEX = /^\d{1,15}\.\d{2}$/;
export const scoreDisplaySchema = z.string().regex(SCORE_DISPLAY_REGEX);
