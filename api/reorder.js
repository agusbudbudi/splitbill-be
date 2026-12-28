import mongoose from "mongoose";
import { connectDatabase } from "../lib/db.js";
import {
  createCorsHeaders,
  errorResponse,
  jsonResponse,
  noContentResponse,
} from "../lib/http.js";
import { parseJsonBody } from "../lib/parsers.js";
import { HttpError, toHttpError } from "../lib/errors.js";
import { invalidateCached } from "../lib/cache.js";

const MAX_ITEMS = 500;

/**
 * PUT /api/<resource>/reorder  (admin)
 * Body: { items: [{ _id, order }] }
 *
 * Writes every order in one bulkWrite so a drag-and-drop reorder lands
 * all-or-nothing from the admin's point of view. Uses updateOne, which skips
 * the model's pre-save hook on purpose: reordering is not a content edit and
 * should not bump updatedAt.
 */
async function loadModel(resource) {
  if (resource === "ad-campaigns") {
    const { default: Model } = await import("../lib/models/AdCampaign.js");
    return { Model, cacheKey: "ad-campaigns:public:active" };
  }
  if (resource === "entry-points") {
    const { default: Model } = await import("../lib/models/EntryPointCard.js");
    return { Model, cacheKey: "entry-points:public:active" };
  }
  throw new HttpError(404, `Reorder tidak tersedia untuk ${resource}`);
}

export async function handleReorder(event, resource) {
  const headers = createCorsHeaders(event);
  const method = event?.httpMethod || event?.method || "GET";

  if (method === "OPTIONS") {
    return noContentResponse(headers);
  }

  try {
    if (method !== "PUT") {
      throw new HttpError(405, `Method ${method} not allowed`);
    }

    await connectDatabase();
    const { requireAdmin } = await import("../lib/middleware/auth.js");
    await requireAdmin(event);

    const { Model, cacheKey } = await loadModel(resource);
    const body = await parseJsonBody(event);
    const items = body?.items;

    if (!Array.isArray(items) || items.length === 0) {
      throw new HttpError(400, "items wajib berupa array dan tidak boleh kosong");
    }
    if (items.length > MAX_ITEMS) {
      throw new HttpError(400, `Maksimal ${MAX_ITEMS} item per reorder`);
    }

    const seen = new Set();
    for (const item of items) {
      if (!item || !mongoose.isValidObjectId(item._id)) {
        throw new HttpError(400, "Setiap item wajib punya _id yang valid");
      }
      if (!Number.isInteger(item.order)) {
        throw new HttpError(400, "Setiap item wajib punya order berupa bilangan bulat");
      }
      const key = String(item._id);
      if (seen.has(key)) {
        throw new HttpError(400, "_id tidak boleh duplikat");
      }
      seen.add(key);
    }

    const ids = [...seen];
    const found = await Model.countDocuments({ _id: { $in: ids } });
    if (found !== ids.length) {
      throw new HttpError(404, "Sebagian item tidak ditemukan. Muat ulang halaman lalu coba lagi.");
    }

    await Model.bulkWrite(
      items.map(({ _id, order }) => ({
        updateOne: { filter: { _id }, update: { $set: { order } } },
      })),
      { ordered: false }
    );
    invalidateCached(cacheKey);

    return jsonResponse(
      200,
      { success: true, data: { updated: items.length }, message: "Urutan berhasil disimpan" },
      headers
    );
  } catch (error) {
    console.error(`Reorder ${resource} handler error:`, error);
    return errorResponse(toHttpError(error), headers);
  }
}

export default handleReorder;
