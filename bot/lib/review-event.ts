export type ReviewEvent = "APPROVE" | "REQUEST_CHANGES" | "COMMENT";

export type ReviewEventInput = {
  risk: "low" | "medium" | "high";
  score: number;
  blockers: readonly string[];
  autoApproveRecommended: boolean;
};

/** Host mirror of `post_review_decision` GitHub review event selection. */
export function selectReviewEvent(input: ReviewEventInput): ReviewEvent {
  if (input.blockers.length > 0) {
    return "REQUEST_CHANGES";
  }
  if (input.risk === "low" && input.autoApproveRecommended && input.score < 25) {
    return "APPROVE";
  }
  if (input.score > 95) {
    return "REQUEST_CHANGES";
  }
  return "COMMENT";
}