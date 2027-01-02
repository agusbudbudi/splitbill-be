import mongoose from "mongoose";
import SplitBillRecord from "../../lib/models/SplitBillRecord.js";
import User from "../../lib/models/User.js";
import { requireUser } from "../../lib/middleware/auth.js";
import { connectDatabase } from "../../lib/db.js";
import {
  createCorsHeaders,
  errorResponse,
  jsonResponse,
  noContentResponse,
} from "../../lib/http.js";
import { parseJsonBody } from "../../lib/parsers.js";
import { HttpError, toHttpError } from "../../lib/errors.js";
import { mapReceiptImages } from "./images.js";
import { sendSplitBillSummaryEmail } from "../../lib/email.js";
import { checkAndGrantAchievements } from "../../lib/userLevel.js";
export { mapDraft } from "./drafts/utils.js";

export async function notifySplitBillSaved(record, user) {
  const frontendUrl = process.env.FRONTEND_URL || "https://www.splitbill.my.id";
  // Plain data for the template (no Mongoose subdocuments / getters)
  const bill = typeof record.toObject === "function" ? record.toObject({ versionKey: false }) : record;
  try {
    await sendSplitBillSummaryEmail({
      email: user.email,
      name: user.name,
      activityName: record.activityName,
      occurredAt: record.occurredAt,
      // The full bill, so the email can show everything the result page does
      participants: bill.participants ?? [],
      expenses: bill.expenses ?? [],
      additionalExpenses: bill.additionalExpenses ?? [],
      summary: bill.summary ?? {},
      paymentMethods: bill.paymentMethodSnapshots ?? [],
      splitBillId: record._id.toString(),
      detailUrl: `${frontendUrl}/history/split-bill/${record._id.toString()}`,
      reviewUrl: `${frontendUrl}/review`,
    });
  } catch (emailError) {
    console.error("Failed to send split bill summary email:", emailError);
  }
}

export function mapRecord(record) {
  const doc = record.toObject({ versionKey: false });
  const ownerId = (() => {
    if (record.user && typeof record.user.toString === "function") {
      return record.user._id ? record.user._id.toString() : record.user.toString();
    }
    if (doc.user && typeof doc.user.toString === "function") {
      return doc.user._id ? doc.user._id.toString() : doc.user.toString();
    }
    return typeof doc.user === "string" ? doc.user : undefined;
  })();

  const owner = record.user && typeof record.user === "object" && record.user.name ? {
    id: record.user._id.toString(),
    name: record.user.name,
    email: record.user.email
  } : null;

  return {
    id: record._id.toString(),
    ownerId: ownerId ?? "",
    owner: owner,
    activityName: doc.activityName,
    occurredAt:
      doc.occurredAt instanceof Date
        ? doc.occurredAt.toISOString()
        : doc.occurredAt,
    participants: (doc.participants || []).map((participant) => ({
      id: participant.id,
      name: participant.name,
    })),
    expenses: doc.expenses || [],
    additionalExpenses: doc.additionalExpenses || [],
    paymentMethodIds: doc.paymentMethodIds || [],
    paymentMethodSnapshots: doc.paymentMethodSnapshots || [],
    summary: doc.summary,
    receiptImages: mapReceiptImages(record._id.toString(), doc.receiptImages),
    status: doc.status,
    last_step: doc.last_step,
    createdAt:
      record.createdAt instanceof Date
        ? record.createdAt.toISOString()
        : record.createdAt,
    updatedAt:
      record.updatedAt instanceof Date
        ? record.updatedAt.toISOString()
        : record.updatedAt,
  };
}

function ensureArray(value, message) {
  if (!Array.isArray(value)) {
    throw new HttpError(400, message);
  }
  return value;
}

function sanitizeParticipant(participant) {
  if (!participant || typeof participant !== "object") {
    throw new HttpError(400, "Peserta tidak valid");
  }

  const id = typeof participant.id === "string" ? participant.id.trim() : "";
  const name =
    typeof participant.name === "string" ? participant.name.trim() : "";

  if (!id || !name) {
    throw new HttpError(400, "Data peserta wajib diisi dengan benar");
  }

  return { id, name };
}

function sanitizeExpense(expense, errorMessage) {
  if (!expense || typeof expense !== "object") {
    throw new HttpError(400, errorMessage);
  }

  const id = typeof expense.id === "string" ? expense.id.trim() : "";
  const description =
    typeof expense.description === "string" ? expense.description.trim() : "";
  const paidBy =
    typeof expense.paidBy === "string" ? expense.paidBy.trim() : "";
  const amount = Number(expense.amount);
  const createdAt = Number(expense.createdAt);
  const participants = ensureArray(
    expense.participants,
    "Daftar peserta pada pengeluaran tidak valid"
  ).map((participantId) => {
    if (typeof participantId !== "string" || !participantId.trim()) {
      throw new HttpError(400, "ID peserta pada pengeluaran tidak valid");
    }
    return participantId.trim();
  });

  if (
    !id ||
    !description ||
    !paidBy ||
    Number.isNaN(amount) ||
    // amount < 0 || // Allow negative for promo
    Number.isNaN(createdAt)
  ) {
    throw new HttpError(400, errorMessage);
  }

  return {
    id,
    description,
    paidBy,
    amount,
    createdAt,
    participants,
  };
}

function sanitizeAdditionalExpense(expense) {
  const sanitized = sanitizeExpense(expense, "Additional expense tidak valid");
  const splitType =
    expense.splitType === "proportionally" ? "proportionally" : "equally";
  return { ...sanitized, splitType };
}

function sanitizeBaseExpense(expense) {
  return sanitizeExpense(expense, "Pengeluaran tidak valid");
}

function sanitizeSummary(summary) {
  if (!summary || typeof summary !== "object") {
    throw new HttpError(400, "Ringkasan split bill tidak valid");
  }

  const total = Number(summary.total);
  if (Number.isNaN(total)) {
    throw new HttpError(400, "Total ringkasan tidak valid");
  }

  const perParticipant = ensureArray(
    summary.perParticipant,
    "Ringkasan per peserta tidak valid"
  ).map((entry) => {
    if (!entry || typeof entry !== "object") {
      throw new HttpError(400, "Entry ringkasan peserta tidak valid");
    }

    const participantId =
      typeof entry.participantId === "string" ? entry.participantId.trim() : "";
    const paid = Number(entry.paid);
    const owed = Number(entry.owed);
    const balance = Number(entry.balance);

    if (
      !participantId ||
      Number.isNaN(paid) ||
      Number.isNaN(owed) ||
      Number.isNaN(balance)
    ) {
      throw new HttpError(400, "Data ringkasan peserta tidak valid");
    }

    const owedItems = ensureArray(
      entry.owedItems,
      "Daftar tagihan peserta tidak valid"
    ).map((item) => {
      if (!item || typeof item !== "object") {
        throw new HttpError(400, "Tagihan peserta tidak valid");
      }

      const itemId = typeof item.id === "string" ? item.id.trim() : "";
      const description =
        typeof item.description === "string" ? item.description.trim() : "";
      const amount = Number(item.amount);
      const type = item.type === "additional" ? "additional" : "base";

      if (!itemId || !description || Number.isNaN(amount)) {
        throw new HttpError(400, "Detail tagihan peserta tidak valid");
      }

      return { id: itemId, description, amount, type };
    });

    return {
      participantId,
      paid,
      owed,
      balance,
      owedItems,
    };
  });

  const settlements = ensureArray(
    summary.settlements,
    "Daftar pelunasan tidak valid"
  ).map((settlement) => {
    if (!settlement || typeof settlement !== "object") {
      throw new HttpError(400, "Pelunasan tidak valid");
    }

    const from =
      typeof settlement.from === "string" ? settlement.from.trim() : "";
    const to = typeof settlement.to === "string" ? settlement.to.trim() : "";
    const amount = Number(settlement.amount);

    if (!from || !to || Number.isNaN(amount) || amount < 0) {
      throw new HttpError(400, "Data pelunasan tidak valid");
    }

    return { from, to, amount };
  });

  return {
    total,
    perParticipant,
    settlements,
  };
}

function sanitizePaymentMethodSnapshot(method) {
  if (!method || typeof method !== "object") {
    throw new HttpError(400, "Snapshot metode pembayaran tidak valid");
  }

  const id = typeof method.id === "string" ? method.id.trim() : "";
  const category =
    method.category === "bank_transfer"
      ? "bank_transfer"
      : method.category === "ewallet"
      ? "ewallet"
      : null;
  const provider =
    typeof method.provider === "string" ? method.provider.trim() : "";
  const ownerName =
    typeof method.ownerName === "string" ? method.ownerName.trim() : "";
  const accountNumber =
    typeof method.accountNumber === "string"
      ? method.accountNumber.trim()
      : undefined;
  const phoneNumber =
    typeof method.phoneNumber === "string"
      ? method.phoneNumber.trim()
      : undefined;

  if (!id || !category || !provider || !ownerName) {
    throw new HttpError(400, "Data snapshot metode pembayaran tidak valid");
  }

  if (category === "bank_transfer" && !accountNumber) {
    throw new HttpError(
      400,
      "Snapshot bank transfer wajib memiliki accountNumber"
    );
  }
  if (category === "ewallet" && !phoneNumber) {
    throw new HttpError(400, "Snapshot e-wallet wajib memiliki phoneNumber");
  }

  return { id, category, provider, ownerName, accountNumber, phoneNumber };
}

function sanitizePayload(payload) {
  if (!payload || typeof payload !== "object") {
    throw new HttpError(400, "Payload tidak valid");
  }

  const activityName =
    typeof payload.activityName === "string" ? payload.activityName.trim() : "";
  const occurredAt =
    typeof payload.occurredAt === "string" ? payload.occurredAt : null;

  if (!activityName) {
    throw new HttpError(400, "Nama aktivitas wajib diisi");
  }

  if (!occurredAt || Number.isNaN(Date.parse(occurredAt))) {
    throw new HttpError(400, "Tanggal aktivitas tidak valid");
  }

  const participants = ensureArray(
    payload.participants,
    "Daftar peserta tidak valid"
  ).map(sanitizeParticipant);

  const expenses = ensureArray(
    payload.expenses,
    "Daftar pengeluaran tidak valid"
  ).map(sanitizeBaseExpense);

  const additionalExpenses = ensureArray(
    payload.additionalExpenses,
    "Daftar additional expense tidak valid"
  ).map(sanitizeAdditionalExpense);

  const paymentMethodIds = ensureArray(
    payload.paymentMethodIds,
    "Daftar metode pembayaran tidak valid"
  ).map((id) => {
    if (typeof id !== "string" || !id.trim()) {
      throw new HttpError(400, "ID metode pembayaran tidak valid");
    }
    return id.trim();
  });

  const paymentMethodSnapshots = ensureArray(
    payload.paymentMethodSnapshots ?? [],
    "Daftar snapshot metode pembayaran tidak valid"
  ).map(sanitizePaymentMethodSnapshot);

  const summary = sanitizeSummary(payload.summary);

  return {
    activityName,
    occurredAt: new Date(occurredAt),
    participants,
    expenses,
    additionalExpenses,
    paymentMethodIds,
    paymentMethodSnapshots,
    summary,
  };
}

export async function handleSplitBills(event) {
  const headers = createCorsHeaders(event);
  const method = event?.httpMethod || event?.method || "GET";

  if (method === "OPTIONS") {
    return noContentResponse(headers);
  }

  try {
    await connectDatabase();
    const user = await requireUser(event);

    if (method === "GET") {
      const url = new URL(event.url || `http://localhost${event.path || ""}`);
      const page = Math.max(parseInt(url.searchParams.get("page") || "1", 10) || 1, 1);
      const limit = Math.min(Math.max(parseInt(url.searchParams.get("limit") || "10", 10) || 10, 1), 50);
      const skip = (page - 1) * limit;

      const search = url.searchParams.get("search") || "";
      const searchRegex = search ? { $regex: search, $options: "i" } : null;

      // Date range filter on occurredAt
      const startDate = url.searchParams.get("startDate") || "";
      const endDate = url.searchParams.get("endDate") || "";
      const dateFilter = {};
      if (startDate) dateFilter.$gte = new Date(startDate);
      if (endDate) {
        const end = new Date(endDate);
        end.setHours(23, 59, 59, 999);
        dateFilter.$lte = end;
      }
      const occurredAtFilter =
        Object.keys(dateFilter).length > 0 ? { occurredAt: dateFilter } : {};

      // status filter: default to 'all' for admins (to show drafts too), and 'locked' for regular users
      const statusParam = url.searchParams.get("status") || (user.isAdmin ? "all" : "locked");
      const statusFilter =
        statusParam === "all"
          ? {}
          : statusParam === "editable"
          ? { status: "editable" }
          : { status: "locked" };

      // last_step filter
      const lastStepParam = url.searchParams.get("lastStep") || "all";
      const lastStepFilter =
        lastStepParam === "all" ? {} : { last_step: lastStepParam };

      let query = user.isAdmin
        ? { ...statusFilter, ...occurredAtFilter, ...lastStepFilter }
        : { user: user._id, ...statusFilter, ...occurredAtFilter, ...lastStepFilter };

      if (searchRegex) {
        const searchConditions = [
          { activityName: searchRegex },
          { "participants.name": searchRegex },
        ];

        // Search by full 24-char ObjectId
        if (mongoose.Types.ObjectId.isValid(search) && search.length === 24) {
          searchConditions.push({ _id: new mongoose.Types.ObjectId(search) });
        }

        if (user.isAdmin) {
          const matchingUsers = await User.find({
            $or: [{ name: searchRegex }, { email: searchRegex }],
          }).select("_id").lean();
          if (matchingUsers.length > 0) {
            searchConditions.push({ user: { $in: matchingUsers.map((u) => u._id) } });
          }
        }
        query = user.isAdmin
          ? { ...statusFilter, ...occurredAtFilter, ...lastStepFilter, $or: searchConditions }
          : { user: user._id, ...statusFilter, ...occurredAtFilter, ...lastStepFilter, $or: searchConditions };
      }

      // totalAmount is a sum over the whole filtered set, not just this page —
      // it doesn't change across pages 2, 3, ... of the same filter (the
      // frontend resets to page 1 on every filter change), so only recompute
      // it on page 1 instead of paying for the aggregate on every page load.
      const [totalItems, recordDocs, aggregateResult] = await Promise.all([
        SplitBillRecord.countDocuments(query),
        (() => {
          let q = SplitBillRecord.find(query)
            .sort({ updatedAt: -1 })
            .skip(skip)
            .limit(limit);
          if (user.isAdmin) q = q.populate("user", "name email");
          return q;
        })(),
        page === 1
          ? SplitBillRecord.aggregate([
              { $match: { ...query, "summary.total": { $exists: true } } },
              { $group: { _id: null, totalAmount: { $sum: "$summary.total" } } },
            ])
          : null,
      ]);

      const totalPages = Math.ceil(totalItems / limit);
      const totalAmount = page === 1 ? aggregateResult[0]?.totalAmount ?? 0 : null;

      return jsonResponse(
        200,
        {
          success: true,
          data: {
            records: recordDocs.map(mapRecord),
            pagination: {
              totalItems,
              totalPages,
              currentPage: page,
              limit,
            },
            aggregate: {
              totalAmount,
            },
          },
        },
        headers
      );
    }

    if (method === "POST") {
      const payload = await parseJsonBody(event);
      const sanitized = sanitizePayload(payload);

      const record = await SplitBillRecord.create({
        ...sanitized,
        user: user._id,
      });

      // Email send and achievement check are independent — run concurrently
      // instead of paying both latencies back-to-back on the save path.
      await Promise.all([
        notifySplitBillSaved(record, user),
        record.status === "locked"
          ? checkAndGrantAchievements(user._id, user.name).catch(
              (achievementError) => {
                console.error("checkAndGrantAchievements error:", achievementError);
              }
            )
          : Promise.resolve(),
      ]);

      return jsonResponse(
        201,
        {
          success: true,
          record: mapRecord(record),
        },
        headers
      );
    }

    throw new HttpError(405, `Method ${method} not allowed`);
  } catch (error) {
    console.error("Split bills handler error:", error);
    return errorResponse(toHttpError(error), headers);
  }
}

export default handleSplitBills;
