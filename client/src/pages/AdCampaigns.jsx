import { useState, useEffect, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { usePageMeta } from "../lib/usePageMeta";
import {
  Plus,
  Pencil,
  Trash2,
  Megaphone,
  Image as ImageIcon,
  Video,
  ToggleLeft,
  ToggleRight,
  Youtube,
  SearchX,
} from "lucide-react";
import { apiFetch } from "../lib/api";
import { useReorder, compareByOrder } from "../lib/useReorder";
import { SortableTbody, SortableTr, DragHandle } from "../components/SortableRows";
import { formatDateTime } from "../lib/utils";
import {
  Card,
  CardHeader,
  Button,
  Modal,
  ModalFooter,
  EmptyState,
  Badge,
  useToast,
  Table,
  Thead,
  Tbody,
  Tr,
  Th,
  Td,
  TableSkeleton,
  SearchInput,
  Select,
  ResetFiltersButton,
} from "../components/ui";

// ─── helpers ─────────────────────────────────────────────────────────────────

const isYouTube = (url) =>
  Boolean(url) && (url.includes("youtube.com") || url.includes("youtu.be"));

const isTikTok = (url) => Boolean(url) && url.includes("tiktok.com");

/** image | video | youtube | tiktok: what the web actually renders */
function mediaKind(ad) {
  if (isYouTube(ad.mediaUrl)) return "youtube";
  if (isTikTok(ad.mediaUrl)) return "tiktok";
  return ad.mediaType === "image" ? "image" : "video";
}

function getYouTubeThumbnail(url) {
  const match = url.match(
    /(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/embed\/|youtube\.com\/shorts\/)([A-Za-z0-9_-]{11})/
  );
  return match ? `https://img.youtube.com/vi/${match[1]}/hqdefault.jpg` : null;
}

const KIND_META = {
  image: { label: "Image", icon: ImageIcon },
  video: { label: "Video", icon: Video },
  youtube: { label: "YouTube", icon: Youtube },
  tiktok: { label: "TikTok", icon: Video },
};

const STATUS_FILTERS = [
  { id: "all", label: "Semua" },
  { id: "active", label: "Aktif" },
  { id: "inactive", label: "Nonaktif" },
];

const SORTERS = {
  order: compareByOrder,
  updated: (a, b) => new Date(b.updatedAt || 0) - new Date(a.updatedAt || 0),
  created: (a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0),
  name: (a, b) => (a.title || a.id || "").localeCompare(b.title || b.id || "", "id"),
};

function MediaThumb({ ad }) {
  const kind = mediaKind(ad);
  const thumb = kind === "youtube" ? getYouTubeThumbnail(ad.mediaUrl) : null;
  const Fallback = KIND_META[kind].icon;
  return (
    <div className="w-12 h-16 rounded-xs bg-muted overflow-hidden flex items-center justify-center flex-shrink-0 border border-border">
      {thumb || (kind === "image" && ad.mediaUrl) ? (
        <img
          src={thumb || ad.mediaUrl}
          alt=""
          className="w-full h-full object-cover"
          loading="lazy"
          onError={(e) => {
            e.target.style.display = "none";
          }}
        />
      ) : kind === "video" && ad.mediaUrl ? (
        <video
          src={ad.mediaUrl}
          className="w-full h-full object-cover"
          muted
          playsInline
          preload="metadata"
        />
      ) : (
        <Fallback className="h-5 w-5 text-muted-foreground" />
      )}
    </div>
  );
}

export default function AdCampaigns() {
  usePageMeta(
    "Manajemen Ad Campaigns",
    "Atur iklan yang ditampilkan ke pengguna non-VIP."
  );

  const [ads, setAds] = useState([]);
  const [loading, setLoading] = useState(true);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [togglingId, setTogglingId] = useState(null);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("active");
  const [kindFilter, setKindFilter] = useState("");
  const [sponsorFilter, setSponsorFilter] = useState("");
  const [sortBy, setSortBy] = useState("order");
  const navigate = useNavigate();
  const toast = useToast();

  useEffect(() => {
    fetchAds();
  }, []);

  const fetchAds = async () => {
    setLoading(true);
    try {
      const res = await apiFetch("/api/ad-campaigns?admin=true");
      const data = await res.json();
      if (data.success) {
        setAds(data.data || []);
      } else {
        toast({ message: data.error || "Gagal memuat ad campaigns", type: "error" });
      }
    } catch {
      toast({ message: "Terjadi kesalahan saat memuat data", type: "error" });
    } finally {
      setLoading(false);
    }
  };

  const handleToggleActive = async (ad) => {
    setTogglingId(ad._id);
    try {
      const res = await apiFetch(`/api/ad-campaigns/${ad._id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isActive: !ad.isActive }),
      });
      const data = await res.json();
      if (data.success) {
        setAds((prev) =>
          prev.map((a) => (a._id === ad._id ? data.data : a))
        );
        toast({
          message: `Ad "${ad.title || ad.id}" ${!ad.isActive ? "diaktifkan" : "dinonaktifkan"}`,
          type: "success",
        });
      } else {
        toast({ message: data.error || "Gagal mengubah status", type: "error" });
      }
    } catch {
      toast({ message: "Terjadi kesalahan", type: "error" });
    } finally {
      setTogglingId(null);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const res = await apiFetch(`/api/ad-campaigns/${deleteTarget._id}`, {
        method: "DELETE",
      });
      const data = await res.json();
      if (data.success) {
        setAds((prev) => prev.filter((a) => a._id !== deleteTarget._id));
        toast({ message: "Ad campaign berhasil dihapus", type: "success" });
      } else {
        toast({ message: data.error || "Gagal menghapus ad", type: "error" });
      }
    } catch {
      toast({ message: "Terjadi kesalahan", type: "error" });
    } finally {
      setDeleting(false);
      setDeleteTarget(null);
    }
  };

  const sponsors = useMemo(
    () => [...new Set(ads.map((a) => a.sponsorName).filter(Boolean))].sort((a, b) => a.localeCompare(b, "id")),
    [ads]
  );

  const filteredAds = useMemo(() => {
    const q = search.trim().toLowerCase();
    return ads
      .filter((ad) => {
        if (statusFilter === "active" && !ad.isActive) return false;
        if (statusFilter === "inactive" && ad.isActive) return false;
        if (kindFilter && mediaKind(ad) !== kindFilter) return false;
        if (sponsorFilter && ad.sponsorName !== sponsorFilter) return false;
        if (!q) return true;
        return [ad.title, ad.id, ad.sponsorName, ad.description, ad.ctaText]
          .some((v) => v && v.toLowerCase().includes(q));
      })
      .sort(SORTERS[sortBy]);
  }, [ads, search, statusFilter, kindFilter, sponsorFilter, sortBy]);

  const { reorder, saving: savingOrder } = useReorder({
    items: ads,
    setItems: setAds,
    visibleItems: filteredAds,
    endpoint: "/api/ad-campaigns/reorder",
    toast,
  });
  const canDrag = sortBy === "order";

  const activeFilterCount =
    (search.trim() ? 1 : 0) +
    (statusFilter !== "active" ? 1 : 0) +
    (kindFilter ? 1 : 0) +
    (sponsorFilter ? 1 : 0);

  const resetFilters = () => {
    setSearch("");
    setStatusFilter("active");
    setKindFilter("");
    setSponsorFilter("");
  };

  const activeCount = ads.filter((a) => a.isActive).length;
  const statusCount = { all: ads.length, active: activeCount, inactive: ads.length - activeCount };

  return (
    <div className="space-y-3">
      {/* Page header */}
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-foreground">Ad Campaigns</h1>
          <p className="text-sm text-muted-foreground mt-0.5">
            Kelola iklan yang ditampilkan kepada pengguna non-VIP.
          </p>
        </div>
        <Button
          icon={<Plus className="h-4 w-4" />}
          onClick={() => navigate("/ad-campaigns/new")}
          className="flex-shrink-0"
        >
          Tambah Ad
        </Button>
      </div>

      <Card className="overflow-hidden">
        {/* ── Toolbar ── */}
        <CardHeader className="py-4 flex flex-col xl:flex-row gap-3 items-stretch xl:items-center justify-between">
          <SearchInput
            value={search}
            onChange={setSearch}
            placeholder="Cari judul, ID, sponsor, CTA..."
            className="xl:max-w-xs w-full"
          />

          <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-2">
            <div className="flex rounded-xs border border-border overflow-hidden">
              {STATUS_FILTERS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setStatusFilter(opt.id)}
                  className={`flex-1 sm:flex-none px-3 py-1.5 text-xs font-semibold transition-colors ${
                    statusFilter === opt.id
                      ? "bg-primary text-white"
                      : "text-muted-foreground hover:bg-muted"
                  }`}
                >
                  {opt.label} ({statusCount[opt.id]})
                </button>
              ))}
            </div>

            <Select value={kindFilter} onChange={(e) => setKindFilter(e.target.value)} className="sm:w-36">
              <option value="">Semua Tipe</option>
              <option value="image">Image</option>
              <option value="video">Video</option>
              <option value="youtube">YouTube</option>
              <option value="tiktok">TikTok</option>
            </Select>

            <Select value={sponsorFilter} onChange={(e) => setSponsorFilter(e.target.value)} className="sm:w-44">
              <option value="">Semua Sponsor</option>
              {sponsors.map((sp) => (
                <option key={sp} value={sp}>
                  {sp}
                </option>
              ))}
            </Select>

            <Select value={sortBy} onChange={(e) => setSortBy(e.target.value)} className="sm:w-44">
              <option value="order">Urutan tampil</option>
              <option value="updated">Terakhir diubah</option>
              <option value="created">Terbaru dibuat</option>
              <option value="name">Nama A–Z</option>
            </Select>

            {activeFilterCount > 0 && (
              <ResetFiltersButton onClick={resetFilters} count={activeFilterCount} className="px-1" />
            )}
          </div>
        </CardHeader>

        <Table>
          <Thead>
            <Tr className="hover:bg-transparent">
              <Th className="w-10 pl-3 pr-0"></Th>
              <Th>Iklan</Th>
              <Th>Sponsor</Th>
              <Th>Tipe</Th>
              <Th className="text-center">Durasi</Th>
              <Th>CTA</Th>
              <Th className="text-center">Urutan</Th>
              <Th>Status</Th>
              <Th>Diubah</Th>
              <Th className="text-right"></Th>
            </Tr>
          </Thead>
          {loading ? (
            <TableSkeleton cols={10} rows={5} />
          ) : (
            <SortableTbody
              ids={filteredAds.map((it) => it._id)}
              onReorder={reorder}
              disabled={!canDrag || savingOrder}
            >
              {filteredAds.length === 0 ? (
                <Tr className="hover:bg-transparent">
                  <Td colSpan={10} className="p-0">
                    {ads.length === 0 ? (
                      <EmptyState
                        icon={Megaphone}
                        title="Belum ada ad campaign"
                        description="Buat ad campaign pertama untuk ditampilkan ke pengguna non-VIP."
                        action={
                          <Button
                            icon={<Plus className="h-4 w-4" />}
                            size="sm"
                            onClick={() => navigate("/ad-campaigns/new")}
                          >
                            Tambah Ad
                          </Button>
                        }
                      />
                    ) : (
                      <EmptyState
                        icon={SearchX}
                        title="Tidak ada yang cocok"
                        description="Coba ubah kata kunci atau reset filter."
                        action={
                          <Button size="sm" variant="ghost" onClick={resetFilters}>
                            Reset filter
                          </Button>
                        }
                      />
                    )}
                  </Td>
                </Tr>
              ) : (
                filteredAds.map((ad) => {
                  const kind = KIND_META[mediaKind(ad)];
                  const KindIcon = kind.icon;
                  return (
                    <SortableTr
                      key={ad._id}
                      id={ad._id}
                      className={`cursor-pointer ${ad.isActive ? "" : "opacity-60"}`}
                      onClick={() => navigate(`/ad-campaigns/${ad._id}`)}
                    >
                      <Td className="w-10 pl-3 pr-0">
                        <DragHandle />
                      </Td>
                      <Td>
                        <div className="flex items-center gap-3 min-w-[240px]">
                          <MediaThumb ad={ad} />
                          <div className="min-w-0">
                            <p className="font-semibold text-sm text-foreground line-clamp-1 max-w-[280px]">
                              {ad.title || ad.id}
                            </p>
                            <p className="text-[11px] text-muted-foreground font-mono mt-0.5 truncate max-w-[280px]">
                              #{ad.id}
                            </p>
                            {ad.description && (
                              <p className="text-[11px] text-muted-foreground line-clamp-1 max-w-[280px] mt-0.5">
                                {ad.description}
                              </p>
                            )}
                          </div>
                        </div>
                      </Td>
                      <Td className="text-xs font-medium whitespace-nowrap">{ad.sponsorName || "-"}</Td>
                      <Td>
                        <Badge variant="neutral" className="text-[10px] gap-1">
                          <KindIcon className="h-3 w-3" />
                          {kind.label}
                        </Badge>
                      </Td>
                      <Td className="text-center text-xs text-muted-foreground">{ad.durationSeconds}s</Td>
                      <Td>
                        {ad.ctaText ? (
                          <div className="max-w-[180px]">
                            <p className="text-xs font-medium truncate">{ad.ctaText}</p>
                            <p className="text-[11px] text-muted-foreground font-mono truncate">{ad.ctaUrl || "-"}</p>
                          </div>
                        ) : (
                          <span className="text-xs text-muted-foreground">-</span>
                        )}
                      </Td>
                      <Td className="text-center text-xs text-muted-foreground">{ad.order ?? 0}</Td>
                      <Td>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleToggleActive(ad);
                          }}
                          disabled={togglingId === ad._id}
                          className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-foreground transition-colors disabled:opacity-50 whitespace-nowrap"
                          title={ad.isActive ? "Nonaktifkan" : "Aktifkan"}
                        >
                          {ad.isActive ? (
                            <ToggleRight className="h-5 w-5 text-green-500" />
                          ) : (
                            <ToggleLeft className="h-5 w-5" />
                          )}
                          {togglingId === ad._id ? "..." : ad.isActive ? "Aktif" : "Nonaktif"}
                        </button>
                      </Td>
                      <Td className="text-xs text-muted-foreground whitespace-nowrap">
                        {ad.updatedAt ? formatDateTime(ad.updatedAt) : "-"}
                      </Td>
                      <Td className="text-right">
                        <div className="flex items-center justify-end gap-1" onClick={(e) => e.stopPropagation()}>
                          <Button
                            variant="ghost"
                            size="sm"
                            icon={<Pencil className="h-3.5 w-3.5" />}
                            onClick={() => navigate(`/ad-campaigns/${ad._id}`)}
                            title="Edit"
                          />
                          <Button
                            variant="ghost"
                            size="sm"
                            icon={<Trash2 className="h-3.5 w-3.5 text-destructive" />}
                            onClick={() => setDeleteTarget(ad)}
                            title="Hapus"
                          />
                        </div>
                      </Td>
                    </SortableTr>
                  );
                })
              )}
            </SortableTbody>
          )}
        </Table>

        {!loading && ads.length > 0 && (
          <div className="px-5 py-3 border-t border-border text-xs text-muted-foreground">
            Menampilkan {filteredAds.length} dari {ads.length} ad campaign
            {canDrag
              ? " · Geser ⋮⋮ untuk ubah urutan tampil"
              : " · Pilih urutan \"Urutan tampil\" untuk ubah urutan dengan drag"}
          </div>
        )}
      </Card>

      {/* Delete confirm modal */}
      <Modal
        isOpen={!!deleteTarget}
        onClose={() => setDeleteTarget(null)}
        title="Hapus Ad Campaign"
        size="sm"
      >
        <div className="px-6 py-5">
          <p className="text-sm text-muted-foreground">
            Yakin ingin menghapus ad{" "}
            <strong className="text-foreground">
              &quot;{deleteTarget?.title || deleteTarget?.id}&quot;
            </strong>
            ? Tindakan ini tidak dapat dibatalkan.
          </p>
        </div>
        <ModalFooter>
          <Button
            variant="ghost"
            size="md"
            onClick={() => setDeleteTarget(null)}
            disabled={deleting}
          >
            Batal
          </Button>
          <Button
            variant="danger"
            size="md"
            loading={deleting}
            onClick={handleDelete}
          >
            {deleting ? "Menghapus..." : "Hapus"}
          </Button>
        </ModalFooter>
      </Modal>
    </div>
  );
}
