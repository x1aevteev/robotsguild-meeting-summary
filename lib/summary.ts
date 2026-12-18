export const MAX_TRANSCRIPT_LENGTH = 16_000

export type Summary = {
  summary: string
  tasks: { task: string; owner: string | null; deadline: string | null }[]
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isText(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0
}

// Adapted from the structural validator in Meeting Summarizer.
export function isSummary(value: unknown): value is Summary {
  return isRecord(value)
    && isText(value.summary)
    && Array.isArray(value.tasks)
    && value.tasks.every(item => isRecord(item)
      && isText(item.task)
      && (item.owner === null || isText(item.owner))
      && (item.deadline === null || isText(item.deadline)))
}

export function validateTranscript(text: string): string | null {
  if (!text.trim()) return 'Вставьте текст встречи.'
  if (text.length > MAX_TRANSCRIPT_LENGTH) {
    return 'Расшифровка слишком длинная. Сократите её до 16 000 символов.'
  }
  return null
}

export const EXAMPLE = 'Договорились выпустить первую версию в пятницу. Аня подготовит макет, Борис проверит форму.'
