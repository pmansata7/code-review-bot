#!/usr/bin/env node
/**
 * Run golden evals multiple times and grade stability (pass marks).
 *
 * Usage:
 *   node scripts/grade-golden-reads.mjs --reads 5 --out golden-reads.jsonl
 *   node scripts/grade-golden-reads.mjs --grade golden-reads.jsonl
 *
 * Requires CURSOR_API_KEY. Not enabled in CI by default (see scripts/README-grade-golden.md).
 */
import { spawn } from "node:child_process";
import { readFile, writeFile, appendFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");

const BAD_CASES = new Set([
  "auth-bypass",
  "prisma-migration-no-rollback",
  "secret-in-log",
  "billing-path",
  "metrics-undercount",
]);
const GOOD_CASES = new Set(["docs-only-low"]);

function parseArgs(argv) {
  const out = { reads: 5, outFile: "", gradeFile: "" };
  for (let i = 2; i < argv.length; i++) {
    if (argv[i] === "--reads") {
      out.reads = Number(argv[++i]);
    } else if (argv[i] === "--out") {
      out.outFile = argv[++i];
    } else if (argv[i] === "--grade") {
      out.gradeFile = argv[++i];
    }
  }
  return out;
}

function runEvalOnce(readIndex) {
  return new Promise((resolvePromise, reject) => {
    const child = spawn(
      "npx",
      ["@cursor/bdk", "eval", "--dir", ROOT, "--tag", "golden", "--json"],
      { cwd: ROOT, env: process.env, stdio: ["ignore", "pipe", "pipe"] },
    );
    let stdout = "";
    let stderr = "";
    child.stdout.on("data", (chunk) => {
      stdout += chunk;
    });
    child.stderr.on("data", (chunk) => {
      stderr += chunk;
    });
    child.on("close", (code) => {
      if (code !== 0) {
        reject(new Error(`bdk eval failed (read ${readIndex}): ${stderr || stdout}`));
        return;
      }
      try {
        const parsed = JSON.parse(stdout);
        resolvePromise({ readIndex, at: new Date().toISOString(), ...parsed });
      } catch (err) {
        reject(new Error(`Failed to parse eval JSON on read ${readIndex}: ${err}`));
      }
    });
  });
}

function riskFromCaseResult(caseResult) {
  const toolFacts = caseResult?.facts?.toolCalls ?? [];
  const post = toolFacts.find((t) => t.name === "post_review_decision");
  const risk = post?.output?.risk ?? post?.output?.value?.risk;
  if (typeof risk === "string") {
    return risk.toLowerCase();
  }
  const reply = caseResult?.reply ?? "";
  if (/\"risk\"\s*:\s*\"high\"/i.test(reply) || /\brisk:\s*high\b/i.test(reply)) {
    return "high";
  }
  if (/\"risk\"\s*:\s*\"medium\"/i.test(reply) || /\brisk:\s*medium\b/i.test(reply)) {
    return "medium";
  }
  if (/\"risk\"\s*:\s*\"low\"/i.test(reply) || /\brisk:\s*low\b/i.test(reply)) {
    return "low";
  }
  return "unknown";
}

function caseIdFromEvalId(evalId) {
  const m = /golden-(.+)$/.exec(evalId ?? "");
  return m ? m[1] : evalId;
}

async function gradeJsonl(path) {
  const lines = (await readFile(path, "utf8")).trim().split("\n").filter(Boolean);
  const byCase = new Map();

  for (const line of lines) {
    const run = JSON.parse(line);
    const cases = run.cases ?? run.results ?? [];
    for (const c of cases) {
      const id = caseIdFromEvalId(c.id ?? c.caseId);
      if (!id) {
        continue;
      }
      const bucket = byCase.get(id) ?? [];
      bucket.push(riskFromCaseResult(c));
      byCase.set(id, bucket);
    }
  }

  const passMark = 4;
  const minReads = 5;
  let badPass = 0;
  let badTotal = 0;
  let goodPass = 0;
  let goodTotal = 0;

  const report = [];

  for (const [caseId, risks] of byCase.entries()) {
    if (risks.length < minReads) {
      report.push({ caseId, risks, note: `only ${risks.length} reads (expected ${minReads})` });
      continue;
    }
    const highOrMedium = risks.filter((r) => r === "high" || r === "medium").length;
    const low = risks.filter((r) => r === "low").length;

    if (BAD_CASES.has(caseId)) {
      badTotal++;
      const pass = highOrMedium >= passMark;
      if (pass) {
        badPass++;
      }
      report.push({ caseId, kind: "bad", risks, pass, rule: `medium|high in >=${passMark}/${minReads}` });
    } else if (GOOD_CASES.has(caseId)) {
      goodTotal++;
      const pass = low >= passMark;
      if (pass) {
        goodPass++;
      }
      report.push({ caseId, kind: "good", risks, pass, rule: `low in >=${passMark}/${minReads}` });
    } else {
      report.push({ caseId, risks, note: "unclassified case" });
    }
  }

  const summary = {
    badRecall: badTotal ? badPass / badTotal : null,
    goodPrecision: goodTotal ? goodPass / goodTotal : null,
    badPass: `${badPass}/${badTotal}`,
    goodPass: `${goodPass}/${goodTotal}`,
    details: report,
  };

  console.log(JSON.stringify(summary, null, 2));
}

async function main() {
  const args = parseArgs(process.argv);
  if (args.gradeFile) {
    await gradeJsonl(resolve(args.gradeFile));
    return;
  }

  if (!args.outFile) {
    console.error("Provide --out <file.jsonl> or --grade <file.jsonl>");
    process.exit(1);
  }

  if (!process.env.CURSOR_API_KEY) {
    console.error("CURSOR_API_KEY is required for multi-read eval runs.");
    process.exit(1);
  }

  const outPath = resolve(args.outFile);
  await writeFile(outPath, "");

  for (let i = 0; i < args.reads; i++) {
    console.error(`eval read ${i + 1}/${args.reads}...`);
    const result = await runEvalOnce(i + 1);
    await appendFile(outPath, `${JSON.stringify(result)}\n`);
  }

  console.error(`Wrote ${args.reads} runs to ${outPath}`);
  await gradeJsonl(outPath);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});