import { z } from "zod";

const email = z.string().trim().toLowerCase().email().max(254);
export const passwordSchema = z
  .string()
  .min(10, "At least 10 characters")
  .max(128)
  .regex(/[a-z]/, "Include a lowercase letter")
  .regex(/[A-Z]/, "Include an uppercase letter")
  .regex(/\d/, "Include a number");
const usdAmount = z.string().regex(/^\d{1,9}(\.\d{1,2})?$/, "Enter a valid amount");
const currencyField = z.enum(["USD", "GBP", "EUR"]);

export const registerSchema = z
  .object({
    firstName: z.string().trim().min(1).max(80),
    lastName: z.string().trim().min(1).max(80),
    email,
    phone: z.string().trim().regex(/^\+?[0-9 ()-]{7,20}$/, "Enter a valid phone number"),
    country: z.string().trim().min(2).max(80),
    address: z.string().trim().min(5).max(300),
    dateOfBirth: z.string().refine((d) => {
      const dob = new Date(d);
      if (Number.isNaN(dob.getTime())) return false;
      const age = (Date.now() - dob.getTime()) / (365.25 * 86400_000);
      return age >= 18 && age < 120;
    }, "You must be at least 18 years old"),
    password: passwordSchema,
    confirmPassword: z.string(),
    acceptTerms: z.literal(true, { error: "You must accept the Terms and Privacy Policy" }),
  })
  .refine((v) => v.password === v.confirmPassword, { path: ["confirmPassword"], message: "Passwords do not match" });

export const loginSchema = z.object({ email, password: z.string().min(1).max(128) });
export const tokenSchema = z.object({ token: z.string().min(20).max(200) });
export const emailOnlySchema = z.object({ email });
export const resetPasswordSchema = z.object({ token: z.string().min(20).max(200), password: passwordSchema });
export const changePasswordSchema = z.object({ currentPassword: z.string().min(1), newPassword: passwordSchema, verificationCode: z.string().optional() });
export const codeSchema = z.object({ code: z.string().trim().min(6).max(12) });
export const disable2faSchema = z.object({ password: z.string().min(1), code: z.string().trim().min(6).max(12) });

export const transferSchema = z.object({
  recipient: z.string().trim().min(2).max(254),
  amount: usdAmount,
  currency: currencyField.default("USD"),
  description: z.string().trim().max(200).optional(),
  idempotencyKey: z.string().min(8).max(100),
  verificationCode: z.string().trim().max(12).optional(),
});
export const validateRecipientSchema = z.object({ recipient: z.string().trim().min(2).max(254), amount: usdAmount.optional(), currency: currencyField.default("USD") });
export const fundingSchema = z.object({ amount: usdAmount, currency: currencyField.default("USD"), method: z.enum(["card"]).default("card"), idempotencyKey: z.string().min(8).max(100) });

export const kycSchema = z.object({
  fullLegalName: z.string().trim().min(3).max(160),
  dateOfBirth: z.string().refine((d) => !Number.isNaN(new Date(d).getTime())),
  nationality: z.string().trim().min(2).max(80),
  country: z.string().trim().min(2).max(80),
  address: z.string().trim().min(5).max(300),
  phone: z.string().trim().min(7).max(20),
  documentType: z.enum(["passport", "national_id", "drivers_licence", "other_government_id"]),
  documentNumber: z.string().trim().min(4).max(40),
  taxIdType: z.enum(["ssn", "itin"]).optional(),
  taxId: z.string().trim().regex(/^\d{3}-?\d{2}-?\d{4}$/).optional(),
});

export const ticketSchema = z.object({
  subject: z.string().trim().min(3).max(160),
  category: z.enum(["unauthorized_transaction", "suspicious_activity", "account_compromise", "fraud", "payment_problem", "general"]),
  message: z.string().trim().min(5).max(5000),
  relatedReference: z.string().trim().max(60).optional(),
});
export const messageSchema = z.object({ body: z.string().trim().min(1).max(5000), internal: z.boolean().optional() });

export const profileSchema = z.object({
  phone: z.string().trim().regex(/^\+?[0-9 ()-]{7,20}$/),
  address: z.string().trim().min(5).max(300),
  country: z.string().trim().min(2).max(80),
  firstName: z.string().trim().min(1).max(80).optional(),
  lastName: z.string().trim().min(1).max(80).optional(),
});
const channel = z.object({ email: z.boolean(), inApp: z.boolean() });
export const preferencesSchema = z.object({ funding: channel, transfers: channel, kyc: channel, system: channel, support: channel });
export const statementSchema = z.object({ from: z.string(), to: z.string(), currency: currencyField.default("USD") });
export const withdrawalSchema = z.object({
  amount: usdAmount, currency: currencyField,
  payoutLabel: z.string().trim().min(2).max(80),
  payoutDetails: z.string().trim().min(5).max(300),
  idempotencyKey: z.string().min(8).max(100),
  verificationCode: z.string().trim().max(12).optional(),
});
export const adminSendMoneySchema = z.object({
  recipientUserId: z.string().regex(/^[a-f0-9]{24}$/i),
  currency: currencyField,
  amount: usdAmount,
  reason: z.string().trim().min(10).max(200),
  idempotencyKey: z.string().min(8).max(100),
  verificationCode: z.string().trim().min(6).max(12),
  confirm: z.literal(true, { error: "Explicit confirmation required" }),
});
export const closureSchema = z.object({ reason: z.string().trim().max(1000).optional() });
