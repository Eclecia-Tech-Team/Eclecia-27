/**
 * Eclecia is HITK's own fest, so its students run it through their own committees and can't be
 * Campus Ambassadors. Matches "HITK" and "Heritage Institute (of Technology)" in the usual
 * spellings, but not HITK's sister colleges (The Heritage College, Heritage Business School, ...).
 */
const HOST = /\bh\.?\s?i\.?\s?t\.?\s?k\b|\bheritage\s+inst(?:itute|\.)?(?:\s+of\s+tech(?:nology|\.)?)?\b/i;

export const isHostCollege = (college: string) => HOST.test(college.trim());

export const HOST_COLLEGE_MESSAGE =
  "The Campus Ambassador Programme is for students of other colleges. As the host institute, HITK runs Eclecia through its own committees, so HITK students can't apply.";
