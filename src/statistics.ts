import { parse } from "csv-parse/sync";
import { DatasetSchema, digest, InputError } from "./domain.js";
import type { z } from "zod";

const missing = new Set(["", "NA", "N/A"]);
type Summary = { n: number; mean: number; sampleStdDev: number | null; min: number; max: number };
function describe(values: number[]): Summary {
  let mean = 0, m2 = 0, n = 0;
  for (const x of values) {
    n++;
    const delta = x - mean;
    mean += delta / n;
    m2 += delta * (x - mean);
    if (!Number.isFinite(mean) || !Number.isFinite(m2)) throw new InputError("Numeric range is too large for safe statistics");
  }
  return { n, mean, sampleStdDev: n > 1 ? Math.sqrt(Math.max(0, m2 / (n - 1))) : null,
    min: Math.min(...values), max: Math.max(...values) };
}

export function analyzeDataset(raw: z.input<typeof DatasetSchema>) {
  const input = DatasetSchema.parse(raw);
  let rows: string[][];
  try {
    rows = parse(input.csv, { bom: true, skip_empty_lines: true, max_record_size: 30_000 });
  } catch { throw new InputError("CSV could not be parsed; check quoting and consistent column counts"); }
  if (rows.length < 2 || rows.length > 10_001) throw new InputError("CSV must contain a header and 1–10,000 data records");
  const header = rows[0].map(s => s.trim());
  if (header.some(h => !h || h.length > 100) || new Set(header).size !== header.length)
    throw new InputError("CSV headers must be nonempty, unique, and at most 100 characters");
  const column = header.indexOf(input.column), group = input.groupBy ? header.indexOf(input.groupBy) : -1;
  if (column < 0 || (input.groupBy && group < 0)) throw new InputError("Requested CSV column does not exist");
  const values: number[] = [], records: number[] = [];
  const groups = new Map<string, number[]>();
  let missingCount = 0;
  for (let i = 1; i < rows.length; i++) {
    const value = rows[i][column].trim();
    if (missing.has(value.toUpperCase())) { missingCount++; continue; }
    if (!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(value) || !Number.isFinite(Number(value)))
      throw new InputError(`Record ${i + 1} has a nonnumeric value in ${input.column}`);
    const number = Number(value);
    values.push(number); records.push(i + 1);
    if (input.groupBy) {
      const label = rows[i][group].trim();
      if (!label) throw new InputError(`Record ${i + 1} has a missing group label`);
      if (label.length > 100) throw new InputError("Group labels must be at most 100 characters");
      if (!groups.has(label) && groups.size >= 30) throw new InputError("Grouping is limited to 30 groups");
      const observations = groups.get(label) ?? [];
      observations.push(number);
      groups.set(label, observations);
    }
  }
  if (!values.length) throw new InputError("Selected column contains no numeric observations");
  const datasetHash = digest(input.csv);
  const summary = describe(values);
  const grouped = [...groups].map(([label, numbers]) => ({ label, ...describe(numbers) }));
  return {
    metricId: `D-${digest(`${datasetHash}:${input.column}:${input.groupBy ?? ""}`).slice(0, 20)}`,
    datasetHash, column: input.column, groupBy: input.groupBy ?? null,
    totalRecords: rows.length - 1, missingCount, includedRecords: records, summary, groups: grouped,
    comparison: grouped.length === 2 ? {
      first: grouped[0].label, second: grouped[1].label, meanDifference: grouped[0].mean - grouped[1].mean,
      interpretation: "Descriptive difference only; not a causal effect or significance test.",
    } : null,
    limitations: ["No causal inference, significance test, or missing-data imputation.",
      "Record numbers are logical CSV records including the header, not physical line numbers."],
  };
}
