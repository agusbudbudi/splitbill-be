/**
 * "Split bill tersimpan" email: the whole saved bill, laid out like the web
 * app's result page (splitbill-web BillSummary): summary card with the total,
 * blue "Instruksi transfer" card, payment methods, per-person breakdown,
 * items and extra costs, then the review reward.
 *
 * Pure function (record in, HTML out) so it can be previewed locally without
 * sending anything: see scripts/preview-split-bill-email.js.
 *
 * Email-client rules followed here: tables for layout, inline styles only,
 * no SVG (Gmail drops it, avatars are DiceBear PNGs), a solid background
 * colour behind every gradient, and every user-supplied string escaped.
 */

// Tokens from splitbill-web src/app/globals.css
const C = {
  bg: "#F8F9FD",
  card: "#FFFFFF",
  fg: "#2D2D3E",
  muted: "#64748B",
  faint: "#94A3B8",
  line: "#F1F5F9",
  border: "#E2E8F0",
  primary: "#479FEA",
  primaryDeep: "#2563EB",
  primarySoft: "#E0F2FE",
  success: "#059669",
  successSoft: "#ECFDF5",
  danger: "#EF4444",
  slateChip: "#F1F5F9",
};
const FONT = "'Inter', -apple-system, 'Segoe UI', Roboto, Arial, sans-serif";
const RADIUS_CARD = "12px"; // rounded-sm
const RADIUS_ROW = "14px"; // rounded-md

// Rows beyond these are summarised, so a huge bill stays under Gmail's ~102KB clip
const MAX_ITEMS = 40;
const MAX_PEOPLE_ITEMS = 12;

const MERCHANT = "merchant";

// Images live on the web app (splitbill-web public/img). Overridable so a local
// preview can point at a dev server before the web deploy ships the asset.
// Apex domain: www 301-redirects here, and email images shouldn't go through a redirect
const ASSET_BASE = "https://splitbill.my.id";

export function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

const rupiah = (n) =>
  new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  })
    .format(Math.round(Number(n) || 0))
    .replace(/ /g, " ");

// Same avatars as the app (splitbill-web getFriendAvatarUrl), as PNG for email
const avatarUrl = (seed, size) =>
  `https://api.dicebear.com/11.x/jonna/png?backgroundColor=b6e3f4,c0aede,d1d4f9,ffd5dc,ffdfbf&size=${size * 2}&skinColor=f2ba8f,fccca6&seed=${encodeURIComponent(seed)}`;

const avatar = (seed, size, extra = "") =>
  `<img src="${avatarUrl(seed, size)}" width="${size}" height="${size}" alt="" style="display:block; width:${size}px; height:${size}px; border-radius:50%; background-color:#FFFFFF; border:0; ${extra}">`;

const text = (size, weight, color, extra = "") =>
  `font-family:${FONT}; font-size:${size}px; font-weight:${weight}; color:${color}; ${extra}`;

/** White section card with an optional heading row, like SectionCard p-3/p-4. */
const section = (inner, { title, aside, pad = "16px" } = {}) => `
  <tr><td style="padding-top:8px;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color:${C.card}; border-radius:${RADIUS_CARD};">
      <tr><td class="sec-pad" style="padding:${pad};">
        ${
          title
            ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
                <td style="${text(16, 700, C.fg)} padding:0 4px 8px;">${title}</td>
                ${aside ? `<td align="right" style="${text(12, 600, C.muted)} padding:0 4px 8px;">${aside}</td>` : ""}
              </tr></table>`
            : ""
        }
        ${inner}
      </td></tr>
    </table>
  </td></tr>`;

export function renderSplitBillSummaryEmail({
  name,
  activityName,
  occurredAt,
  participants = [],
  expenses = [],
  additionalExpenses = [],
  summary = {},
  paymentMethods = [],
  splitBillId,
  detailUrl,
  reviewUrl,
  assetBase = ASSET_BASE,
}) {
  // Participant ids are names today, but look them up so a future id scheme still reads well
  const nameOf = (id) => {
    if (id === MERCHANT) return "Merchant";
    const p = participants.find((x) => x.id === id);
    return p?.name || id || "";
  };
  const peopleIds = participants.map((p) => p.id);
  const safeActivity = escapeHtml(activityName || "Aktivitas Tanpa Nama");
  const formattedDate = new Date(occurredAt || Date.now()).toLocaleDateString("id-ID", {
    day: "2-digit",
    month: "long",
    year: "numeric",
  });
  const total = Number(summary.total) || 0;
  const settlements = (summary.settlements || []).filter((s) => Number(s.amount) >= 0.5);
  const perParticipant = summary.perParticipant || [];

  // ── Summary card ─────────────────────────────────────────────────────────
  const shownAvatars = participants.slice(0, 4);
  const extraPeople = participants.length - shownAvatars.length;
  const avatarStack = `
    <table role="presentation" cellpadding="0" cellspacing="0" align="right"><tr>
      ${shownAvatars
        .map((p, i) => `<td style="padding:0; ${i ? "padding-left:0;" : ""}">${avatar(p.name || p.id, 32, `border:2px solid #FFFFFF; ${i ? "margin-left:-8px;" : ""}`)}</td>`)
        .join("")}
      ${
        extraPeople > 0
          ? `<td><div style="width:32px; height:32px; line-height:32px; border-radius:50%; background-color:${C.slateChip}; border:2px solid #FFFFFF; margin-left:-8px; text-align:center; ${text(11, 700, "#475569")}">+${extraPeople}</div></td>`
          : ""
      }
    </tr></table>`;

  const summaryCard = section(`
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
      <tr><td style="${text(20, 700, C.fg, "line-height:1.3;")}">${safeActivity}</td></tr>
      <tr><td style="${text(12, 400, C.muted)} padding-top:4px;">📅 ${escapeHtml(formattedDate)}</td></tr>
      <tr><td style="padding-top:16px;"><div style="border-top:1px solid ${C.line}; font-size:0; line-height:0;">&nbsp;</div></td></tr>
      <tr><td style="padding-top:12px;">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
          <td valign="bottom">
            <div style="${text(12, 600, C.muted)}">Total tagihan</div>
            <div class="total" style="${text(30, 700, C.primary, "letter-spacing:-0.5px; line-height:1.2;")}">${rupiah(total)}</div>
          </td>
          <td valign="bottom" align="right" style="white-space:nowrap;">
            ${avatarStack}
            <div style="clear:both; ${text(12, 600, C.muted)} padding-top:4px; text-align:right;">${participants.length} orang</div>
          </td>
        </tr></table>
      </td></tr>
    </table>`);

  // ── Instruksi transfer (blue gradient card, white rows) ──────────────────
  const transferCard = settlements.length
    ? `
    <tr><td style="padding-top:8px;">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color:${C.primary}; background-image:linear-gradient(135deg, ${C.primary}, ${C.primaryDeep}); border-radius:${RADIUS_ROW};">
        <tr><td style="padding:12px;">
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
            <td width="36" valign="middle"><div style="width:36px; height:36px; line-height:36px; border-radius:50%; background-color:#FFFFFF; text-align:center; font-size:18px;">💸</div></td>
            <td valign="middle" style="padding-left:10px;">
              <div style="${text(14, 700, "#FFFFFF")}">Instruksi transfer</div>
              <div style="${text(12, 400, "#DBEAFE")}">${settlements.length} transfer biar semua lunas</div>
            </td>
          </tr></table>
          ${settlements
            .map(
              (s) => `
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-top:8px; background-color:#FFFFFF; border-radius:${RADIUS_ROW};">
            <tr>
              <td width="36" valign="middle" style="padding:10px 0 10px 12px;">${avatar(nameOf(s.from), 36)}</td>
              <td valign="middle" style="padding:10px 8px 10px 12px;">
                <div style="${text(14, 700, C.fg)}">${escapeHtml(nameOf(s.from))}</div>
                <div style="${text(12, 400, C.muted)} padding-top:2px;">→ ke <span style="font-weight:600; color:#4B4B5C;">${escapeHtml(nameOf(s.to))}</span></div>
              </td>
              <td valign="middle" align="right" style="padding:10px 12px 10px 0; white-space:nowrap; ${text(16, 700, C.primary)}">${rupiah(s.amount)}</td>
            </tr>
          </table>`,
            )
            .join("")}
        </td></tr>
      </table>
    </td></tr>`
    : section(`<div style="${text(14, 600, C.success)} text-align:center;">✓ Semua udah lunas, gak ada yang perlu transfer</div>`);

  // ── Metode pembayaran ───────────────────────────────────────────────────
  const paymentCard = paymentMethods.length
    ? section(
        paymentMethods
          .map((m, i) => {
            const number = m.accountNumber || m.phoneNumber || "";
            return `
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="${i ? `border-top:1px solid ${C.line};` : ""}">
          <tr><td style="padding:10px 4px;">
            <div style="${text(11, 700, C.muted, "text-transform:uppercase; letter-spacing:0.5px;")}">${escapeHtml(m.provider)}${m.category === "bank_transfer" ? " · Transfer bank" : " · E-wallet"}</div>
            ${number ? `<div style="${text(16, 700, C.fg, "letter-spacing:0.3px; padding-top:2px;")}">${escapeHtml(number)}</div>` : ""}
            ${m.ownerName ? `<div style="${text(12, 400, C.muted)} padding-top:2px;">a.n. ${escapeHtml(m.ownerName)}</div>` : ""}
          </td></tr>
        </table>`;
          })
          .join(""),
        { title: "Metode pembayaran" },
      )
    : "";

  // ── Rincian per orang ────────────────────────────────────────────────────
  const personRows = perParticipant
    .filter((p) => (Number(p.paid) || 0) > 0 || (Number(p.owed) || 0) !== 0)
    .map((p) => {
      const paid = Number(p.paid) || 0;
      const owed = Number(p.owed) || 0;
      const diff = owed - paid;
      const settled = Math.abs(diff) < 0.5;
      const receives = diff < 0;
      const status = settled
        ? `<span style="display:inline-block; padding:4px 10px; border-radius:999px; background-color:${C.slateChip}; ${text(12, 700, "#475569")}">✓ Lunas</span>`
        : `<div style="${text(12, 600, receives ? C.success : C.danger)}">${receives ? "Akan terima" : "Harus bayar"}</div>
           <div style="${text(16, 700, receives ? C.success : C.danger)} white-space:nowrap;">${rupiah(Math.abs(diff))}</div>`;
      const items = (p.owedItems || []).slice(0, MAX_PEOPLE_ITEMS);
      const moreItems = (p.owedItems || []).length - items.length;
      const itemsHtml = items.length
        ? `
        <tr><td colspan="3" style="padding:0 12px;"><div style="border-top:1px dashed ${C.border}; font-size:0; line-height:0;">&nbsp;</div></td></tr>
        <tr><td colspan="3" style="padding:8px 12px 10px;">
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
            ${items
              .map(
                (it) => `<tr>
              <td style="${text(12, 400, "#4B4B5C")} padding:2px 0;">${escapeHtml(it.description)}${
                Number(it.amount) < 0
                  ? ` <span style="padding:0 6px; border-radius:999px; background-color:${C.successSoft}; ${text(10, 700, C.success)}">Diskon</span>`
                  : ""
              }</td>
              <td align="right" style="${text(12, 600, Number(it.amount) < 0 ? C.success : C.fg)} padding:2px 0; white-space:nowrap;">${rupiah(it.amount)}</td>
            </tr>`,
              )
              .join("")}
            ${moreItems > 0 ? `<tr><td colspan="2" style="${text(12, 400, C.muted)} padding-top:2px;">+${moreItems} item lain</td></tr>` : ""}
          </table>
        </td></tr>`
        : "";
      return `
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-top:8px; background-color:#FFFFFF; border:1px solid ${C.border}; border-radius:${RADIUS_ROW};">
        <tr>
          <td width="40" valign="middle" style="padding:12px 0 12px 12px;">${avatar(nameOf(p.participantId), 40)}</td>
          <td valign="middle" style="padding:12px; ${text(14, 700, C.fg)}">${escapeHtml(nameOf(p.participantId))}</td>
          <td valign="middle" align="right" style="padding:12px 12px 12px 0;">${status}</td>
        </tr>
        ${itemsHtml}
        <tr><td colspan="3" style="background-color:#F8FAFC; border-top:1px solid ${C.line}; border-radius:0 0 ${RADIUS_ROW} ${RADIUS_ROW};">
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
            <td width="50%" style="padding:8px 12px;">
              <div style="${text(11, 400, C.muted)}">Sudah bayar</div>
              <div style="${text(14, 700, C.fg)}">${rupiah(paid)}</div>
            </td>
            <td width="50%" style="padding:8px 12px; border-left:1px solid ${C.line};">
              <div style="${text(11, 400, C.muted)}">Bagian dia</div>
              <div style="${text(14, 700, C.primary)}">${rupiah(owed)}</div>
            </td>
          </tr></table>
        </td></tr>
      </table>`;
    })
    .join("");
  const peopleCard = personRows ? section(personRows, { title: "Rincian per orang", pad: "12px" }) : "";

  // ── Item pengeluaran + biaya tambahan ───────────────────────────────────
  const splitMeta = (row) => {
    const who = (row.participants || []).filter((id) => peopleIds.length === 0 || peopleIds.includes(id));
    const everyone = who.length > 1 && peopleIds.length > 0 && peopleIds.every((id) => who.includes(id));
    const payer =
      row.paidBy === MERCHANT
        ? "Potongan merchant"
        : `<span style="font-weight:600; color:#4B4B5C;">${escapeHtml(nameOf(row.paidBy))}</span> bayar`;
    const split = who.length
      ? ` <span style="color:#CBD5E1;">•</span> dibagi ${
          everyone ? "semua" : who.length <= 3 ? who.map((id) => escapeHtml(nameOf(id))).join(", ") : `${who.length} orang`
        }`
      : "";
    return `<div style="${text(12, 400, C.muted)} padding-top:4px;">${payer}${split}</div>`;
  };
  const shownExpenses = expenses.slice(0, MAX_ITEMS);
  const moreExpenses = expenses.length - shownExpenses.length;
  const itemRows = shownExpenses
    .map(
      (e, i) => `
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="${i ? `border-top:1px solid ${C.line};` : ""}">
        <tr>
          <td valign="top" style="padding:12px 4px; ${text(14, 600, C.fg)}">${escapeHtml(e.description)}${splitMeta(e)}</td>
          <td valign="top" align="right" style="padding:12px 4px; white-space:nowrap; ${text(14, 700, Number(e.amount) < 0 ? C.success : C.fg)}">${rupiah(e.amount)}</td>
        </tr>
      </table>`,
    )
    .join("");
  const adxRows = additionalExpenses
    .map((a) => {
      const negative = Number(a.amount) < 0;
      const badge = `<span style="display:inline-block; margin-left:6px; padding:1px 8px; border-radius:999px; background-color:${C.primarySoft}; ${text(10, 700, "#0369A1")} vertical-align:middle;">${a.splitType === "proportionally" ? "Proporsional" : "Bagi rata"}</span>`;
      return `
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-top:1px solid ${C.line};">
        <tr>
          <td valign="top" style="padding:12px 4px; ${text(14, 600, C.fg)}">${escapeHtml(a.description)}${badge}${splitMeta(a)}</td>
          <td valign="top" align="right" style="padding:12px 4px; white-space:nowrap; ${text(14, 700, negative ? C.success : C.fg)}">${rupiah(a.amount)}</td>
        </tr>
      </table>`;
    })
    .join("");
  const subtotal = expenses.reduce((acc, e) => acc + (Number(e.amount) || 0), 0);
  const itemsCard = expenses.length
    ? section(
        `${itemRows}
        ${moreExpenses > 0 ? `<div style="${text(12, 400, C.muted)} padding:8px 4px;">+${moreExpenses} item lain, lihat lengkapnya di aplikasi</div>` : ""}
        ${
          additionalExpenses.length
            ? `<div style="${text(16, 700, C.fg)} padding:16px 4px 0;">Biaya &amp; potongan tambahan</div>${adxRows}`
            : ""
        }
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-top:4px; border-top:1px dashed ${C.border};">
          ${
            additionalExpenses.length
              ? `<tr>
            <td style="padding:10px 4px 0; ${text(12, 600, C.muted)}">Subtotal item</td>
            <td align="right" style="padding:10px 4px 0; ${text(12, 600, C.muted)} white-space:nowrap;">${rupiah(subtotal)}</td>
          </tr>`
              : ""
          }
          <tr>
            <td style="padding:10px 4px 0; ${text(14, 700, C.fg)}">Total tagihan</td>
            <td align="right" style="padding:10px 4px 0; ${text(16, 700, C.primary)} white-space:nowrap;">${rupiah(total)}</td>
          </tr>
        </table>`,
        { title: "Item pengeluaran", aside: `${expenses.length} item` },
      )
    : "";

  // ── CTA + review reward ─────────────────────────────────────────────────
  const button = (href, label, { solid = true } = {}) => `
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
      <td align="center" style="border-radius:${RADIUS_CARD}; ${solid ? `background-color:${C.primary};` : `background-color:#FFFFFF; border:1px solid #BFDBFE;`}">
        <a href="${escapeHtml(href)}" target="_blank" style="display:block; padding:14px 20px; ${text(15, 700, solid ? "#FFFFFF" : C.primary)} text-decoration:none; border-radius:${RADIUS_CARD};">${label}</a>
      </td>
    </tr></table>`;

  const ctaCard = section(`
    ${button(detailUrl, "Lihat detail &amp; bagikan →")}
    <div style="${text(12, 400, C.muted)} text-align:center; padding-top:10px;">Bagikan gambar struk atau link ke teman dari halaman detail.</div>`);

  const reviewCard = reviewUrl
    ? `
    <tr><td style="padding-top:8px;">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color:#EFF6FF; border:1px solid #DBEAFE; border-radius:${RADIUS_CARD};">
        <tr><td style="padding:16px;">
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
            <td width="44" valign="top"><div style="width:44px; height:44px; line-height:44px; border-radius:12px; background-color:#FFFFFF; text-align:center; font-size:22px;">⭐</div></td>
            <td valign="top" style="padding-left:12px;">
              <div style="${text(15, 700, C.fg)}">Dapat 5x Scan AI gratis</div>
              <div style="${text(13, 400, C.muted, "line-height:1.5;")} padding-top:2px;">Kasih review pertamamu soal Split Bill, bonusnya langsung masuk buat split bill berikutnya.</div>
            </td>
          </tr></table>
          <div style="padding-top:12px;">${button(reviewUrl, "Kasih review", { solid: false })}</div>
        </td></tr>
      </table>
    </td></tr>`
    : "";

  const preheader = `Total ${rupiah(total)} · ${participants.length} orang · ${settlements.length} transfer biar lunas`;

  return `<!DOCTYPE html>
<html lang="id">
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <meta name="color-scheme" content="light">
    <meta name="supported-color-schemes" content="light">
    <title>Split bill tersimpan</title>
    <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;600;700&display=swap" rel="stylesheet" type="text/css">
    <style>
      body { margin:0; padding:0; background-color:${C.bg}; -webkit-text-size-adjust:100%; }
      a[x-apple-data-detectors] { color:inherit !important; text-decoration:none !important; }
      @media (max-width: 560px) {
        .outer { padding:0 0 32px !important; }
        .sec-pad { padding-left:12px !important; padding-right:12px !important; }
        .total { font-size:26px !important; }
      }
    </style>
  </head>
  <body style="margin:0; padding:0; background-color:${C.bg};">
    <!-- Inbox preview line; the filler stops Gmail from appending the body text after it -->
    <div style="display:none; max-height:0; overflow:hidden; opacity:0; color:transparent; mso-hide:all;">${escapeHtml(preheader)}${"&#8199;&#847;&zwnj;&nbsp;".repeat(40)}</div>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color:${C.bg};">
      <tr><td align="center" class="outer" style="padding:32px 12px 48px;">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;">

          <!-- Compact header: one white card, status on the left, logo on the right -->
          <tr><td style="background-color:${C.card}; border-radius:${RADIUS_CARD}; padding:14px 16px;">
            <table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
              <td width="48" valign="middle"><img src="${assetBase}/img/email/saved-bill.png" width="48" height="48" alt="" style="display:block; width:48px; height:48px; border:0;"></td>
              <td valign="middle" style="padding-left:10px;">
                <div style="${text(16, 700, C.fg)}">Split bill tersimpan</div>
                <div style="${text(13, 400, C.muted, "line-height:1.5;")} padding-top:2px;">Hai ${escapeHtml(name || "kamu")}, rinciannya aman di riwayat.</div>
              </td>
              <td valign="middle" align="right" width="80" style="padding-left:8px;">
                <img src="${ASSET_BASE}/img/split-bill-logo-basic.png" alt="Split Bill" width="80" height="24" style="display:block; width:80px; height:24px; border:0; margin-left:auto;">
              </td>
            </tr></table>
          </td></tr>

          ${summaryCard}
          ${transferCard}
          ${paymentCard}
          ${peopleCard}
          ${itemsCard}
          ${ctaCard}
          ${reviewCard}

          <!-- Footer -->
          <tr><td align="center" style="padding:24px 16px 0; ${text(11, 400, C.faint, "line-height:1.8;")}">
            Email ini dikirim otomatis karena kamu menyimpan split bill di Split Bill.<br>
            ID: ${escapeHtml(splitBillId || "")}<br>
            © ${new Date().getFullYear()} Split Bill Online · <a href="mailto:split.bill.apps@gmail.com" style="color:${C.primary}; text-decoration:underline;">Butuh bantuan?</a>
          </td></tr>

        </table>
      </td></tr>
    </table>
  </body>
</html>`;
}
