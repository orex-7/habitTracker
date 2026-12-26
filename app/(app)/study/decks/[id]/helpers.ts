/** Primeira linha da frente de um cartão, para exibição compacta na tabela. */
export function topOf(text: string): string {
  const firstLine = text.split('\n')[0] ?? '';
  return firstLine.length > 80 ? `${firstLine.slice(0, 80)}…` : firstLine;
}
