import { test } from "node:test";
import assert from "node:assert/strict";
import { analyzeDataset } from "../src/statistics.js";

test("statistics and sample standard deviation are reproducible", () => {
  const result = analyzeDataset({ csv: "score\n1\n2\n3", column: "score" });
  assert.deepEqual(result.summary, { n: 3, mean: 2, sampleStdDev: 1, min: 1, max: 3 });
  assert.deepEqual(result.includedRecords, [2, 3, 4]);
});
test("missing values are counted and not imputed", () => {
  const result = analyzeDataset({ csv: "score,other\n1,x\nNA,x\n,x\nN/A,x\n3,x", column: "score" });
  assert.equal(result.missingCount, 3);
  assert.equal(result.summary.n, 2);
  assert.equal(result.summary.mean, 2);
});
test("two-group differences are descriptive, not significance tests", () => {
  const result = analyzeDataset({ csv: "group,score\nA,2\nA,4\nB,6\nB,8", column: "score", groupBy: "group" });
  assert.equal(result.comparison!.meanDifference, -4);
  assert.match(result.comparison!.interpretation, /not a causal effect/);
});
test("quoted CSV group labels containing commas are parsed correctly", () => {
  const result = analyzeDataset({ csv: 'group,score\n"Group, one",2\n"Group, two",4', column: "score", groupBy: "group" });
  assert.equal(result.groups[0].label, "Group, one");
});
test("single observation has no sample standard deviation", () => {
  assert.equal(analyzeDataset({ csv: "score\n2", column: "score" }).summary.sampleStdDev, null);
});
for (const bad of ["NaN", "Infinity", "=SUM(1,2)", "3abc", "1e309"]) {
  test(`nonnumeric or nonfinite input is rejected: ${bad}`, () => {
    assert.throws(() => analyzeDataset({ csv: `score\n"${bad}"`, column: "score" }));
  });
}
test("duplicate headers and missing columns are rejected", () => {
  assert.throws(() => analyzeDataset({ csv: "score,score\n1,2", column: "score" }));
  assert.throws(() => analyzeDataset({ csv: "score\n1", column: "absent" }));
});
test("empty numeric columns are rejected", () => {
  assert.throws(() => analyzeDataset({ csv: "score\nNA", column: "score" }));
});
test("inconsistent CSV rows and malformed quoting are rejected", () => {
  assert.throws(() => analyzeDataset({ csv: "a,b\n1", column: "a" }));
  assert.throws(() => analyzeDataset({ csv: 'a\n"unclosed', column: "a" }));
});
test("missing group labels are rejected for included observations", () => {
  assert.throws(() => analyzeDataset({ csv: "group,score\n,3", column: "score", groupBy: "group" }));
});
test("numerical overflow is rejected instead of returning misleading numbers", () => {
  assert.throws(() => analyzeDataset({ csv: "score\n1e308\n-1e308", column: "score" }), /too large/);
});
test("dataset fingerprints change with data or analysis parameters", () => {
  const csv = "a,b\n1,2\n3,4";
  const a = analyzeDataset({ csv, column: "a" });
  assert.equal(a.metricId, analyzeDataset({ csv, column: "a" }).metricId);
  assert.notEqual(a.metricId, analyzeDataset({ csv, column: "b" }).metricId);
  assert.notEqual(a.datasetHash, analyzeDataset({ csv: csv + "\n5,6", column: "a" }).datasetHash);
});
