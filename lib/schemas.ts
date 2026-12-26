import { z } from 'zod';

/** Frequências-alvo suportadas (string porque SQLite não tem enum no Prisma). */
export const habitFrequencySchema = z.enum(['daily', 'weekly3', 'weekly']);
export type HabitFrequency = z.infer<typeof habitFrequencySchema>;

export const HABIT_FREQUENCIES = habitFrequencySchema.options;

/** Cor em hexadecimal (#rgb ou #rrggbb). */
export const hexColor = z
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

/** Frequências de recorrência de um evento (string; SQLite/Postgres portável). */
export const eventFrequencySchema = z.enum(['none', 'daily', 'weekly', 'monthly']);
export type EventFrequency = z.infer<typeof eventFrequencySchema>;

export const EVENT_FREQUENCIES = eventFrequencySchema.options;

/** Tipo de um ScheduledEvent (string; portável entre SQLite/Postgres). */
export const eventKindSchema = z.enum(['event', 'study']);
export type EventKind = z.infer<typeof eventKindSchema>;

export const EVENT_KINDS = eventKindSchema.options;

/** Cria/atualiza um evento livre ou bloco de estudo (independente dos hábitos). */
export const eventUpsertSchema = z
  .object({
    title: z.string().trim().min(1, 'Informe um título').max(80),
    description: z
      .string()
      .trim()
      .max(500)
      .optional()
      .or(z.literal('').transform(() => undefined)),
    color: hexColor.default('#1c7ed6'),
    startDate: dayKeySchema,
    startMinutes: z.coerce.number().int().min(0).max(1439).optional().nullable(),
    endMinutes: z.coerce.number().int().min(1).max(1440).optional().nullable(),
    frequency: eventFrequencySchema.default('none'),
    repeatUntil: dayKeySchema.optional().nullable(),
    kind: eventKindSchema.default('event'),
    deckId: z.string().min(1).optional().nullable(),
  })
  .refine(
    (d) => !d.endMinutes || (d.startMinutes != null && d.endMinutes > d.startMinutes),
    { message: 'Hora final deve ser após a inicial', path: ['endMinutes'] },
  )
  .refine((d) => d.frequency === 'none' || !d.repeatUntil || d.repeatUntil >= d.startDate, {
    message: 'Término deve ser igual ou após o início',
    path: ['repeatUntil'],
  })
  .superRefine((d, ctx) => {
    // Bloco de estudo exige horário de início e duração > 0 (endMinutes).
    if (d.kind !== 'study') return;
    if (d.startMinutes == null) {
      ctx.addIssue({
        code: 'custom',
        path: ['startMinutes'],
        message: 'Informe o início do bloco',
      });
    }
    if (d.endMinutes == null) {
      ctx.addIssue({
        code: 'custom',
        path: ['endMinutes'],
        message: 'Informe a duração do bloco',
      });
    }
  });
export type EventUpsertInput = z.infer<typeof eventUpsertSchema>;

/** Marca/desmarca a conclusão de um bloco de estudo sem reenviar o form. */
export const eventToggleDoneSchema = z.object({
  id: z.string().min(1),
  done: z.boolean(),
});
export type EventToggleDoneInput = z.infer<typeof eventToggleDoneSchema>;

/** Nota de avaliação de um cartão (4 botões do SM-2). */
export const cardRatingSchema = z.enum(['again', 'hard', 'good', 'easy']);
export type CardRating = z.infer<typeof cardRatingSchema>;

export const CARD_RATINGS = cardRatingSchema.options;

/** Estado SRS de um cartão (string; portável entre SQLite/Postgres). */
export const cardStateSchema = z.enum(['new', 'learning', 'review']);
export type CardStateValue = z.infer<typeof cardStateSchema>;

export const CARD_STATES = cardStateSchema.options;

export const deckCreateSchema = z.object({
  name: z.string().trim().min(1, 'Informe um nome').max(60),
  description: z
    .string()
    .trim()
    .max(200)
    .optional()
    .or(z.literal('').transform(() => undefined)),
  color: hexColor.default('#1c7ed6'),
  // 0 = ilimitado.
  newPerDay: z.coerce.number().int().min(0).max(9999).default(20),
  reviewsPerDay: z.coerce.number().int().min(0).max(9999).default(200),
  // Nº de lapses para marcar o card como "leech" (mínimo 1).
  leechThreshold: z.coerce.number().int().min(1).max(99).default(8),
  // Agendador: SM-2 (padrão) ou FSRS.
  scheduler: z.enum(['sm2', 'fsrs']).default('sm2'),
});
export type DeckCreateInput = z.infer<typeof deckCreateSchema>;

export const deckUpdateSchema = deckCreateSchema.partial().extend({
  archived: z.boolean().optional(),
});
export type DeckUpdateInput = z.infer<typeof deckUpdateSchema>;

export const cardCreateSchema = z.object({
  deckId: z.string().min(1),
  front: z.string().trim().min(1, 'Informe a frente').max(2000),
  back: z.string().trim().min(1, 'Informe o verso').max(2000),
});
export type CardCreateInput = z.infer<typeof cardCreateSchema>;

export const cardUpdateSchema = z.object({
  deckId: z.string().min(1),
  front: z.string().trim().min(1, 'Informe a frente').max(2000).optional(),
  back: z.string().trim().min(1, 'Informe o verso').max(2000).optional(),
});
export type CardUpdateInput = z.infer<typeof cardUpdateSchema>;

export const reviewSubmitSchema = z.object({
  cardId: z.string().min(1),
  rating: cardRatingSchema,
});
export type ReviewSubmitInput = z.infer<typeof reviewSubmitSchema>;

export const reviewUndoSchema = z.object({
  cardId: z.string().min(1),
});
export type ReviewUndoInput = z.infer<typeof reviewUndoSchema>;

/** Tipo de nota (note type do Anki). */
export const noteTypeSchema = z.enum(['basic', 'basic_reversed', 'cloze']);
export type NoteTypeValue = z.infer<typeof noteTypeSchema>;

export const NOTE_TYPES = noteTypeSchema.options;

/** Cria/atualiza uma nota. Os campos exigidos dependem do `type`. */
export const noteUpsertSchema = z
  .object({
    deckId: z.string().min(1),
    type: noteTypeSchema.default('basic'),
    front: z.string().trim().max(4000).optional(),
    back: z.string().trim().max(4000).optional(),
    text: z.string().trim().max(4000).optional(),
  })
  .superRefine((d, ctx) => {
    if (d.type === 'cloze') {
      if (!d.text || d.text.length === 0) {
        ctx.addIssue({ code: 'custom', path: ['text'], message: 'Informe o texto do cloze' });
      } else if (!/\{\{c\d+::[\s\S]*?\}\}/.test(d.text)) {
        ctx.addIssue({
          code: 'custom',
          path: ['text'],
          message: 'Use pelo menos uma marcação {{c1::…}}',
        });
      }
      return;
    }
    if (!d.front || d.front.length === 0) {
      ctx.addIssue({ code: 'custom', path: ['front'], message: 'Informe a frente' });
    }
    if (!d.back || d.back.length === 0) {
      ctx.addIssue({ code: 'custom', path: ['back'], message: 'Informe o verso' });
    }
  });
export type NoteUpsertInput = z.infer<typeof noteUpsertSchema>;
