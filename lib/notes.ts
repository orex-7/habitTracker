/** Tipos de nota suportados (como os note types básicos do Anki). */
export type NoteType = 'basic' | 'basic_reversed' | 'cloze';

export const NOTE_TYPES: NoteType[] = ['basic', 'basic_reversed', 'cloze'];

/** Campos de uma nota basic/basic_reversed (frente/verso). */
export interface BasicFields {
  front: string;
  back: string;
  [key: string]: string;
}

/** Campos de uma nota cloze (texto com marcações {{cN::…}}). */
export interface ClozeFields {
  text: string;
  [key: string]: string;
}

export type NoteFields = BasicFields | ClozeFields;

/** Uma nota mínima para geração (só o necessário). */
export interface NoteLike {
  type: string;
  fields: unknown;
}

/** Um cartão gerado a partir de uma nota. */
export interface GeneratedCard {
  front: string;
  back: string;
  ordinal: number;
}

/**
 * Extrai os campos de `fields` (que vem como Json no banco) com validação
 * defensiva. Retorna strings vazias quando ausentes/malformadas.
 */
function readBasicFields(fields: unknown): BasicFields {
  const f = (fields ?? {}) as Record<string, unknown>;
  return {
    front: typeof f.front === 'string' ? f.front : '',
    back: typeof f.back === 'string' ? f.back : '',
  };
}

function readClozeFields(fields: unknown): ClozeFields {
  const f = (fields ?? {}) as Record<string, unknown>;
  return { text: typeof f.text === 'string' ? f.text : '' };
}

/** Regex de uma marcação cloze: {{cN::texto}} (N inteiro ≥ 1). */
const CLOZE_RE = /\{\{c(\d+)::([\s\S]*?)\}\}/g;

/** Conjunto dos índices N distintos presentes num texto cloze (ordenado). */
export function clozeNumbers(text: string): number[] {
  const nums = new Set<number>();
  for (const m of text.matchAll(CLOZE_RE)) {
    const n = Number(m[1]);
    if (Number.isInteger(n) && n > 0) nums.add(n);
  }
  return [...nums].sort((a, b) => a - b);
}

/**
 * Renderiza o texto cloze ocultando/revelando um grupo (como no Anki):
 * - `reveal=false` (frente): apenas o grupo `n` vira `[...]`; os demais grupos
 *   aparecem com o conteúdo visível (contexto).
 * - `reveal=true` (verso): todos os grupos mostram o conteúdo real.
 *
 * Função pura.
 */
export function renderCloze(text: string, n: number, reveal: boolean): string {
  return text.replace(CLOZE_RE, (_match, groupStr: string, content: string) => {
    const group = Number(groupStr);
    if (!reveal && group === n) return '[...]';
    return content;
  });
}

/**
 * Gera os cartões (front/back/ordinal) de uma nota.
 *
 * - `basic`: 1 cartão (front → back).
 * - `basic_reversed`: 2 cartões (front → back e back → front).
 * - `cloze`: 1 cartão por grupo `{{cN::…}}` distinto; frente = texto com o
 *   grupo N oculto, verso = texto com o grupo N revelado.
 *
 * Função pura (sem framework/banco), totalmente testável.
 */
export function generateCards(note: NoteLike): GeneratedCard[] {
  switch (note.type) {
    case 'basic_reversed': {
      const { front, back } = readBasicFields(note.fields);
      return [
        { front, back, ordinal: 0 },
        { front: back, back: front, ordinal: 1 },
      ];
    }
    case 'cloze': {
      const { text } = readClozeFields(note.fields);
      return clozeNumbers(text).map((n, ordinal) => ({
        front: renderCloze(text, n, false),
        back: renderCloze(text, n, true),
        ordinal,
      }));
    }
    case 'basic':
    default: {
      const { front, back } = readBasicFields(note.fields);
      return [{ front, back, ordinal: 0 }];
    }
  }
}
