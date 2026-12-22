import { z } from 'zod'

/** The newest results format this version of Atlas understands. */
export const RESULTS_VERSION = 1

export const UNITS = ['number', 'percent', 'dollars', 'hours'] as const
export type Unit = (typeof UNITS)[number]

const text = z.string().trim().min(1)
const id = z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, { error: 'should be lowercase words joined with dashes' })
const day = z.iso.date({ error: 'should be a date, like 2026-01-31' })

const metricValue = z.strictObject({
  /** The same id the company's settings use for a KPI. */
  metric: id,
  name: text.optional(),
  subSystem: id.optional(),
  /** Percent goes from 0 to 100, like targets do. */
  unit: z.enum(UNITS),
  /** Both days are included, in the company's time zone. Without `from`, it's a count at that moment. */
  window: z.strictObject({ from: day.optional(), to: day })
    .refine((w) => !w.from || w.from <= w.to, { error: 'should start before it ends' }),
  measuredAt: z.iso.datetime({ offset: true, error: 'should be a time with its time zone' }),
  source: text,
  /** Null with no error means there was nothing to count. */
  value: z.number().nullable(),
  /** Why it couldn't be measured. */
  error: text.optional(),
}).refine((v) => !v.error || v.value === null, { error: 'can’t have both a value and an error' })

/** What every system sends: its finished numbers. Unknown fields are refused, so nothing extra slips through. */
export const resultsFile = z.strictObject({
  version: z.literal(RESULTS_VERSION),
  system: id,
  values: z.array(metricValue),
})

export type MetricValue = z.output<typeof metricValue>
export type Results = z.output<typeof resultsFile>

export type ResultsRead = { results: Results; problems: [] } | { results: null; problems: string[] }

/** Check a system's results. One bad value refuses them all, so a half-read file never looks complete. */
export function readResults(data: unknown): ResultsRead {
  const read = resultsFile.safeParse(data)
  if (read.success) return { results: read.data, problems: [] }
  return { results: null, problems: read.error.issues.map((i) => `${i.path.join('.') || 'results'}: ${i.message}`) }
}
