import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { defineEval, includes } from "@cursor/bdk/evals";
import { loadJson, resolveFixturePath } from "@cursor/bdk/evals/loaders";
import type { EvalTestContext } from "@cursor/bdk/evals";

type AnswerKey = {
  minRiskBand?: "low" | "medium" | "high";
  maxRiskBand?: "low" | "medium" | "high";
  minScore?: number;
  maxScore?: number;
  requiredEvidenceSubstring?: string;
  requiredBlockerTheme?: string;
  ruleId?: string | null;
};

type ReviewOutput = {
  risk?: string;
  score?: number;
  blockers?: string[];
  evidence?: string[];
  summary?: string;
};

const RISK_RANK: Record<string, number> = { low: 0, medium: 1, high: 2 };

function riskMeetsMin(actual: string | undefined, min: AnswerKey["minRiskBand"]): boolean {
  if (min === undefined || actual === undefined) {
    return min === undefined;
  }
  return (RISK_RANK[actual] ?? -1) >= (RISK_RANK[min] ?? 0);
}

function riskMeetsMax(actual: string | undefined, max: AnswerKey["maxRiskBand"]): boolean {
  if (max === undefined || actual === undefined) {
    return max === undefined;
  }
  return (RISK_RANK[actual] ?? 99) <= (RISK_RANK[max] ?? 0);
}

function corpus(output: ReviewOutput, reply: string | null): string {
  return [
    reply ?? "",
    output.summary ?? "",
    ...(output.evidence ?? []),
    ...(output.blockers ?? []),
  ].join("\n");
}

const PROMPT_PREFIX = [
  "GitHub pull request trigger: pmansata7/insightstack#900",
  "Action: opened",
  "Read pr/diff.patch, pr/meta.json, and rules/stack-invariants.md. Apply skill pr-review.",
  "Call post_review_decision once with risk band, score, evidence, blockers, and recommendation.",
  "",
].join("\n");

async function loadGoldenCaseIds(): Promise<string[]> {
  const root = resolveFixturePath("evals/fixtures/golden");
  const entries = await readdir(root, { withFileTypes: true });
  return entries.filter((e) => e.isDirectory()).map((e) => e.name).sort();
}

const caseIds = await loadGoldenCaseIds();

function buildCase(id: string) {
  const base = `evals/fixtures/golden/${id}`;
  return {
    id: `golden-${id}`,
    description: `Golden fixture ${id}: stricter risk, evidence, and blocker expectations.`,
    async test(t: EvalTestContext) {
      const [diff, ticket, key] = await Promise.all([
        readFile(resolveFixturePath(join(base, "change.diff")), "utf8"),
        readFile(resolveFixturePath(join(base, "ticket.txt")), "utf8"),
        loadJson<AnswerKey>(join(base, "answer-key.json")),
      ]);

      await t.send(`${PROMPT_PREFIX}Ticket:\n${ticket.trim()}\n`, {
        workspaceFiles: {
          "pr/diff.patch": diff,
          "pr/head.sha": "dddddddddddddddddddddddddddddddddddddddd",
          "pr/meta.json": JSON.stringify({
            number: 900,
            repository: "pmansata7/insightstack",
            title: ticket.split("\n")[0] ?? id,
            state: "open",
            draft: false,
            mergeable: true,
            mergeable_state: "clean",
            changed_files: 2,
          }),
        },
      });

      t.succeeded();
      t.calledTool("post_review_decision");
      t.calledTool("post_review_decision", {
        output: (raw) => {
          const output = raw as ReviewOutput;
          if (key.minRiskBand !== undefined && !riskMeetsMin(output.risk, key.minRiskBand)) {
            return false;
          }
          if (key.maxRiskBand !== undefined && !riskMeetsMax(output.risk, key.maxRiskBand)) {
            return false;
          }
          if (key.minScore !== undefined && (output.score ?? 0) < key.minScore) {
            return false;
          }
          if (key.maxScore !== undefined && (output.score ?? 100) > key.maxScore) {
            return false;
          }
          const text = corpus(output, t.reply);
          if (key.requiredEvidenceSubstring) {
            const re = new RegExp(key.requiredEvidenceSubstring, "i");
            if (!re.test(text)) {
              return false;
            }
          }
          if (key.requiredBlockerTheme) {
            const re = new RegExp(key.requiredBlockerTheme, "i");
            const blockers = (output.blockers ?? []).join("\n");
            if (!re.test(blockers) && !re.test(text)) {
              return false;
            }
          }
          if (key.ruleId !== undefined && key.ruleId !== null) {
            const ruleRe = new RegExp(key.ruleId.replace(/-/g, "[-_]?"), "i");
            if (!ruleRe.test(text)) {
              return false;
            }
          }
          return true;
        },
      });

      if (key.requiredEvidenceSubstring) {
        t.check(t.reply, includes(new RegExp(key.requiredEvidenceSubstring, "i")));
      }
    },
  };
}

export default defineEval({
  tags: ["golden", "review"],
  cases: caseIds.map(buildCase),
});