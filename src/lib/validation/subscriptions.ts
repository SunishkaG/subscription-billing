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
  }, "Price must be a positive decimal with up to 2 decimal places");

export const createSubscriptionSchema = z.object({
  customerName: z.string().trim().min(1, "Customer name is required").max(200),
  billingEmail: z.string().trim().email("Valid billing email is required").max(200),
  planName: z.string().trim().min(1, "Plan name is required").max(120),
  billingCycle: z.enum(["MONTHLY", "ANNUAL"]),
  price: moneyStringSchema,
  startDate: dateStringSchema,
  ownerId: z.string().uuid("Invalid ownerId").optional(),
});

export const updateSubscriptionSchema = z.object({
  customerName: z.string().trim().min(1).max(200).optional(),
  billingEmail: z.string().trim().email().max(200).optional(),
  planName: z.string().trim().min(1).max(120).optional(),
  billingCycle: z.enum(["MONTHLY", "ANNUAL"]).optional(),
  price: moneyStringSchema.optional(),
  startDate: dateStringSchema.optional(),
  ownerId: z.string().uuid("Invalid ownerId").optional(),
});

export const addCollaboratorSchema = z.object({
  userId: z.string().uuid("Valid userId is required"),
});
