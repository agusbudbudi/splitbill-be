import { useState, useEffect, useCallback, useMemo } from "react";
import { Link } from "react-router-dom";
import { usePageMeta } from "../lib/usePageMeta";
import {
  Star, MessageSquare, Phone, Globe, TrendingUp, UserCheck,
  AlertTriangle, ClipboardList, Pencil,
} from "lucide-react";
import {
  LineChart, Line, BarChart, Bar, ComposedChart, XAxis, YAxis,
  CartesianGrid, Tooltip, ResponsiveContainer, Cell, PieChart, Pie,
} from "recharts";
import {
  Card, CardHeader, CardBody,
  StatCard, SearchInput, Select, Badge, Button, Avatar,
  Table, Thead, Tbody, Tr, Th, Td, TableSkeleton,
  EmptyState, Pagination, Modal, ModalBody, ModalFooter, useToast, ResetFiltersButton,
} from "../components/ui";
import { formatDateTime } from "../lib/utils";
import { apiFetch } from "../lib/api";

const PRIMARY = "#479fea";

// Name typed on the review form, linked to the submitting account when the
// reviewer was logged in. Guests (userId null) get a "Guest" badge.
function ReviewerCell({ review }) {
  // Populated → { _id, name, email, image }; an unpopulated API answers a bare id
  const user =
    typeof review.userId === "string"
      ? { _id: review.userId }
      : review.userId || null;

  if (!user?._id) {
    return (
      <div className="flex flex-col items-start gap-1">
        <span className="font-semibold text-foreground">{review.name}</span>
        <Badge variant="neutral">Guest</Badge>
      </div>
    );
  }

  const accountName = user.name || user.email || review.name || "User";
  return (
    <Link
      to={`/users/${user._id}`}
      className="group flex items-center gap-2"
      title="Buka detail user"
    >
      <Avatar name={accountName} src={user.image} size="sm" />
      <div className="min-w-0">
        <div className="font-semibold text-foreground group-hover:text-primary group-hover:underline">
          {review.name}
        </div>
        <div className="text-[11px] text-muted-foreground truncate max-w-[180px]">
          {user.email || "Akun terdaftar"}
        </div>
      </div>
    </Link>
  );
}
const SUCCESS = "#22c55e";
const WARNING = "#f59e0b";
const DANGER = "#ef4444";
const PURPLE = "#a78bfa";

const CATEGORY_COLORS = [PRIMARY, DANGER, WARNING, SUCCESS, PURPLE, "#0ea5e9", "#ec4899", "#64748b"];

const MONTH_LABELS = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];
function periodLabel(period) {
  if (!period) return "";
  if (/^\d{4}-\d{2}-\d{2}$/.test(period)) {
    const [, m, d] = period.split("-");
    return `${parseInt(d, 10)} ${MONTH_LABELS[parseInt(m, 10) - 1]}`;
  }
  const [, m] = period.split("-");
  return MONTH_LABELS[parseInt(m, 10) - 1];
}

// Custom tooltip for charts
function ChartTooltip({ active, payload, label, valueFormatter }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="bg-white border border-border rounded-sm shadow-lg px-3 py-2 text-xs">
      <p className="font-semibold text-foreground mb-1">{periodLabel(label) || label}</p>
      {payload.map((p) => (
        <p key={p.dataKey} style={{ color: p.color }}>
          {p.name}: {valueFormatter ? valueFormatter(p.value, p.name) : p.value}
        </p>
      ))}
    </div>
  );
}

function SectionTitle({ children }) {
  return <h2 className="text-sm font-bold text-foreground">{children}</h2>;
}

// Horizontal bar scaled to a 0-5 rating, used for segment comparisons
function SegmentRatingBar({ label, avgRating, count, color }) {
  const width = Math.max(4, (avgRating / 5) * 100);
  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between text-xs">
        <span className="font-medium text-foreground">{label}</span>
        <span className="text-muted-foreground">
          {avgRating.toFixed(1)} ⭐ · {count.toLocaleString("id-ID")} review
        </span>
      </div>
      <div className="h-2.5 bg-muted rounded-full overflow-hidden">
        <div className="h-full rounded-full transition-all duration-700" style={{ width: `${width}%`, background: color }} />
      </div>
    </div>
  );
}

// Horizontal bar scaled to a 0-100 percentage, used for completion-rate comparisons
function PercentBar({ label, value, sublabel, color }) {
  const width = Math.max(4, value);
  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between text-xs">
        <span className="font-medium text-foreground">{label}</span>
        <span className="text-muted-foreground">{sublabel}</span>
      </div>
      <div className="h-7 bg-muted rounded-sm overflow-hidden">
        <div
          className="h-full rounded-sm flex items-center px-3 transition-all duration-700"
          style={{ width: `${width}%`, background: color }}
        >
          <span className="text-white text-[10px] font-bold whitespace-nowrap">{value}%</span>
        </div>
      </div>
    </div>
  );
}

// Last insights/stats payloads, shown instantly on revisit while fresh copies load
const INSIGHTS_CACHE_KEY = "admin:review-insights";
const STATS_CACHE_KEY = "admin:review-stats";

function readCache(key) {
  try {
    const raw = sessionStorage.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function writeCache(key, data) {
  try {
    sessionStorage.setItem(key, JSON.stringify(data));
  } catch {
    // storage full or blocked: cache is only a convenience
  }
}

const readCachedInsights = () => readCache(INSIGHTS_CACHE_KEY);

// Reusable star rating display
function StarRating({ rating }) {
  return (
    <div className="flex gap-0.5">
      {[...Array(5)].map((_, i) => (
        <Star
          key={i}
          size={13}
          fill={i < rating ? "currentColor" : "none"}
          className={i < rating ? "text-warning" : "text-border"}
        />
      ))}
    </div>
  );
}

const RATING_OPTIONS = [
  { value: "", label: "Semua Rating" },
  ...[5, 4, 3, 2, 1].map((n) => ({ value: String(n), label: `${n} Bintang` })),
];

const LANDING_OPTIONS = [
  { value: "", label: "Semua Landing" },
  { value: "true", label: "Di Landing" },
  { value: "false", label: "Tidak Aktif" },
];

const STATUS_OPTIONS = [
  { value: "", label: "Semua Status" },
  { value: "new", label: "Baru" },
  { value: "reviewed", label: "Ditinjau" },
  { value: "resolved", label: "Selesai" },
];

const USER_TYPE_OPTIONS = [
  { value: "", label: "Semua User" },
  { value: "registered", label: "User Login" },
  { value: "guest", label: "Guest" },
];

const CONTACT_OPTIONS = [
  { value: "", label: "Semua Kontak" },
  { value: "true", label: "Bersedia" },
  { value: "false", label: "Tidak" },
];

const SURVEY_OPTIONS = [
  { value: "", label: "Semua Jenis" },
  { value: "none", label: "Ulasan Biasa" },
  { value: "any", label: "Drop-off (semua)" },
  { value: "1", label: "Drop-off Step 1" },
  { value: "2", label: "Drop-off Step 2" },
  { value: "3", label: "Drop-off Step 3" },
  { value: "4", label: "Drop-off Step 4" },
];

const STATUS_LABELS = { new: "Baru", reviewed: "Ditinjau", resolved: "Selesai" };
const STATUS_VARIANTS = { new: "info", reviewed: "warning", resolved: "success" };

const TABS = [
  { id: "insight", label: "Insight" },
  { id: "list", label: "Daftar Ulasan" },
];

export default function Reviews() {
  usePageMeta(
    "Ulasan & Feedback",
    "Pantau feedback pengguna, tren kepuasan, dan tindak lanjuti keluhan."
  );
  const toast = useToast();
  const [activeTab, setActiveTab] = useState("insight");

  // ── Table state ──
  const [reviews, setReviews] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [ratingFilter, setRatingFilter] = useState(""); // "" | 1-5
  const [landingFilter, setLandingFilter] = useState(""); // "" | "true" | "false"
  const [statusFilter, setStatusFilter] = useState(""); // "" | new | reviewed | resolved
  const [queueOnly, setQueueOnly] = useState(false); // "Perlu Ditindaklanjuti" quick filter
  const [userTypeFilter, setUserTypeFilter] = useState(""); // "" | registered | guest
  const [contactFilter, setContactFilter] = useState(""); // "" | "true" | "false"
  const [surveyFilter, setSurveyFilter] = useState(""); // "" | none | any | 1-4
  const [currentPage, setCurrentPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalItems, setTotalItems] = useState(0);
  const [avgRating, setAvgRating] = useState(() => readCache(STATS_CACHE_KEY)?.avgRating ?? 0);
  const [totalReviews, setTotalReviews] = useState(() => readCache(STATS_CACHE_KEY)?.totalCount ?? 0);
  const [contactableCount, setContactableCount] = useState(() => readCache(STATS_CACHE_KEY)?.contactableCount ?? 0);
  const [queueCount, setQueueCount] = useState(0);
  // The table only loads once its tab is opened, so the Insight tab's first
  // paint isn't waiting behind an extra request.
  const [listOpened, setListOpened] = useState(false);

  // ── Insight tab state ──
  const [insights, setInsights] = useState(readCachedInsights);
  const [insightsLoading, setInsightsLoading] = useState(() => !readCachedInsights());
  const [insightsError, setInsightsError] = useState("");

  // ── Follow-up modal state ──
  const [noteModal, setNoteModal] = useState({ open: false, review: null, status: "new", note: "", saving: false });

  // Debounce search & reset page
  useEffect(() => {
    const timer = setTimeout(() => {
      setCurrentPage(1);
      setDebouncedSearch(searchQuery);
    }, 400);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  // Reset page when filters change
  useEffect(() => {
    setCurrentPage(1);
  }, [ratingFilter, landingFilter, statusFilter, queueOnly, userTypeFilter, contactFilter, surveyFilter]);

  // userType / contact / survey narrow the queue too, so they apply in both modes
  const fetchReviews = useCallback(async (page, search, rating, landing, status, queue, { userType, contact, survey } = {}) => {
    setLoading(true);
    setError("");
    try {
      const params = new URLSearchParams({ page, limit: 10 });
      if (search) params.set("search", search);
      if (userType) params.set("userType", userType);
      if (contact) params.set("contactPermission", contact);
      if (survey) params.set("survey", survey);
      if (queue) {
        params.set("ratingMax", 3);
        params.set("status", "new");
      } else {
        if (rating !== "") params.set("rating", rating);
        if (landing !== "") params.set("showOnLanding", landing);
        if (status !== "") params.set("status", status);
      }
      const res = await apiFetch(`/api/reviews?${params}`);
      const data = await res.json();
      if (data.success) {
        setReviews(data.data.reviews);
        setCurrentPage(data.data.pagination.currentPage);
        setTotalPages(data.data.pagination.totalPages);
        setTotalItems(data.data.pagination.totalItems);
      } else {
        setError(data.message || "Gagal memuat data review");
      }
    } catch {
      setError("Terjadi kesalahan saat memuat data");
    } finally {
      setLoading(false);
    }
  }, []);

  const fetchStats = useCallback(async () => {
    try {
      const res = await apiFetch("/api/reviews/stats");
      const data = await res.json();
      if (data.success) {
        setAvgRating(data.data.avgRating);
        setTotalReviews(data.data.totalCount);
        setContactableCount(data.data.contactableCount);
        writeCache(STATS_CACHE_KEY, data.data);
      }
    } catch {
      // stats are non-critical
    }
  }, []);

  const fetchQueueCount = useCallback(async () => {
    try {
      const params = new URLSearchParams({
        page: 1, limit: 1, ratingMax: 3, status: "new",
      });
      const res = await apiFetch(`/api/reviews?${params}`);
      const data = await res.json();
      if (data.success) setQueueCount(data.data.pagination.totalItems);
    } catch {
      // non-critical
    }
  }, []);

  const fetchInsights = useCallback(async () => {
    // With a cached copy on screen, refresh quietly instead of blanking it
    if (!readCachedInsights()) setInsightsLoading(true);
    setInsightsError("");
    try {
      const res = await apiFetch("/api/reviews/insights");
      const data = await res.json();
      if (data.success) {
        setInsights(data.data);
        writeCache(INSIGHTS_CACHE_KEY, data.data);
      } else {
        setInsightsError(data.message || "Gagal memuat insight");
      }
    } catch {
      setInsightsError("Terjadi kesalahan saat memuat insight");
    } finally {
      setInsightsLoading(false);
    }
  }, []);

  useEffect(() => {
    if (activeTab === "list") setListOpened(true);
  }, [activeTab]);

  useEffect(() => {
    if (!listOpened) return;
    fetchReviews(currentPage, debouncedSearch, ratingFilter, landingFilter, statusFilter, queueOnly, {
      userType: userTypeFilter,
      contact: contactFilter,
      survey: surveyFilter,
    });
  }, [listOpened, currentPage, debouncedSearch, ratingFilter, landingFilter, statusFilter, queueOnly, userTypeFilter, contactFilter, surveyFilter, fetchReviews]);

  useEffect(() => {
    fetchStats();
    fetchQueueCount();
    fetchInsights();
  }, [fetchStats, fetchQueueCount, fetchInsights]);

  // Toggle landing page — uses toast instead of browser confirm()
  const handleToggleLanding = async (reviewId, currentStatus) => {
    const action = currentStatus ? "dihapus dari" : "ditampilkan di";
    try {
      const res = await apiFetch("/api/reviews", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: reviewId, showOnLanding: !currentStatus }),
      });
      const data = await res.json();
      if (data.success) {
        toast({ message: `Review ${action} landing page`, type: "success" });
        setReviews((prev) =>
          prev.map((r) =>
            r._id === reviewId ? { ...r, showOnLanding: !currentStatus } : r
          )
        );
      } else {
        toast({ message: data.message || "Gagal memperbarui status", type: "error" });
      }
    } catch {
      toast({ message: "Terjadi kesalahan koneksi", type: "error" });
    }
  };

  const openNoteModal = (review) => {
    setNoteModal({ open: true, review, status: review.status || "new", note: review.adminNote || "", saving: false });
  };
  const closeNoteModal = () => setNoteModal((m) => ({ ...m, open: false }));

  const handleSaveFollowUp = async () => {
    if (!noteModal.review) return;
    setNoteModal((m) => ({ ...m, saving: true }));
    try {
      const res = await apiFetch("/api/reviews", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: noteModal.review._id, status: noteModal.status, adminNote: noteModal.note }),
      });
      const data = await res.json();
      if (data.success) {
        toast({ message: "Status tindak lanjut disimpan", type: "success" });
        setReviews((prev) =>
          prev.map((r) =>
            r._id === noteModal.review._id ? { ...r, status: noteModal.status, adminNote: noteModal.note } : r
          )
        );
        fetchQueueCount();
        closeNoteModal();
      } else {
        toast({ message: data.message || "Gagal menyimpan", type: "error" });
        setNoteModal((m) => ({ ...m, saving: false }));
      }
    } catch {
      toast({ message: "Terjadi kesalahan koneksi", type: "error" });
      setNoteModal((m) => ({ ...m, saving: false }));
    }
  };

  const hasActiveFilters =
    ratingFilter !== "" || landingFilter !== "" || statusFilter !== "" ||
    userTypeFilter !== "" || contactFilter !== "" || surveyFilter !== "" || debouncedSearch;
  const clearFilters = () => {
    setRatingFilter("");
    setLandingFilter("");
    setStatusFilter("");
    setUserTypeFilter("");
    setContactFilter("");
    setSurveyFilter("");
    setQueueOnly(false);
    setSearchQuery("");
  };

  // Overall NPS-style satisfaction score across the last 12 weeks of reviews
  const overallSatisfaction = useMemo(() => {
    if (!insights?.trend?.length) return null;
    const totals = insights.trend.reduce(
      (acc, t) => ({
        promoters: acc.promoters + t.promoters,
        detractors: acc.detractors + t.detractors,
        count: acc.count + t.count,
      }),
      { promoters: 0, detractors: 0, count: 0 }
    );
    if (totals.count === 0) return null;
    return Math.round(((totals.promoters - totals.detractors) / totals.count) * 100);
  }, [insights]);

  return (
    <div className="space-y-3">
      {/* Page header */}
      <div>
        <h1 className="text-xl font-bold text-foreground">Ulasan &amp; Feedback</h1>
      </div>

      {/* Tab Navigation */}
      <div className="flex border-b border-border overflow-x-auto" style={{ scrollbarWidth: "none" }}>
        {TABS.map((tab) => (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id)}
            className={`px-4 py-2.5 text-xs sm:text-sm font-semibold border-b-2 whitespace-nowrap transition-all -mb-px ${
              activeTab === tab.id
                ? "border-primary text-primary"
                : "border-transparent text-muted-foreground hover:text-foreground hover:border-border"
            }`}
          >
            {tab.label}
            {tab.id === "list" && queueCount > 0 && (
              <span className="ml-1.5 inline-flex items-center justify-center min-w-[18px] h-[18px] px-1 rounded-full bg-destructive text-white text-[10px] font-bold">
                {queueCount}
              </span>
            )}
          </button>
        ))}
      </div>

      {/* ─────────────────────────────────────────── */}
      {/* TAB: INSIGHT                                */}
      {/* ─────────────────────────────────────────── */}
      {activeTab === "insight" && (
        <div className="space-y-4">
          {insightsError && (
            <p className="text-sm text-destructive">{insightsError}</p>
          )}

          {/* KPI summary */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4">
            <StatCard
              title="Total Review"
              value={totalReviews}
              icon={MessageSquare}
              iconColor="text-primary"
              iconBg="bg-primary/10"
            />
            <StatCard
              title="Rating Rata-rata"
              value={avgRating.toFixed(1)}
              icon={Star}
              iconColor="text-warning"
              iconBg="bg-warning/10"
              tooltip="Rata-rata dari ulasan biasa. Survey drop-off tidak dihitung karena menilai alur yang ditinggal, bukan aplikasinya."
            />
            <StatCard
              title="Bersedia Dihubungi"
              value={contactableCount}
              icon={Phone}
              iconColor="text-success"
              iconBg="bg-success/10"
            />
            <StatCard
              title="Skor Kepuasan (12 Minggu)"
              value={overallSatisfaction === null ? "-" : `${overallSatisfaction > 0 ? "+" : ""}${overallSatisfaction}`}
              icon={TrendingUp}
              iconColor={overallSatisfaction >= 0 ? "text-success" : "text-destructive"}
              iconBg={overallSatisfaction >= 0 ? "bg-success/10" : "bg-destructive/10"}
              tooltip="Persentase promoter (rating 4-5) dikurangi detractor (rating 1-2), dihitung dari ulasan 12 minggu terakhir."
            />
          </div>

          {insightsLoading ? (
            <Card><CardBody className="py-16 text-center text-sm text-muted-foreground">Memuat insight...</CardBody></Card>
          ) : insights && (
            <>
              {/* Trend + NPS split */}
              <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
                <Card>
                  <CardHeader>
                    <SectionTitle>Tren Rating &amp; Volume Review</SectionTitle>
                    <p className="text-xs text-muted-foreground mt-0.5">12 minggu terakhir</p>
                  </CardHeader>
                  <CardBody>
                    <ResponsiveContainer width="100%" height={240}>
                      <ComposedChart data={insights.trend} margin={{ left: 0, right: 8, top: 10, bottom: 4 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
                        <XAxis dataKey="period" tickFormatter={periodLabel} tick={{ fontSize: 10 }} />
                        <YAxis yAxisId="left" tick={{ fontSize: 10 }} allowDecimals={false} width={28} />
                        <YAxis yAxisId="right" orientation="right" domain={[0, 5]} tick={{ fontSize: 10 }} width={28} />
                        <Tooltip
                          content={
                            <ChartTooltip
                              valueFormatter={(v, name) => (name === "Rating Rata-rata" ? `${v} ⭐` : `${v} review`)}
                            />
                          }
                        />
                        <Bar yAxisId="left" dataKey="count" name="Jumlah Review" fill={PRIMARY} radius={[4, 4, 0, 0]} barSize={18} />
                        <Line yAxisId="right" type="monotone" dataKey="avgRating" name="Rating Rata-rata" stroke={WARNING} strokeWidth={2} dot={{ r: 3 }} />
                      </ComposedChart>
                    </ResponsiveContainer>
                  </CardBody>
                </Card>

                <Card>
                  <CardHeader>
                    <SectionTitle>Promoter / Passive / Detractor</SectionTitle>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      Promoter (4-5★) · Passive (3★) · Detractor (1-2★) per minggu
                    </p>
                  </CardHeader>
                  <CardBody>
                    <ResponsiveContainer width="100%" height={240}>
                      <BarChart data={insights.trend} margin={{ left: 0, right: 8, top: 10, bottom: 4 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
                        <XAxis dataKey="period" tickFormatter={periodLabel} tick={{ fontSize: 10 }} />
                        <YAxis tick={{ fontSize: 10 }} allowDecimals={false} width={28} />
                        <Tooltip content={<ChartTooltip valueFormatter={(v) => `${v} review`} />} />
                        <Bar dataKey="detractors" name="Detractor" stackId="nps" fill={DANGER} />
                        <Bar dataKey="passives" name="Passive" stackId="nps" fill={WARNING} />
                        <Bar dataKey="promoters" name="Promoter" stackId="nps" fill={SUCCESS} radius={[4, 4, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </CardBody>
                </Card>
              </div>

              {/* Segmentation */}
              <Card>
                <CardHeader>
                  <SectionTitle>Rating Berdasarkan Segmen Pengguna</SectionTitle>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    Bandingkan kepuasan antar kelompok pengguna untuk cari pola
                  </p>
                </CardHeader>
                <CardBody className="grid grid-cols-1 md:grid-cols-3 gap-6">
                  <div className="space-y-3">
                    <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">Guest vs Terdaftar</p>
                    {insights.segmentation.byUserType.map((s, i) => (
                      <SegmentRatingBar key={s.type} label={s.type} avgRating={s.avgRating} count={s.count} color={i === 0 ? PRIMARY : SUCCESS} />
                    ))}
                  </div>
                  <div className="space-y-3">
                    <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">Berdasarkan Aktivitas Split Bill</p>
                    {insights.segmentation.byUsage.length === 0 ? (
                      <p className="text-xs text-muted-foreground italic">Belum cukup data</p>
                    ) : (
                      insights.segmentation.byUsage.map((s, i) => (
                        <SegmentRatingBar key={s.bucket} label={s.bucket} avgRating={s.avgRating} count={s.count} color={[PRIMARY, SUCCESS, WARNING, "#a78bfa"][i % 4]} />
                      ))
                    )}
                  </div>
                  <div className="space-y-3">
                    <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">Pernah Abandon Draft?</p>
                    {insights.segmentation.byAbandonment.length === 0 ? (
                      <p className="text-xs text-muted-foreground italic">Belum cukup data</p>
                    ) : (
                      insights.segmentation.byAbandonment.map((s, i) => (
                        <SegmentRatingBar key={s.label} label={s.label} avgRating={s.avgRating} count={s.count} color={i === 0 ? DANGER : SUCCESS} />
                      ))
                    )}
                  </div>
                </CardBody>
              </Card>

              {/* Drop-off funnel insight */}
              <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
                <Card>
                  <CardHeader>
                    <SectionTitle>Tren Penyelesaian Split Bill</SectionTitle>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      % draft yang berhasil di-finalize per bulan (6 bulan terakhir)
                    </p>
                  </CardHeader>
                  <CardBody>
                    <ResponsiveContainer width="100%" height={220}>
                      <LineChart data={insights.dropOff.cohort} margin={{ left: 0, right: 8, top: 10, bottom: 4 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
                        <XAxis dataKey="period" tickFormatter={periodLabel} tick={{ fontSize: 10 }} />
                        <YAxis tick={{ fontSize: 10 }} domain={[0, 100]} width={32} tickFormatter={(v) => `${v}%`} />
                        <Tooltip content={<ChartTooltip valueFormatter={(v) => `${v}%`} />} />
                        <Line type="monotone" dataKey="completionRate" name="Tingkat Penyelesaian" stroke={SUCCESS} strokeWidth={2} dot={{ r: 3 }} />
                      </LineChart>
                    </ResponsiveContainer>
                  </CardBody>
                </Card>

                <Card>
                  <CardHeader>
                    <SectionTitle>Drop-off: Guest vs Terdaftar</SectionTitle>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      Siapa yang lebih sering meninggalkan draft split bill
                    </p>
                  </CardHeader>
                  <CardBody className="space-y-4">
                    {insights.dropOff.byUserType.map((d) => {
                      const total = d.STEP_1 + d.STEP_2 + d.STEP_3 + d.FINALIZED;
                      return (
                        <PercentBar
                          key={d.type}
                          label={d.type}
                          value={d.completionRate}
                          sublabel={`${d.FINALIZED.toLocaleString("id-ID")} dari ${total.toLocaleString("id-ID")} selesai`}
                          color={d.type === "Guest" ? WARNING : SUCCESS}
                        />
                      );
                    })}
                  </CardBody>
                </Card>
              </div>

              {/* Alasan drop-off per step (exit-survey) */}
              {insights.dropOff.reasons?.length > 0 && (
                <div>
                  <div className="mb-3">
                    <SectionTitle>Alasan Drop-off per Step</SectionTitle>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      Alasan yang dipilih pengguna saat keluar dari proses split bill — dasar prioritas perbaikan fitur
                    </p>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
                    {insights.dropOff.reasons.map((stepData) => (
                      <Card key={stepData.step}>
                        <CardHeader>
                          <SectionTitle>Step {stepData.step}</SectionTitle>
                          <p className="text-xs text-muted-foreground mt-0.5">{stepData.totalResponses} respon</p>
                        </CardHeader>
                        <CardBody>
                          <ResponsiveContainer width="100%" height={220}>
                            <PieChart>
                              <Pie
                                data={stepData.reasons}
                                cx="50%"
                                cy="50%"
                                innerRadius={40}
                                outerRadius={70}
                                paddingAngle={1}
                                dataKey="count"
                                nameKey="reason"
                              >
                                {stepData.reasons.map((_, i) => (
                                  <Cell key={i} fill={CATEGORY_COLORS[i % CATEGORY_COLORS.length]} />
                                ))}
                              </Pie>
                              <Tooltip content={<ChartTooltip valueFormatter={(v) => `${v} respon`} />} />
                            </PieChart>
                          </ResponsiveContainer>
                          <div className="space-y-1.5 mt-2">
                            {stepData.reasons.map((r, i) => (
                              <div key={r.reason} className="flex items-center justify-between gap-2 text-[11px]">
                                <span className="flex items-center gap-1.5 min-w-0">
                                  <span
                                    className="w-2 h-2 rounded-full shrink-0"
                                    style={{ background: CATEGORY_COLORS[i % CATEGORY_COLORS.length] }}
                                  />
                                  <span className="text-foreground truncate" title={r.reason}>{r.reason}</span>
                                </span>
                                <span className="text-muted-foreground font-semibold shrink-0">
                                  {r.count} ({Math.round((r.count / stepData.totalResponses) * 100)}%)
                                </span>
                              </div>
                            ))}
                          </div>
                        </CardBody>
                      </Card>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* ─────────────────────────────────────────── */}
      {/* TAB: DAFTAR ULASAN                          */}
      {/* ─────────────────────────────────────────── */}
      {activeTab === "list" && (
        <div className="space-y-4">
          {/* Action queue banner */}
          <button
            onClick={() => setQueueOnly((v) => !v)}
            className={`w-full flex items-center gap-3 px-4 py-3 rounded-sm border text-left transition-colors ${
              queueOnly
                ? "border-destructive bg-destructive/10"
                : "border-border bg-destructive/5 hover:bg-destructive/10"
            }`}
          >
            <AlertTriangle className="h-4 w-4 text-destructive shrink-0" />
            <span className="text-sm font-semibold text-foreground">
              Perlu Ditindaklanjuti
            </span>
            <span className="text-xs text-muted-foreground">
              Rating ≤3 bintang · belum ditindak
            </span>
            <Badge variant="danger" className="ml-auto border-transparent bg-destructive text-white">
              {queueCount}
            </Badge>
          </button>

          {/* Table card */}
          <Card className="overflow-hidden">
            <CardHeader className="py-4 flex flex-col gap-3">
              <SearchInput
                value={searchQuery}
                onChange={setSearchQuery}
                placeholder="Cari nama atau isi review..."
                className="max-w-xs w-full"
              />

              <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-x-4 gap-y-3 w-full">
                {/* Rating filter */}
                <div className={`flex items-center gap-2 shrink-0 ${queueOnly ? "opacity-50 pointer-events-none" : ""}`}>
                  <Select
                    leftIcon={<Star className="h-3.5 w-3.5" />}
                    value={ratingFilter}
                    onChange={(e) => setRatingFilter(e.target.value)}
                  >
                    {RATING_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>{opt.label}</option>
                    ))}
                  </Select>
                </div>

                {/* Landing Page filter */}
                <div className={`flex items-center gap-2 shrink-0 ${queueOnly ? "opacity-50 pointer-events-none" : ""}`}>
                  <Select
                    leftIcon={<Globe className="h-3.5 w-3.5" />}
                    value={landingFilter}
                    onChange={(e) => setLandingFilter(e.target.value)}
                  >
                    {LANDING_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>{opt.label}</option>
                    ))}
                  </Select>
                </div>

                {/* Status filter */}
                <div className={`flex items-center gap-2 shrink-0 ${queueOnly ? "opacity-50 pointer-events-none" : ""}`}>
                  <Select
                    leftIcon={<ClipboardList className="h-3.5 w-3.5" />}
                    value={statusFilter}
                    onChange={(e) => setStatusFilter(e.target.value)}
                  >
                    {STATUS_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>{opt.label}</option>
                    ))}
                  </Select>
                </div>

                {/* Reviewer type filter */}
                <div className="flex items-center gap-2 shrink-0">
                  <Select
                    leftIcon={<UserCheck className="h-3.5 w-3.5" />}
                    value={userTypeFilter}
                    onChange={(e) => setUserTypeFilter(e.target.value)}
                  >
                    {USER_TYPE_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>{opt.label}</option>
                    ))}
                  </Select>
                </div>

                {/* Contact permission filter */}
                <div className="flex items-center gap-2 shrink-0">
                  <Select
                    leftIcon={<Phone className="h-3.5 w-3.5" />}
                    value={contactFilter}
                    onChange={(e) => setContactFilter(e.target.value)}
                  >
                    {CONTACT_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>{opt.label}</option>
                    ))}
                  </Select>
                </div>

                {/* Drop-off survey filter */}
                <div className="flex items-center gap-2 shrink-0">
                  <Select
                    leftIcon={<MessageSquare className="h-3.5 w-3.5" />}
                    value={surveyFilter}
                    onChange={(e) => setSurveyFilter(e.target.value)}
                  >
                    {SURVEY_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>{opt.label}</option>
                    ))}
                  </Select>
                </div>

                {/* Reset filter */}
                {(hasActiveFilters || queueOnly) && (
                  <ResetFiltersButton onClick={clearFilters} />
                )}
              </div>
            </CardHeader>

            <Table>
              <Thead>
                <Tr className="hover:bg-transparent">
                  <Th>Nama</Th>
                  <Th className="w-1/3">Review</Th>
                  <Th>Rating</Th>
                  <Th>Tanggal &amp; Waktu</Th>
                  <Th>Kontak</Th>
                  <Th>Status</Th>
                  <Th className="text-center">Landing Page</Th>
                </Tr>
              </Thead>

              {loading ? (
                <TableSkeleton cols={7} rows={8} />
              ) : error ? (
                <Tbody>
                  <Tr className="hover:bg-transparent">
                    <Td colSpan={7} className="text-center py-12 text-destructive">{error}</Td>
                  </Tr>
                </Tbody>
              ) : reviews.length === 0 ? (
                <Tbody>
                  <Tr className="hover:bg-transparent">
                    <Td colSpan={7} className="p-0">
                      <EmptyState
                        icon={MessageSquare}
                        title="Tidak ada review ditemukan"
                        description={hasActiveFilters || queueOnly ? "Coba ubah filter atau kata kunci pencarian." : "Belum ada review masuk."}
                      />
                    </Td>
                  </Tr>
                </Tbody>
              ) : (
                <Tbody>
                  {reviews.map((review) => (
                    <Tr key={review._id}>
                      <Td className="whitespace-nowrap">
                        <ReviewerCell review={review} />
                      </Td>
                      <Td className="text-muted-foreground break-words">{review.review}</Td>
                      <Td>
                        <StarRating rating={review.rating} />
                      </Td>
                      <Td className="text-muted-foreground text-xs whitespace-nowrap">
                        {formatDateTime(review.createdAt)}
                      </Td>
                      <Td>
                        <div className="flex flex-col gap-1">
                          <Badge variant={review.contactPermission ? "success" : "neutral"}>
                            {review.contactPermission ? "Bersedia" : "Tidak"}
                          </Badge>
                          {review.contactPermission && (
                            <div className="text-xs text-muted-foreground space-y-0.5 mt-0.5">
                              {review.email && <div>{review.email}</div>}
                              {review.phone && <div>{review.phone}</div>}
                            </div>
                          )}
                        </div>
                      </Td>
                      <Td>
                        <button
                          onClick={() => openNoteModal(review)}
                          className="flex flex-col items-start gap-1 group"
                          title="Klik untuk ubah status tindak lanjut"
                        >
                          <Badge variant={STATUS_VARIANTS[review.status || "new"]} className="group-hover:opacity-80 gap-1">
                            {STATUS_LABELS[review.status || "new"]}
                            <Pencil className="h-2.5 w-2.5" />
                          </Badge>
                          {review.adminNote && (
                            <span className="text-[10px] text-muted-foreground line-clamp-1 max-w-[140px]">{review.adminNote}</span>
                          )}
                        </button>
                      </Td>
                      <Td className="text-center">
                        <button
                          onClick={() => handleToggleLanding(review._id, review.showOnLanding)}
                          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xs text-xs font-semibold transition-all ${
                            review.showOnLanding
                              ? "bg-primary text-white hover:bg-primary/90"
                              : "bg-muted text-muted-foreground hover:bg-muted/80"
                          }`}
                          title={review.showOnLanding ? "Hapus dari landing page" : "Tampilkan di landing page"}
                        >
                          <Globe className="h-3.5 w-3.5" />
                          {review.showOnLanding ? "Aktif" : "Nonaktif"}
                        </button>
                      </Td>
                    </Tr>
                  ))}
                </Tbody>
              )}
            </Table>

            {!loading && !error && (
              <Pagination
                currentPage={currentPage}
                totalPages={totalPages}
                onPageChange={setCurrentPage}
                totalItems={totalItems}
                itemName="review"
              />
            )}
          </Card>
        </div>
      )}

      {/* Follow-up status modal */}
      <Modal isOpen={noteModal.open} onClose={closeNoteModal} title="Tindak Lanjut Review" size="md">
        <ModalBody className="space-y-4">
          {noteModal.review && (
            <div className="bg-muted/50 rounded-sm p-3 text-sm">
              <div className="flex items-center gap-2 mb-1">
                <span className="font-semibold text-foreground">{noteModal.review.name}</span>
                <StarRating rating={noteModal.review.rating} />
              </div>
              <p className="text-muted-foreground text-xs">{noteModal.review.review}</p>
            </div>
          )}
          <div className="space-y-1">
            <label className="block text-sm font-medium text-foreground">Status</label>
            <Select
              value={noteModal.status}
              onChange={(e) => setNoteModal((m) => ({ ...m, status: e.target.value }))}
              className="w-full"
            >
              {STATUS_OPTIONS.filter((o) => o.value).map((opt) => (
                <option key={opt.value} value={opt.value}>{opt.label}</option>
              ))}
            </Select>
          </div>
          <div className="space-y-1">
            <label className="block text-sm font-medium text-foreground">Catatan Admin (opsional)</label>
            <textarea
              value={noteModal.note}
              onChange={(e) => setNoteModal((m) => ({ ...m, note: e.target.value }))}
              rows={3}
              maxLength={500}
              placeholder="Contoh: sudah dihubungi via WhatsApp, menunggu balasan..."
              className="block w-full py-2 px-3 text-sm rounded-xs border border-border bg-input text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-primary transition-all resize-none"
            />
          </div>
        </ModalBody>
        <ModalFooter>
          <Button variant="ghost" onClick={closeNoteModal} disabled={noteModal.saving}>Batal</Button>
          <Button onClick={handleSaveFollowUp} disabled={noteModal.saving}>
            {noteModal.saving ? "Menyimpan..." : "Simpan"}
          </Button>
        </ModalFooter>
      </Modal>
    </div>
  );
}
