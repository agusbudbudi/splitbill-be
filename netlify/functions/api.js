import { createCorsHeaders, jsonResponse, noContentResponse } from "../../lib/http.js";

function getRequestPath(event) {
  // Netlify Functions v2: Request object with .url
  if (event && typeof event.url === "string") {
    try {
      const u = new URL(event.url);
      return u.pathname || "/";
    } catch (_) {
      // ignore URL parse errors
    }
  }

  // Try common proxy headers first (Netlify/AWS) to get the original URI
  try {
    const headers = event?.headers || {};
    const headerPath =
      (typeof headers.get === "function" &&
        (headers.get("x-forwarded-uri") ||
          headers.get("x-original-uri") ||
          headers.get("x-rewrite-url") ||
          headers.get("x-nf-original-pathname"))) ||
      headers["x-forwarded-uri"] ||
      headers["X-Forwarded-Uri"] ||
      headers["x-original-uri"] ||
      headers["X-Original-Uri"] ||
      headers["x-rewrite-url"] ||
      headers["X-Rewrite-Url"] ||
      headers["x-nf-original-pathname"];

    if (typeof headerPath === "string" && headerPath.trim()) {
      return headerPath;
    }
  } catch (_) {
    // ignore header parsing errors
  }

  // If rawUrl contains '/api/' or '/.netlify/functions/api', extract from there
  try {
    const raw = String(event?.rawUrl || "");
    const apiIdx = raw.indexOf("/api/");
    if (apiIdx >= 0) {
      return raw.substring(apiIdx);
    }
    const fnIdx = raw.indexOf("/.netlify/functions/api/");
    if (fnIdx >= 0) {
      return raw.substring(fnIdx);
    }
  } catch (_) {
    // ignore parsing errors
  }

  if (event?.rawUrl) {
    try {
      const url = new URL(event.rawUrl);
      return url.pathname || "/";
    } catch (error) {
      console.warn("Failed to parse rawUrl", event.rawUrl, error);
    }
  }

  return event?.path || "/";
}

function normalizePath(path) {
  if (!path) return "/";

  let p = path;

  // ensure it starts with a slash
  if (!p.startsWith("/")) {
    p = `/${p}`;
  }

  // strip Netlify functions prefix with an optional trailing slash
  p = p.replace(/^\/\.netlify\/functions\/api\/?/, "/");

  // collapse multiple slashes
  p = p.replace(/\/{2,}/g, "/");

  // trim trailing slashes except for root
  if (p.length > 1) {
    p = p.replace(/\/+$/, "");
  }

  return p || "/";
}

function extractSegments(path) {
  if (path === "/") {
    return [];
  }

  return path
    .split("/")
    .map((segment) => segment.trim())
    .filter(Boolean);
}

export async function handler(event, context) {
  const requestPath = getRequestPath(event);
  const normalizedPath = normalizePath(requestPath);
  
  // Handle OPTIONS preflight requests globally
  const method = event?.method || event?.httpMethod;
  if (method === "OPTIONS") {
    const headers = createCorsHeaders(event);
    return noContentResponse(headers);
  }

  let segments = extractSegments(normalizedPath);

  if (segments[0] === "api") {
    segments = segments.slice(1);
  }

  console.log("API Request Path:", normalizedPath, "Segments:", segments);

  try {
    if (segments.length === 0) {
      const headers = createCorsHeaders(event);
      return jsonResponse(200, { route: "root", requestPath, normalizedPath }, headers);
    }

    const [resource, subresource, ...rest] = segments;

    if (resource === "auth" && rest.length === 0) {
      switch (subresource) {
        case "login": {
          const { default: h } = await import("../../api/auth/login.js");
          return h(event, context);
        }
        case "register": {
          const { default: h } = await import("../../api/auth/register.js");
          return h(event, context);
        }
        case "logout": {
          const { default: h } = await import("../../api/auth/logout.js");
          return h(event, context);
        }
        case "refresh": {
          const { default: h } = await import("../../api/auth/refresh.js");
          return h(event, context);
        }
        case "me": {
          const { default: h } = await import("../../api/auth/me.js");
          return h(event, context);
        }
        case "verify": {
          const { default: h } = await import("../../api/auth/verify.js");
          return h(event, context);
        }
        case "resend-verification": {
          const { default: h } = await import("../../api/auth/resend-verification.js");
          return h(event, context);
        }
        case "google": {
          const { default: h } = await import("../../api/auth/google.js");
          return h(event, context);
        }
        default:
          break;
      }
    }

    if (resource === "participants") {
      if (!subresource && rest.length === 0) {
        const { default: h } = await import("../../api/participants/index.js");
        return h(event, context);
      }
      if (subresource && rest.length === 0) {
        const { default: h } = await import("../../api/participants/[participantId].js");
        return h(event, subresource, context);
      }
    }

    if (resource === "reviews" && rest.length === 0) {
      const { default: h } = await import("../../api/reviews.js");
      return h(event, context, subresource);
    }

    if (resource === "banners" && !subresource && rest.length === 0) {
      const { default: h } = await import("../../api/banners.js");
      return h(event, context);
    }

    if (resource === "users") {
      if (!subresource && rest.length === 0) {
        const { default: h } = await import("../../api/users.js");
        return h(event, context);
      }
      if (subresource && rest.length === 0) {
        const { default: h } = await import("../../api/user-by-id.js");
        return h(event, subresource, context);
      }
    }

    if (resource === "gemini-scan" && !subresource && rest.length === 0) {
      const { default: h } = await import("../../api/gemini-scan.js");
      return h(event, context);
    }

    if (resource === "insights" && !subresource && rest.length === 0) {
      const { default: h } = await import("../../api/insights.js");
      return h(event, context);
    }

    if (resource === "split-bills") {
      // Draft flow: /api/split-bills/drafts[/:draftId[/:action]]
      if (subresource === "drafts") {
        const [draftId, action] = rest;
        if (!draftId && rest.length === 0) {
          // POST /api/split-bills/drafts — create draft
          const { default: h } = await import("../../api/split-bills/drafts/index.js");
          return h(event, context);
        }
        if (draftId && rest.length === 1) {
          // GET/PUT /api/split-bills/drafts/:draftId — fetch or update draft
          const { default: h } = await import("../../api/split-bills/drafts/[draftId].js");
          return h(event, draftId, null, context);
        }
        if (draftId && action && rest.length === 2) {
          // POST /api/split-bills/drafts/:draftId/finalize
          const { default: h } = await import("../../api/split-bills/drafts/[draftId].js");
          return h(event, draftId, action, context);
        }
      }
      // Finalized records: /api/split-bills[/:recordId]
      if (!subresource && rest.length === 0) {
        const { default: h } = await import("../../api/split-bills/index.js");
        return h(event, context);
      }
      if (subresource && subresource !== "drafts" && rest.length === 0) {
        const { default: h } = await import("../../api/split-bills/[recordId].js");
        return h(event, subresource, context);
      }
      // /api/split-bills/:recordId/adjacent
      if (subresource && subresource !== "drafts" && rest.length === 1 && rest[0] === "adjacent") {
        const { handleSplitBillAdjacent } = await import("../../api/split-bills/[recordId].js");
        return handleSplitBillAdjacent(event, subresource, context);
      }
      // POST /api/split-bills/:recordId/images — upload receipt photo(s)
      if (subresource && subresource !== "drafts" && rest.length === 1 && rest[0] === "images") {
        const { handleUploadReceiptImages } = await import("../../api/split-bills/images.js");
        return handleUploadReceiptImages(event, subresource, context);
      }
      // GET /api/split-bills/:recordId/images/:imageId — stream a receipt photo
      if (subresource && subresource !== "drafts" && rest.length === 2 && rest[0] === "images") {
        const { handleGetReceiptImage } = await import("../../api/split-bills/images.js");
        return handleGetReceiptImage(event, subresource, rest[1], context);
      }
    }

    if (resource === "payment") {
      const { handlePaymentCreate, handleGetPaymentById } = await import("../../api/payment.js");
      if (subresource === "create" && rest.length === 0) {
        return handlePaymentCreate(event, context);
      }
      if (subresource && rest.length === 0) {
        return handleGetPaymentById(event, subresource, context);
      }
    }

    if (resource === "subscription-packages") {
      const { handleSubscriptionPackages, handleSubscriptionPackageById } = await import("../../api/subscription-packages.js");
      if (!subresource && rest.length === 0) {
        return handleSubscriptionPackages(event, context);
      }
      if (subresource && rest.length === 0) {
        if (subresource === "public") {
          return handleSubscriptionPackages(event, context, "public");
        }
        return handleSubscriptionPackageById(event, subresource, context);
      }
    }

    if (resource === "orders") {
      const { handleOrders, handleOrderById } = await import("../../api/orders.js");
      if (!subresource && rest.length === 0) {
        return handleOrders(event, context);
      }
      if (subresource === "create" && rest.length === 0) {
        return handleOrders(event, context);
      }
      if (subresource && rest.length === 0) {
        return handleOrderById(event, subresource, context);
      }
    }

    if (resource === "blogs") {
      if (!subresource && rest.length === 0) {
        const { default: h } = await import("../../api/blogs.js");
        return h(event, context);
      }
      if (subresource && rest.length === 0) {
        const { default: h } = await import("../../api/blog-by-id.js");
        return h(event, subresource, context);
      }
    }

    if (resource === "pakasir-webhook" && !subresource && rest.length === 0) {
      const { default: h } = await import("../../api/pakasir-webhook.js");
      return h(event, context);
    }

    if (resource === "segment-variables" && !subresource && rest.length === 0) {
      const { default: h } = await import("../../api/segment-variables.js");
      return h(event, context);
    }

    if (resource === "campaigns") {
      if ((!subresource || subresource === "preview") && rest.length === 0) {
        const { default: h } = await import("../../api/campaigns.js");
        return h(event, context);
      }
      if (subresource && subresource !== "preview") {
        const action = rest[0];
        const { default: h } = await import("../../api/campaign-by-id.js");
        return h(event, subresource, action, context);
      }
    }

    if (resource === "ad-campaigns") {
      if (subresource === "reorder" && rest.length === 0) {
        const { handleReorder } = await import("../../api/reorder.js");
        return handleReorder(event, "ad-campaigns");
      }
      if (!subresource && rest.length === 0) {
        const { handleAdCampaigns } = await import("../../api/ad-campaigns.js");
        return handleAdCampaigns(event, context);
      }
      if (subresource && rest.length === 0) {
        const { handleAdCampaignById } = await import("../../api/ad-campaign-by-id.js");
        return handleAdCampaignById(event, subresource, context);
      }
    }

    if (resource === "entry-points") {
      if (subresource === "reorder" && rest.length === 0) {
        const { handleReorder } = await import("../../api/reorder.js");
        return handleReorder(event, "entry-points");
      }
      if (!subresource && rest.length === 0) {
        const { handleEntryPoints } = await import("../../api/entry-points.js");
        return handleEntryPoints(event, context);
      }
      if (subresource && rest.length === 0) {
        const { handleEntryPointById } = await import("../../api/entry-point-by-id.js");
        return handleEntryPointById(event, subresource, context);
      }
    }

    if (resource === "landing-page" && !subresource && rest.length === 0) {
      const { handleLandingPage } = await import("../../api/landing-page.js");
      return handleLandingPage(event, context);
    }

    if (resource === "landing-assets" && rest.length === 0) {
      const { default: handleLandingAssets } = await import("../../api/landing-assets.js");
      return handleLandingAssets(event, subresource);
    }

    // Public trust numbers for the landing page (no auth)
    if (resource === "stats" && subresource === "public" && rest.length === 0) {
      const { handlePublicStats } = await import("../../api/public-stats.js");
      return handlePublicStats(event);
    }

    if (resource === "faqs" && rest.length === 0) {
      // /api/faqs, /api/faqs/import-defaults, /api/faqs/reorder → collection actions
      if (!subresource || subresource === "import-defaults" || subresource === "reorder") {
        const { handleFaqs } = await import("../../api/faqs.js");
        return handleFaqs(event, subresource || null, context);
      }
      const { handleFaqById } = await import("../../api/faq-by-id.js");
      return handleFaqById(event, subresource, context);
    }

    if (resource === "levels") {
      if (!subresource && rest.length === 0) {
        const { handleLevels } = await import("../../api/levels/index.js");
        return handleLevels(event, context);
      }
      if (subresource === "me" && rest.length === 0) {
        const { handleUserLevelMe } = await import("../../api/levels/me.js");
        return handleUserLevelMe(event, context);
      }
      if (subresource && rest[0] === "claim" && rest.length === 1) {
        const { handleLevelClaim } = await import("../../api/levels/claim.js");
        return handleLevelClaim(event, subresource, context);
      }
      if (subresource && rest.length === 0) {
        const { handleLevelById } = await import("../../api/levels/[levelId].js");
        return handleLevelById(event, subresource, context);
      }
    }

    if (resource === "split-later" && subresource === "buckets") {
      const [bucketId, action, receiptId] = rest;

      // /api/split-later/buckets
      if (!bucketId) {
        const { default: h } = await import("../../api/split-later/buckets/index.js");
        return h(event, context);
      }

      // /api/split-later/buckets/verify-ownership
      if (bucketId === "verify-ownership" && !action) {
        const { default: h } = await import("../../api/split-later/buckets/verify-ownership.js");
        return h(event, context);
      }

      // /api/split-later/buckets/:bucketId
      if (bucketId && !action) {
        const { default: h } = await import("../../api/split-later/buckets/[bucketId].js");
        return h(event, bucketId, context);
      }

      // /api/split-later/buckets/:bucketId/receipts
      if (bucketId && action === "receipts" && !receiptId) {
        const { default: h } = await import("../../api/split-later/buckets/receipts.js");
        return h(event, bucketId, context);
      }

      // /api/split-later/buckets/:bucketId/receipts/:receiptId
      if (bucketId && action === "receipts" && receiptId) {
        const { default: h } = await import("../../api/split-later/buckets/[receiptId].js");
        return h(event, bucketId, receiptId, context);
      }
    }

    const headers = createCorsHeaders(event);
    return jsonResponse(404, { success: false, error: "Not found" }, headers);
  } catch (error) {
    console.error("Unhandled API router error:", error);
    const headers = createCorsHeaders(event);
    return jsonResponse(500, { success: false, error: "Internal server error" }, headers);
  }
}

export default handler;
