import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { selectReviewEvent } from "./review-event.ts";

describe("selectReviewEvent", () => {
  it("requests changes when blockers are present regardless of score", () => {
    assert.equal(
      selectReviewEvent({
        risk: "medium",
        score: 50,
        blockers: ["failing check"],
        autoApproveRecommended: false,
      }),
      "REQUEST_CHANGES",
    );
  });

  it("approves low-risk auto-approve band", () => {
    assert.equal(
      selectReviewEvent({
        risk: "low",
        score: 20,
        blockers: [],
        autoApproveRecommended: true,
      }),
      "APPROVE",
    );
  });

  it("comments for high band below the auto-merge ceiling", () => {
    assert.equal(
      selectReviewEvent({
        risk: "high",
        score: 95,
        blockers: [],
        autoApproveRecommended: false,
      }),
      "COMMENT",
    );
  });

  it("requests changes when score exceeds 95 without blockers", () => {
    assert.equal(
      selectReviewEvent({
        risk: "high",
        score: 96,
        blockers: [],
        autoApproveRecommended: false,
      }),
      "REQUEST_CHANGES",
    );
  });
});