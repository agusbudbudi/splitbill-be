import dotenv from "dotenv";

import User from "../lib/models/User.js";
import Review from "../lib/models/Review.js";
import SplitBillRecord from "../lib/models/SplitBillRecord.js";
import { connectDatabase } from "../lib/db.js";
import {
  createCorsHeaders,
  errorResponse,
  jsonResponse,
  noContentResponse,
} from "../lib/http.js";
import { HttpError, toHttpError } from "../lib/errors.js";
import { NOT_DROPOFF_SURVEY } from "../lib/dropOffSurvey.js";
import { withCache } from "../lib/cache.js";

dotenv.config();

// Trust numbers for the public landing page. Three cheap counts, cached per
// warm instance and at the CDN, since the landing only revalidates hourly.
const CACHE_TTL_MS = 10 * 60 * 1000;

async function computeStats() {
  const [registeredUsers, splitBillsCreated, ratingAgg] = await Promise.all([
    User.countDocuments({ isVerified: true }),
    // status "locked" = FINALIZED; also covers records saved before last_step existed
    SplitBillRecord.countDocuments({ status: "locked" }),
    Review.aggregate([
      { $match: NOT_DROPOFF_SURVEY },
      { $group: { _id: null, avgRating: { $avg: "$rating" }, count: { $sum: 1 } } },
    ]),
  ]);

  const rating = ratingAgg[0];
  return {
    registeredUsers,
    splitBillsCreated,
    // Floor to one decimal so 4.97 reads 4.9, never an inflated 5.0
    avgRating: rating ? Math.floor(rating.avgRating * 10) / 10 : null,
    reviewCount: rating?.count ?? 0,
    updatedAt: new Date().toISOString(),
  };
}

export async function handlePublicStats(event) {
  const headers = createCorsHeaders(event);
  const method = event?.httpMethod || event?.method || "GET";
  if (method === "OPTIONS") return noContentResponse(headers);

  try {
    if (method !== "GET") throw new HttpError(405, `Method ${method} not allowed`);

    const data = await withCache("public-stats", CACHE_TTL_MS, async () => {
      await connectDatabase();
      return computeStats();
    });

    return jsonResponse(
      200,
      { success: true, data },
      { ...headers, "Cache-Control": "public, max-age=300, s-maxage=3600" },
    );
  } catch (error) {
    console.error("Public stats handler error:", error);
    return errorResponse(toHttpError(error), headers);
  }
}
