import { test } from "node:test";
import assert from "node:assert/strict";
import type { AddressInfo } from "node:net";
import { once } from "node:events";
import { createApp } from "../src/api.js";
import type { ResearchDocument } from "../src/domain.js";

const documents: ResearchDocument[] = [{
  id: "DEMO", title: "Fictional engagement study", year: 2025, studyType: "trial",
  text: "Peer mentoring and engagement were measured in a fictional pilot. Engagement findings need independent replication.",
}];

test("HTTP review, analysis, grant drafting, validation, and errors work end to end", async () => {
  let factoryCalls = 0;
  const server = createApp(() => {
    factoryCalls++;
    return async () => ({ claims: [{ statement: "Invented source.", evidenceIds: ["BAD"] }], limitations: [] });
  }).listen(0, "127.0.0.1");
  await once(server, "listening");
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const post = (path: string, body: unknown) => fetch(base + path, {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
  });
  try {
    assert.equal((await fetch(base + "/health")).status, 200);
    assert.equal((await post("/review", {})).status, 400);
    let response = await post("/review", { documents, question: "mentoring engagement" });
    assert.equal(response.status, 200);
    assert.ok((await response.json()).claims.length);
    assert.equal(factoryCalls, 0);
    response = await post("/analyze", { csv: "score\n2\n4", column: "score" });
    assert.equal(response.status, 200);
    assert.equal((await response.json()).summary.mean, 3);
    assert.equal((await post("/analyze", { csv: "score\nbad", column: "score" })).status, 400);
    response = await post("/grant", {
      documents, aim: "Study mentoring and engagement.",
      funding: { title: "Fictional fund", requirements: [{ id: "R1", text: "Describe mentoring evidence." }] },
    });
    assert.equal(response.status, 200);
    assert.equal((await response.json()).status, "draft_requires_researcher_review");
    response = await post("/review", { documents, question: "mentoring engagement", mode: "model" });
    assert.equal(response.status, 502);
    assert.match((await response.json()).error, /outside its supplied context/);
    assert.equal((await fetch(base + "/no-such-route")).status, 404);
    assert.equal((await fetch(base + "/review", { method: "POST", headers: { "Content-Type": "application/json" }, body: "{" })).status, 400);
    assert.equal((await fetch(base + "/review", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ huge: "x".repeat(2_200_000) }) })).status, 413);
  } finally { await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve())); }
});

test("HTTP model calls are capped for the life of the process", async () => {
  let calls = 0;
  const server = createApp(() => {
    calls++;
    return async prompt => ({
      claims: [{ statement: "Needs review.", evidenceIds: [JSON.parse(prompt).evidence[0].id] }], limitations: [],
    });
  }).listen(0, "127.0.0.1");
  await once(server, "listening");
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  try {
    for (let i = 0; i < 21; i++) {
      const response = await fetch(base + "/review", { method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ documents, question: "mentoring engagement", mode: "model" }) });
      assert.equal(response.status, i < 20 ? 200 : 502);
      await response.json();
    }
    assert.equal(calls, 20);
  } finally { await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve())); }
});
