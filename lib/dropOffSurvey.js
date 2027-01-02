// Drop-off exit surveys are stored as Review documents whose text starts with
// "[Drop-off Survey Step N]" (see splitbill-web DropOffSurveyBottomSheet).
// They carry a rating, but it rates an abandoned flow, not the app, so
// satisfaction numbers must leave them out.
export const DROPOFF_SURVEY_PREFIX_RE = /^\[Drop-off Survey Step \d+\]/i;

export const dropOffSurveyStepRe = (step) =>
  new RegExp(`^\\[Drop-off Survey Step ${step}\\]`, "i");

/** Mongo filter for regular (non-survey) reviews */
export const NOT_DROPOFF_SURVEY = { review: { $not: DROPOFF_SURVEY_PREFIX_RE } };
