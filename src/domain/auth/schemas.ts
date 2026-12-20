import { z } from "zod";

export const loginSchema = z.object({
  email: z.string().trim().email("validation.emailInvalid"),
  password: z.string().min(1, "validation.passwordRequired"),
  remember: z.boolean().optional(),
});

export type LoginInput = z.infer<typeof loginSchema>;

export const changePasswordSchema = z
  .object({
    confirmPassword: z.string().min(1, "validation.passwordRequired"),
    currentPassword: z.string().min(1, "validation.passwordRequired"),
    newPassword: z.string().min(8, "validation.passwordMinLength"),
  })
  .refine((d) => d.newPassword === d.confirmPassword, {
    message: "validation.passwordMismatch",
    path: ["confirmPassword"],
  });

export type ChangePasswordInput = z.infer<typeof changePasswordSchema>;

/** Forgotten owner password: the recovery code shown at setup proves who is asking. */
export const resetOwnerPasswordSchema = z
  .object({
    confirmPassword: z.string().min(1, "validation.passwordRequired"),
    newPassword: z.string().min(8, "validation.passwordMinLength"),
    recoveryCode: z.string().trim().min(1, "auth.reset.codeRequired"),
  })
  .refine((d) => d.newPassword === d.confirmPassword, {
    message: "validation.passwordMismatch",
    path: ["confirmPassword"],
  });

export type ResetOwnerPasswordInput = z.infer<typeof resetOwnerPasswordSchema>;
