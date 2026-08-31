import { SELF_REGISTERABLE_ROLES } from "@belajargratis/shared-types";
import { z } from "zod";

const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(3, "A valid email address is required")
  .max(254, "Email address is too long")
  .refine(
    (value) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value),
    "A valid email address is required",
  );

/**
 * Password policy for credentials created or reset through the platform:
 * length plus character-class diversity. Login intentionally does NOT apply
 * this policy so legacy/edge passwords can still authenticate.
 */
const passwordSchema = z
  .string()
  .min(12, "Password must be at least 12 characters long")
  .max(128, "Password must be at most 128 characters long")
  .regex(/[a-z]/, "Password must include a lowercase letter")
  .regex(/[A-Z]/, "Password must include an uppercase letter")
  .regex(/[0-9]/, "Password must include a digit");

const displayNameSchema = z
  .string()
  .trim()
  .min(2, "Display name must be at least 2 characters long")
  .max(80, "Display name must be at most 80 characters long");

export const registerSchema = z.object({
  displayName: displayNameSchema,
  email: emailSchema,
  password: passwordSchema,
  role: z.enum(SELF_REGISTERABLE_ROLES).default("STUDENT"),
});

export const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, "Password is required").max(128),
});

export const requestPasswordResetSchema = z.object({
  email: emailSchema,
});

export const confirmPasswordResetSchema = z.object({
  password: passwordSchema,
  token: z.string().min(1, "A reset token is required").max(512),
});

export type RegisterInput = z.infer<typeof registerSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
export type RequestPasswordResetInput = z.infer<typeof requestPasswordResetSchema>;
export type ConfirmPasswordResetInput = z.infer<typeof confirmPasswordResetSchema>;
