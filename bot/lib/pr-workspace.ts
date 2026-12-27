import type { GitHubEventContext } from "@cursor/bdk/channels/github";

const MAX_DIFF_CHARS = 150_000;
const MAX_RULE_EXCERPT_CHARS = 8_000;

const REPO_RULE_CANDIDATE_PATHS = ["docs/SECURITY.md", "docs/review-rules.md"] as const;

type WorkspaceClient = Pick<GitHubEventContext, "github" | "repository">;

type Octokit = Awaited<ReturnType<WorkspaceClient["github"]["getOctokit"]>>;

export type DiffEnrichmentOpts = {
  /** Fetched repo rule file body (e.g. docs/SECURITY.md). */
  rulesContent?: string;
  rulesPath?: string;
  /** Note appended to pr/context.md (compare API, truncation, future -W). */
  compareNote?: string;
};

/**
 * Attach rule excerpts alongside the PR diff for the review workspace.
 *
 * Prefer widening diffs via check_suite + checked-out SHAs and `git diff -W` in a
 * future GHA replay step; this helper only documents enrichment and keeps the
 * unified diff within {@link MAX_DIFF_CHARS}.
 */
export function enrichDiffWithContext(
  diff: string,
  opts: DiffEnrichmentOpts = {},
): { diff: string; contextMd?: string; rulesMd?: string } {
  const truncatedDiff =
    diff.length > MAX_DIFF_CHARS
      ? `${diff.slice(0, MAX_DIFF_CHARS)}\n…[truncated at ${MAX_DIFF_CHARS} chars]\n`
      : diff;

  const contextLines = [
    "# PR review context",
    "",
    "Diff source: GitHub Pull Request unified diff API (`application/vnd.github.v3.diff`).",
    "",
    "Future: on check_suite replay with a full checkout, generate `git diff -W base...head`",
    "and optional callee excerpts for touched call sites instead of API-only diffs.",
    "",
  ];

  if (opts.compareNote) {
    contextLines.push(opts.compareNote, "");
  }

  if (opts.rulesPath && opts.rulesContent) {
    const excerpt =
      opts.rulesContent.length > MAX_RULE_EXCERPT_CHARS
        ? `${opts.rulesContent.slice(0, MAX_RULE_EXCERPT_CHARS)}\n…[rule excerpt truncated]\n`
        : opts.rulesContent;
    contextLines.push(
      "## Repo rules excerpt",
      "",
      `Source: \`${opts.rulesPath}\` (first ${MAX_RULE_EXCERPT_CHARS} chars)`,
      "",
      excerpt,
      "",
    );
  }

  const rulesMd =
    opts.rulesContent !== undefined
      ? opts.rulesContent.length > MAX_RULE_EXCERPT_CHARS
        ? `${opts.rulesContent.slice(0, MAX_RULE_EXCERPT_CHARS)}\n…[truncated]\n`
        : opts.rulesContent
      : undefined;

  const contextMd = contextLines.length > 6 ? contextLines.join("\n") : undefined;

  return { diff: truncatedDiff, contextMd, rulesMd };
}

async function fetchRepoRuleFile(
  octokit: Octokit,
  owner: string,
  repo: string,
): Promise<{ path: string; content: string } | null> {
  for (const path of REPO_RULE_CANDIDATE_PATHS) {
    try {
      const { data } = await octokit.rest.repos.getContent({ owner, repo, path });
      if (!Array.isArray(data) && data.type === "file" && "content" in data && data.content) {
        const content = Buffer.from(data.content, "base64").toString("utf8");
        return { path, content };
      }
    } catch {
      // try next candidate
    }
  }
  return null;
}

async function fetchCompareDiff(
  octokit: Octokit,
  owner: string,
  repo: string,
  baseSha: string,
  headSha: string,
): Promise<string | null> {
  try {
    const compare = await octokit.rest.repos.compareCommitsWithBasehead({
      owner,
      repo,
      basehead: `${baseSha}...${headSha}`,
      mediaType: { format: "diff" },
    });
    const text = String(compare.data);
    return text.length > 0 ? text : null;
  } catch {
    return null;
  }
}

export async function buildPrWorkspaceFiles(
  ctx: WorkspaceClient,
  prNumber: number,
): Promise<Record<string, string>> {
  const octokit = await ctx.github.getOctokit();
  const owner = ctx.repository.owner;
  const repo = ctx.repository.name;
  const pull = { owner, repo, pull_number: prNumber };

  const [meta, prDiffRes, ruleFile] = await Promise.all([
    octokit.rest.pulls.get(pull),
    octokit.rest.pulls.get({ ...pull, mediaType: { format: "diff" } }),
    fetchRepoRuleFile(octokit, owner, repo),
  ]);

  const baseSha = meta.data.base.sha;
  const headSha = meta.data.head.sha;
  let prDiffText = String(prDiffRes.data);

  let compareNote: string | undefined;
  const compareDiff = await fetchCompareDiff(octokit, owner, repo, baseSha, headSha);
  if (compareDiff !== null) {
    if (compareDiff.length > prDiffText.length && compareDiff.length <= MAX_DIFF_CHARS) {
      prDiffText = compareDiff;
      compareNote =
        "Diff widened: used `repos.compare` (`base...head`) diff because it was longer than the PR diff endpoint within the size cap.";
    } else if (compareDiff.length !== prDiffText.length) {
      compareNote = `Also fetched compare diff (${compareDiff.length} chars) vs PR diff (${prDiffText.length} chars); kept PR diff endpoint output under ${MAX_DIFF_CHARS} char cap.`;
    } else {
      compareNote = "Compare API diff matched PR diff length; no widening applied.";
    }
  } else {
    compareNote = "Compare API diff unavailable; using PR diff endpoint only.";
  }

  const { diff, contextMd, rulesMd } = enrichDiffWithContext(prDiffText, {
    rulesContent: ruleFile?.content,
    rulesPath: ruleFile?.path,
    compareNote,
  });

  const fullName = `${owner}/${repo}`;
  const metaJson = JSON.stringify(
    {
      number: meta.data.number,
      repository: fullName,
      title: meta.data.title,
      state: meta.data.state,
      draft: meta.data.draft,
      mergeable: meta.data.mergeable,
      mergeable_state: meta.data.mergeable_state,
      changed_files: meta.data.changed_files,
      additions: meta.data.additions,
      deletions: meta.data.deletions,
      head: { ref: meta.data.head.ref, sha: headSha },
      base: { ref: meta.data.base.ref, sha: baseSha },
      html_url: meta.data.html_url,
    },
    null,
    2,
  );

  const files: Record<string, string> = {
    "pr/diff.patch": diff,
    "pr/head.sha": headSha,
    "pr/meta.json": metaJson,
  };

  if (contextMd) {
    files["pr/context.md"] = contextMd;
  }
  if (rulesMd !== undefined) {
    files["pr/rules.md"] = rulesMd;
  }

  return files;
}