import { z } from "zod";
import { parsePositiveMoney } from "@/lib/decimal";
import { parseDateOnly } from "@/lib/timezone";

const dateStringSchema = z
  .string()
  .trim()
  .refine((val) => {
    try {
      parseDateOnly(val);
      return true;
    } catch {
      return false;
    }
  }, "Date must be a valid YYYY-MM-DD calendar date");

const moneyStringSchema = z
  .union([z.string(), z.number()])
  .transform((val) => String(val).trim())
  .refine((val) => {
    try {
      parsePositiveMoney(val);
      return true;
    } catch {
      return false;
    }
  }, "Amount must be a positive decimal with up to 2 decimal places");

export const createInvoiceSchema = z.object({
  subscriptionId: z.string().uuid("Valid subscriptionId is required"),
  periodStart: dateStringSchema,
  periodEnd: dateStringSchema,
  amount: moneyStringSchema,
  dueDate: dateStringSchema,
});

export const updateInvoiceSchema = z.object({
  periodStart: dateStringSchema.optional(),
  periodEnd: dateStringSchema.optional(),
  amount: moneyStringSchema.optional(),
  dueDate: dateStringSchema.optional(),
});

export const voidInvoiceSchema = z.object({
  reason: z.string().trim().min(1, "Void reason is required").max(500),
});

export const createCreditNoteSchema = z.object({
  amount: moneyStringSchema,
  reason: z.string().trim().min(1, "Credit note reason is required").max(500),
});

export const addInvoiceNoteSchema = z.object({
  note: z.string().trim().min(1, "Note cannot be empty").max(2000),
});
