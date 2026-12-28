import { useState, useEffect, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { usePageMeta } from "../lib/usePageMeta";
import {
  Plus,
  Pencil,
  Trash2,
  LayoutGrid,
  ToggleLeft,
  ToggleRight,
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

const STATUS_FILTERS = [
  { id: "all", label: "Semua" },
  { id: "active", label: "Aktif" },
  { id: "inactive", label: "Nonaktif" },
];

const SORTERS = {
  order: compareByOrder,
  updated: (a, b) => new Date(b.updatedAt || 0) - new Date(a.updatedAt || 0),
  created: (a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0),
  name: (a, b) => (a.title || "").localeCompare(b.title || "", "id"),
};

const COLS = 10;

export default function EntryPoints() {
  usePageMeta(
    "Manajemen Entry Point Cards",
    "Atur kartu entry point multipurpose yang tampil di homepage member."
  );

  const [cards, setCards] = useState([]);
  const [loading, setLoading] = useState(true);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [togglingId, setTogglingId] = useState(null);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("active");
  const [placementFilter, setPlacementFilter] = useState("");
  const [sortBy, setSortBy] = useState("order");
  const navigate = useNavigate();
  const toast = useToast();

  useEffect(() => {
    fetchCards();
  }, []);

  const fetchCards = async () => {
    setLoading(true);
    try {
      const res = await apiFetch("/api/entry-points?admin=true");
      const data = await res.json();
      if (data.success) {
        setCards(data.data || []);
      } else {
        toast({ message: data.error || "Gagal memuat entry point cards", type: "error" });
      }
    } catch {
      toast({ message: "Terjadi kesalahan saat memuat data", type: "error" });
    } finally {
      setLoading(false);
    }
  };

  const handleToggleActive = async (card) => {
    setTogglingId(card._id);
    try {
      const res = await apiFetch(`/api/entry-points/${card._id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isActive: !card.isActive }),
      });
      const data = await res.json();
      if (data.success) {
        setCards((prev) =>
          prev.map((c) => (c._id === card._id ? data.data : c))
        );
        toast({
          message: `Card "${card.title}" ${!card.isActive ? "diaktifkan" : "dinonaktifkan"}`,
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
      const res = await apiFetch(`/api/entry-points/${deleteTarget._id}`, {
        method: "DELETE",
      });
      const data = await res.json();
      if (data.success) {
        setCards((prev) => prev.filter((c) => c._id !== deleteTarget._id));
        toast({ message: "Entry point card berhasil dihapus", type: "success" });
      } else {
        toast({ message: data.error || "Gagal menghapus card", type: "error" });
      }
    } catch {
      toast({ message: "Terjadi kesalahan", type: "error" });
    } finally {
      setDeleting(false);
      setDeleteTarget(null);
    }
  };

  const placements = useMemo(
    () => [...new Set(cards.map((c) => c.placement).filter(Boolean))].sort(),
    [cards]
  );

  const filteredCards = useMemo(() => {
    const q = search.trim().toLowerCase();
    return cards
      .filter((card) => {
        if (statusFilter === "active" && !card.isActive) return false;
        if (statusFilter === "inactive" && card.isActive) return false;
        if (placementFilter && card.placement !== placementFilter) return false;
        if (!q) return true;
        return [card.title, card.subtitle, card.slug, card.ctaText, card.url, card.footerText, card.ribbonText]
          .some((v) => v && v.toLowerCase().includes(q));
      })
      .sort(SORTERS[sortBy]);
  }, [cards, search, statusFilter, placementFilter, sortBy]);

  const { reorder, saving: savingOrder } = useReorder({
    items: cards,
    setItems: setCards,
    visibleItems: filteredCards,
    endpoint: "/api/entry-points/reorder",
    toast,
  });
  const canDrag = sortBy === "order";

  // "Aktif" is the default tab, so it doesn't count as a filter.
  const activeFilterCount =
    (search.trim() ? 1 : 0) + (statusFilter !== "active" ? 1 : 0) + (placementFilter ? 1 : 0);

  const resetFilters = () => {
    setSearch("");
    setStatusFilter("active");
    setPlacementFilter("");
  };

  const activeCount = cards.filter((c) => c.isActive).length;
  const statusCount = { all: cards.length, active: activeCount, inactive: cards.length - activeCount };

  return (
    <div className="space-y-3">
      {/* Page header */}
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-foreground">Entry Point Cards</h1>
          <p className="text-sm text-muted-foreground mt-0.5">
            Kelola kartu entry point multipurpose di homepage member (review, save friend, promo, dll).
          </p>
        </div>
        <Button
          icon={<Plus className="h-4 w-4" />}
          onClick={() => navigate("/entry-points/new")}
          className="flex-shrink-0"
        >
          Tambah Card
        </Button>
      </div>

      <Card className="overflow-hidden">
        {/* ── Toolbar ── */}
        <CardHeader className="py-4 flex flex-col xl:flex-row gap-3 items-stretch xl:items-center justify-between">
          <SearchInput
            value={search}
            onChange={setSearch}
            placeholder="Cari judul, slug, CTA, ribbon..."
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

            <Select value={placementFilter} onChange={(e) => setPlacementFilter(e.target.value)} className="sm:w-48">
              <option value="">Semua Placement</option>
              {placements.map((pl) => (
                <option key={pl} value={pl}>
                  {pl}
                </option>
              ))}
            </Select>

            <Select value={sortBy} onChange={(e) => setSortBy(e.target.value)} className="sm:w-44">
              <option value="order">Urutan tampil</option>
              <option value="updated">Terakhir diubah</option>
              <option value="created">Terbaru dibuat</option>
              <option value="name">Judul A–Z</option>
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
              <Th>Card</Th>
              <Th>Placement</Th>
              <Th>CTA</Th>
              <Th>Footer</Th>
              <Th>Ribbon</Th>
              <Th className="text-center">Urutan</Th>
              <Th>Status</Th>
              <Th>Diubah</Th>
              <Th className="text-right"></Th>
            </Tr>
          </Thead>
          {loading ? (
            <TableSkeleton cols={COLS} rows={5} squareCols={[1]} />
          ) : (
            <SortableTbody
              ids={filteredCards.map((it) => it._id)}
              onReorder={reorder}
              disabled={!canDrag || savingOrder}
            >
              {filteredCards.length === 0 ? (
                <Tr className="hover:bg-transparent">
                  <Td colSpan={COLS} className="p-0">
                    {cards.length === 0 ? (
                      <EmptyState
                        icon={LayoutGrid}
                        title="Belum ada entry point card"
                        description="Buat entry point card pertama untuk ditampilkan di homepage member."
                        action={
                          <Button
                            icon={<Plus className="h-4 w-4" />}
                            size="sm"
                            onClick={() => navigate("/entry-points/new")}
                          >
                            Tambah Card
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
                filteredCards.map((card) => (
                  <SortableTr
                    key={card._id}
                    id={card._id}
                    className={`cursor-pointer ${card.isActive ? "" : "opacity-60"}`}
                    onClick={() => navigate(`/entry-points/${card._id}`)}
                  >
                    <Td className="w-10 pl-3 pr-0">
                      <DragHandle />
                    </Td>
                    <Td>
                      <div className="flex items-center gap-3 min-w-[240px]">
                        <div className="w-14 h-14 rounded-xs bg-muted overflow-hidden flex items-center justify-center flex-shrink-0 border border-border">
                          {card.imageUrl ? (
                            <img
                              src={card.imageUrl}
                              alt={card.imageAlt || ""}
                              className="w-full h-full object-cover"
                              loading="lazy"
                              onError={(e) => {
                                e.target.style.display = "none";
                              }}
                            />
                          ) : (
                            <LayoutGrid className="h-5 w-5 text-muted-foreground" />
                          )}
                        </div>
                        <div className="min-w-0">
                          <p className="font-semibold text-sm text-foreground line-clamp-1 max-w-[280px]">
                            {card.title}
                          </p>
                          <p className="text-[11px] text-muted-foreground font-mono mt-0.5 truncate max-w-[280px]">
                            #{card.slug}
                          </p>
                          {card.subtitle && (
                            <p className="text-[11px] text-muted-foreground line-clamp-1 max-w-[280px] mt-0.5">
                              {card.subtitle}
                            </p>
                          )}
                        </div>
                      </div>
                    </Td>
                    <Td>
                      <Badge variant="info" className="text-[10px] font-medium">
                        {card.placement || "-"}
                      </Badge>
                    </Td>
                    <Td>
                      {card.ctaText || card.url ? (
                        <div className="max-w-[180px]">
                          <p className="text-xs font-medium truncate">{card.ctaText || "-"}</p>
                          <p className="text-[11px] text-muted-foreground font-mono truncate">{card.url || "-"}</p>
                        </div>
                      ) : (
                        <span className="text-xs text-muted-foreground">-</span>
                      )}
                    </Td>
                    <Td>
                      {card.footerText ? (
                        <div className="flex items-center gap-1.5 max-w-[160px]">
                          {card.footerIconUrl && (
                            <img src={card.footerIconUrl} alt="" className="h-4 w-4 object-contain flex-shrink-0" />
                          )}
                          <span className="text-xs text-muted-foreground truncate">{card.footerText}</span>
                        </div>
                      ) : (
                        <span className="text-xs text-muted-foreground">-</span>
                      )}
                    </Td>
                    <Td>
                      {card.ribbonText ? (
                        <span className="inline-block rounded-xs bg-gradient-to-r from-violet-400 via-pink-400 to-primary/70 px-2 py-1 text-[10px] font-black uppercase leading-none tracking-wide text-white whitespace-nowrap">
                          {card.ribbonText}
                        </span>
                      ) : (
                        <span className="text-xs text-muted-foreground">-</span>
                      )}
                    </Td>
                    <Td className="text-center text-xs text-muted-foreground">{card.order ?? 0}</Td>
                    <Td>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleToggleActive(card);
                        }}
                        disabled={togglingId === card._id}
                        className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-foreground transition-colors disabled:opacity-50 whitespace-nowrap"
                        title={card.isActive ? "Nonaktifkan" : "Aktifkan"}
                      >
                        {card.isActive ? (
                          <ToggleRight className="h-5 w-5 text-green-500" />
                        ) : (
                          <ToggleLeft className="h-5 w-5" />
                        )}
                        {togglingId === card._id ? "..." : card.isActive ? "Aktif" : "Nonaktif"}
                      </button>
                    </Td>
                    <Td className="text-xs text-muted-foreground whitespace-nowrap">
                      {card.updatedAt ? formatDateTime(card.updatedAt) : "-"}
                    </Td>
                    <Td className="text-right">
                      <div className="flex items-center justify-end gap-1" onClick={(e) => e.stopPropagation()}>
                        <Button
                          variant="ghost"
                          size="sm"
                          icon={<Pencil className="h-3.5 w-3.5" />}
                          onClick={() => navigate(`/entry-points/${card._id}`)}
                          title="Edit"
                        />
                        <Button
                          variant="ghost"
                          size="sm"
                          icon={<Trash2 className="h-3.5 w-3.5 text-destructive" />}
                          onClick={() => setDeleteTarget(card)}
                          title="Hapus"
                        />
                      </div>
                    </Td>
                  </SortableTr>
                ))
              )}
            </SortableTbody>
          )}
        </Table>

        {!loading && cards.length > 0 && (
          <div className="px-5 py-3 border-t border-border text-xs text-muted-foreground">
            Menampilkan {filteredCards.length} dari {cards.length} entry point card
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
        title="Hapus Entry Point Card"
        size="sm"
      >
        <div className="px-6 py-5">
          <p className="text-sm text-muted-foreground">
            Yakin ingin menghapus card{" "}
            <strong className="text-foreground">&quot;{deleteTarget?.title}&quot;</strong>?
            Tindakan ini tidak dapat dibatalkan.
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
