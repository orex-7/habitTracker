import { z } from 'zod';

/** Frequências-alvo suportadas (string porque SQLite não tem enum no Prisma). */
export const habitFrequencySchema = z.enum(['daily', 'weekly3', 'weekly']);
export type HabitFrequency = z.infer<typeof habitFrequencySchema>;

export const HABIT_FREQUENCIES = habitFrequencySchema.options;

/** Cor em hexadecimal (#rgb ou #rrggbb). */
const hexColor = z
  .string()
  .regex(/^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/, 'Cor deve ser hex, ex.: #239a3b');

export const habitCreateSchema = z.object({
  name: z.string().trim().min(1, 'Informe um nome').max(60),
  color: hexColor.default('#239a3b'),
  icon: z.string().trim().max(40).optional().or(z.literal('').transform(() => undefined)),
  targetFrequency: habitFrequencySchema.default('daily'),
  dailyTarget: z.coerce.number().int().min(1).max(100).default(1),
});
export type HabitCreateInput = z.infer<typeof habitCreateSchema>;

export const habitUpdateSchema = habitCreateSchema.partial().extend({
  archived: z.boolean().optional(),
});
export type HabitUpdateInput = z.infer<typeof habitUpdateSchema>;

/** Chave de dia no formato yyyy-MM-dd. */
export const dayKeySchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Data deve estar no formato yyyy-MM-dd');

export const logUpsertSchema = z.object({
  habitId: z.string().min(1),
  date: dayKeySchema,
  value: z.coerce.number().int().min(0).max(1000),
  note: z.string().trim().max(280).optional().or(z.literal('').transform(() => undefined)),
});
export type LogUpsertInput = z.infer<typeof logUpsertSchema>;
