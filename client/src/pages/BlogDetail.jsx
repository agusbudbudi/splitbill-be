import { useState, useEffect, useCallback, useRef } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { useEditor, EditorContent } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import Link from "@tiptap/extension-link";
import Image from "@tiptap/extension-image";
import Placeholder from "@tiptap/extension-placeholder";
import { TableKit } from "@tiptap/extension-table";
import {
  Save,
  Globe,
  FileText,
  Tag,
  User,
  Image as ImageIcon,
  Link2,
  Search,
  Eye,
  Loader2,
  Bold,
  Italic,
  Heading2,
  Heading3,
  List,
  ListOrdered,
  Quote,
  Minus,
  Unlink,
  ExternalLink,
  Upload,
  Sparkles,
  AlertTriangle,
  Table2,
  Rows3,
  Columns3,
  Trash2,
} from "lucide-react";
import { Button, BackButton, Spinner, useToast, Badge } from "../components/ui";
import { apiFetch } from "../lib/api";
import { compressImage, readAsDataUrl } from "../lib/imageUtils";

// ─── Slug Generator ───────────────────────────────────────────────────────────
function toSlug(str) {
  return str
    .toLowerCase()
    .trim()
    .replace(/[^\w\s-]/g, "")
    .replace(/[\s_-]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

// ─── Character Counter ────────────────────────────────────────────────────────
function CharCounter({ value = "", max, label }) {
  const len = value.length;
  const pct = len / max;
  const color =
    pct >= 1 ? "text-red-500" : pct >= 0.85 ? "text-amber-500" : "text-muted-foreground";
  return (
    <span className={`text-[10px] font-mono ${color}`}>
      {len}/{max}
    </span>
  );
}

// ─── Google SERP Preview ──────────────────────────────────────────────────────
function SerpPreview({ title, slug, description }) {
  const displayTitle = title || "Judul Artikel";
  const displayUrl = `splitbill.my.id › blog › ${slug || "url-artikel"}`;
  const displayDesc = description || "Deskripsi artikel akan muncul di sini untuk preview Google...";

  return (
    <div className="rounded-sm border border-border bg-white p-4 space-y-1 font-sans">
      <p className="text-[11px] text-muted-foreground mb-2 font-semibold uppercase tracking-wider flex items-center gap-1">
        <Search size={10} /> Google SERP Preview
      </p>
      <p className="text-[13px] text-[#1a0dab] font-medium leading-snug line-clamp-1">
        {displayTitle}
      </p>
      <p className="text-[11px] text-[#006621]">{displayUrl}</p>
      <p className="text-[12px] text-[#545454] leading-relaxed line-clamp-2">
        {displayDesc}
      </p>
    </div>
  );
}

// ─── TipTap Toolbar ───────────────────────────────────────────────────────────
function EditorToolbar({ editor }) {
  if (!editor) return null;

  const addLink = () => {
    const url = prompt("Masukkan URL:");
    if (!url) return;
    editor.chain().focus().setLink({ href: url, target: "_blank" }).run();
  };

  const addImage = () => {
    const url = prompt("Masukkan URL gambar:");
    if (!url) return;
    editor.chain().focus().setImage({ src: url }).run();
  };

  const tools = [
    {
      icon: Bold,
      title: "Bold",
      action: () => editor.chain().focus().toggleBold().run(),
      active: editor.isActive("bold"),
    },
    {
      icon: Italic,
      title: "Italic",
      action: () => editor.chain().focus().toggleItalic().run(),
      active: editor.isActive("italic"),
    },
    { separator: true },
    {
      icon: Heading2,
      title: "Heading 2",
      action: () => editor.chain().focus().toggleHeading({ level: 2 }).run(),
      active: editor.isActive("heading", { level: 2 }),
    },
    {
      icon: Heading3,
      title: "Heading 3",
      action: () => editor.chain().focus().toggleHeading({ level: 3 }).run(),
      active: editor.isActive("heading", { level: 3 }),
    },
    { separator: true },
    {
      icon: List,
      title: "Bullet List",
      action: () => editor.chain().focus().toggleBulletList().run(),
      active: editor.isActive("bulletList"),
    },
    {
      icon: ListOrdered,
      title: "Numbered List",
      action: () => editor.chain().focus().toggleOrderedList().run(),
      active: editor.isActive("orderedList"),
    },
    {
      icon: Quote,
      title: "Blockquote",
      action: () => editor.chain().focus().toggleBlockquote().run(),
      active: editor.isActive("blockquote"),
    },
    {
      icon: Minus,
      title: "Horizontal Rule",
      action: () => editor.chain().focus().setHorizontalRule().run(),
      active: false,
    },
    { separator: true },
    { icon: Link2, title: "Tambah Link", action: addLink, active: editor.isActive("link") },
    {
      icon: Unlink,
      title: "Hapus Link",
      action: () => editor.chain().focus().unsetLink().run(),
      active: false,
      disabled: !editor.isActive("link"),
    },
    { icon: ImageIcon, title: "Tambah Gambar", action: addImage, active: false },
    { separator: true },
    {
      icon: Table2,
      title: "Sisip Tabel",
      action: () => editor.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run(),
      active: editor.isActive("table"),
    },
    // Row/column/delete tools only make sense with the cursor in a table
    ...(editor.isActive("table")
      ? [
          { icon: Rows3, title: "Tambah Baris", action: () => editor.chain().focus().addRowAfter().run(), active: false },
          { icon: Columns3, title: "Tambah Kolom", action: () => editor.chain().focus().addColumnAfter().run(), active: false },
          { icon: Trash2, title: "Hapus Baris", action: () => editor.chain().focus().deleteRow().run(), active: false },
          { icon: Trash2, title: "Hapus Tabel", action: () => editor.chain().focus().deleteTable().run(), active: false },
        ]
      : []),
  ];

  return (
    <div className="flex flex-wrap items-center gap-0.5 p-2 border-b border-border bg-muted/40">
      {tools.map((tool, i) => {
        if (tool.separator) {
          return <div key={`sep-${i}`} className="w-px h-5 bg-border mx-1" />;
        }
        const Icon = tool.icon;
        return (
          <button
            key={tool.title}
            type="button"
            title={tool.title}
            disabled={tool.disabled}
            onClick={tool.action}
            className={`p-1.5 rounded-xs text-sm transition-colors ${
              tool.active
                ? "bg-primary text-white"
                : "text-muted-foreground hover:bg-muted hover:text-foreground"
            } disabled:opacity-30 disabled:cursor-not-allowed`}
          >
            <Icon size={14} />
          </button>
        );
      })}
    </div>
  );
}

// ─── Section Header ───────────────────────────────────────────────────────────
function SectionLabel({ icon: Icon, label }) {
  return (
    <div className="flex items-center gap-2 mb-3">
      <div className="w-6 h-6 rounded-xs bg-primary/10 flex items-center justify-center">
        <Icon size={12} className="text-primary" />
      </div>
      <span className="text-xs font-bold text-foreground uppercase tracking-wider">{label}</span>
    </div>
  );
}

// ─── Form Field Wrapper ───────────────────────────────────────────────────────
function Field({ label, hint, children, counter }) {
  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between">
        <label className="text-xs font-semibold text-foreground">{label}</label>
        {counter}
      </div>
      {children}
      {hint && <p className="text-[10px] text-muted-foreground">{hint}</p>}
    </div>
  );
}

// ─── Thumbnail Upload ─────────────────────────────────────────────────────────
const THUMB_TYPES = ["image/jpeg", "image/png", "image/webp"];
// The API takes base64 JSON up to ~4MB; bigger files are shrunk in the browser
// first (the server re-encodes anyway, so this only has to get under the cap)
const THUMB_COMPRESS_ABOVE = 2.5 * 1024 * 1024;
const THUMB_MAX_UPLOAD = 4 * 1024 * 1024;
const LANDING_ASSET_PATH = "/api/landing-assets/";
// Host the stored thumbnail URL points at. Same origin in production (the
// admin is served by the API); override when running the admin against a
// remote API through the dev proxy, so saved URLs never point at localhost.
const ASSET_ORIGIN = import.meta.env.VITE_PUBLIC_API_ORIGIN || window.location.origin;
// Uploads from a local admin land in the local Blobs sandbox: they preview
// fine but exist only on that machine (the API refuses to save them)
const IS_LOCAL_UPLOAD = ["localhost", "127.0.0.1"].includes(new URL(ASSET_ORIGIN).hostname);
// The web's blog cards crop thumbnails to 16:9; allow a little slack
const CARD_RATIO = 16 / 9;

const formatKb = (bytes) => `${Math.round(bytes / 1024)} KB`;
const isUploadedAsset = (url) => {
  try {
    return new URL(url, window.location.origin).pathname.startsWith(LANDING_ASSET_PATH);
  } catch {
    return false;
  }
};

/**
 * Thumbnail picker: upload a file (button or drag and drop) or paste a URL.
 * Uploads go through /api/landing-assets with variant "blog": resized to at
 * most 1600px wide and re-encoded as JPEG, aspect kept. "Optimalkan" does the
 * same for a thumbnail that's still a big file on another host.
 */
function ThumbnailField({ value, onChange }) {
  const { toast } = useToast();
  const fileRef = useRef(null);
  const [busy, setBusy] = useState(null); // "upload" | "optimize" | null
  const [dragOver, setDragOver] = useState(false);
  const [result, setResult] = useState(null); // { width, height, size, before }
  const [natural, setNatural] = useState(null); // preview's pixel size

  const upload = async (file, mode) => {
    if (!file) return;
    if (!THUMB_TYPES.includes(file.type)) {
      toast({ message: "Format harus JPG, PNG, atau WebP", type: "warning" });
      return;
    }
    setBusy(mode);
    try {
      const dataUrl =
        file.size > THUMB_COMPRESS_ABOVE
          ? await compressImage(file, 2400, 0.9, "image/webp")
          : await readAsDataUrl(file);
      const [, mimeType, base64Image] = dataUrl.match(/^data:([^;]+);base64,(.*)$/) || [];
      if (((base64Image || "").length * 3) / 4 > THUMB_MAX_UPLOAD) {
        toast({ message: "Gambar terlalu besar (maks 4MB). Perkecil resolusinya dulu.", type: "warning" });
        return;
      }
      const res = await apiFetch("/api/landing-assets", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mime_type: mimeType, base64Image, variant: "blog" }),
      });
      const json = await res.json();
      if (!json.success) {
        toast({ message: json.error || "Upload gagal", type: "error" });
        return;
      }
      // Absolute: the web renders blog thumbnails as-is and uses them for og:image
      onChange(`${ASSET_ORIGIN}${json.data.url}`);
      setResult({ width: json.data.width, height: json.data.height, size: json.data.size, before: file.size });
      toast({
        message: `Thumbnail dioptimalkan: ${formatKb(file.size)} jadi ${formatKb(json.data.size)}. Klik Simpan atau Publish untuk menayangkan.`,
        type: "success",
      });
    } catch {
      toast({ message: "Upload gagal. Coba lagi.", type: "error" });
    } finally {
      setBusy(null);
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  // Re-encode the current external thumbnail (e.g. an 800KB PNG on Vercel Blob)
  const optimizeCurrent = async () => {
    setBusy("optimize");
    try {
      const res = await fetch(value);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const blob = await res.blob();
      const name = value.split("/").pop()?.split("?")[0] || "thumbnail";
      await upload(new File([blob], name, { type: blob.type }), "optimize");
    } catch {
      setBusy(null);
      toast({ message: "Gambar dari URL ini gak bisa diambil. Download lalu upload manual.", type: "warning" });
    }
  };

  const ratio = natural ? natural.width / natural.height : null;
  const offRatio = ratio && Math.abs(ratio - CARD_RATIO) / CARD_RATIO > 0.03;

  return (
    <div className="space-y-3">
      {IS_LOCAL_UPLOAD && (
        <p className="flex items-start gap-1.5 rounded-xs bg-amber-50 px-2.5 py-2 text-[11px] text-amber-800">
          <AlertTriangle className="h-3.5 w-3.5 flex-shrink-0 mt-px" />
          Mode lokal: gambar yang diupload di sini hanya tersimpan di komputer ini dan gak bisa dipakai untuk artikel.
        </p>
      )}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragOver(true);
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragOver(false);
          upload(e.dataTransfer.files?.[0], "upload");
        }}
        className={`relative rounded-sm overflow-hidden border bg-muted aspect-[16/9] flex items-center justify-center transition-colors ${
          dragOver ? "border-primary ring-2 ring-primary/30" : "border-border border-dashed"
        }`}
      >
        {value ? (
          <img
            key={value}
            src={value}
            alt="Thumbnail preview"
            className="w-full h-full object-cover"
            onLoad={(e) => setNatural({ width: e.currentTarget.naturalWidth, height: e.currentTarget.naturalHeight })}
            onError={() => setNatural(null)}
          />
        ) : (
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="flex flex-col items-center gap-1 text-xs text-muted-foreground"
          >
            <Upload className="h-5 w-5" />
            Tarik gambar ke sini atau klik untuk upload
          </button>
        )}
        {busy && (
          <div className="absolute inset-0 bg-white/70 flex items-center justify-center gap-2 text-xs font-semibold text-foreground">
            <Loader2 className="h-4 w-4 animate-spin" />
            {busy === "optimize" ? "Mengoptimalkan..." : "Mengupload..."}
          </div>
        )}
      </div>

      <div className="flex flex-wrap gap-2">
        <Button
          variant="outline"
          size="sm"
          icon={<Upload className="h-3.5 w-3.5" />}
          loading={busy === "upload"}
          disabled={!!busy}
          onClick={() => fileRef.current?.click()}
        >
          {value ? "Ganti gambar" : "Upload gambar"}
        </Button>
        {value && !isUploadedAsset(value) && (
          <Button
            variant="outline"
            size="sm"
            icon={<Sparkles className="h-3.5 w-3.5" />}
            loading={busy === "optimize"}
            disabled={!!busy}
            onClick={optimizeCurrent}
          >
            Optimalkan
          </Button>
        )}
        <input
          ref={fileRef}
          type="file"
          accept={THUMB_TYPES.join(",")}
          className="hidden"
          onChange={(e) => upload(e.target.files?.[0], "upload")}
        />
      </div>

      {result && (
        <p className="text-[11px] text-muted-foreground">
          {result.width}×{result.height}px · {formatKb(result.size)}
          {result.before > result.size && ` (dari ${formatKb(result.before)}, hemat ${Math.round((1 - result.size / result.before) * 100)}%)`}
        </p>
      )}
      {!result && natural && (
        <p className="text-[11px] text-muted-foreground">
          {natural.width}×{natural.height}px
          {!isUploadedAsset(value) && " · belum dioptimalkan"}
        </p>
      )}
      {offRatio && (
        <p className="flex items-start gap-1.5 text-[11px] text-amber-700">
          <AlertTriangle className="h-3.5 w-3.5 flex-shrink-0 mt-px" />
          Rasio gambar bukan 16:9. Di kartu blog, bagian atas/bawah atau kiri/kanan akan terpotong. Di halaman artikel tetap utuh.
        </p>
      )}

      <Field label="Atau tempel URL" hint="JPG, PNG, atau WebP. Upload otomatis diperkecil ke lebar maks 1600px dan dikompres.">
        <input
          type="text"
          value={value}
          onChange={(e) => {
            setResult(null);
            onChange(e.target.value);
          }}
          placeholder="https://example.com/gambar.jpg"
          className="w-full rounded-xs border border-border px-3 py-2 text-sm text-foreground bg-background focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary transition-colors"
        />
      </Field>
    </div>
  );
}

// ─── Main Component ───────────────────────────────────────────────────────────
export default function BlogDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { toast } = useToast();
  const isNew = !id || id === "new";

  const [loading, setLoading] = useState(!isNew);
  const [saving, setSaving] = useState(false);
  const [slugEdited, setSlugEdited] = useState(false);
  const contentLoaded = useRef(false);

  const emptyForm = {
    title: "",
    slug: "",
    excerpt: "",
    content: "",
    thumbnail: "",
    thumbnailAlt: "",
    author: "",
    category: "",
    tags: "", // comma-separated string in UI
    metaTitle: "",
    metaDescription: "",
    canonicalUrl: "",
    status: "draft",
  };

  const [form, setForm] = useState(emptyForm);
  const [savedForm, setSavedForm] = useState(emptyForm);
  const isDirty = JSON.stringify(form) !== JSON.stringify(savedForm);

  // ─── TipTap Editor ──────────────────────────────────────────────────────────
  const editor = useEditor({
    extensions: [
      StarterKit,
      Link.configure({ openOnClick: false }),
      Image,
      // Without it TipTap drops <table> when an article is loaded, so saving
      // from the editor would delete every table in the post
      TableKit.configure({ table: { resizable: false } }),
      Placeholder.configure({
        placeholder: "Tulis konten artikel di sini...",
      }),
    ],
    content: "",
    onUpdate: ({ editor }) => {
      setForm((prev) => ({ ...prev, content: editor.getHTML() }));
    },
    editorProps: {
      attributes: {
        class:
          "prose prose-sm max-w-none min-h-[320px] p-4 focus:outline-none text-foreground",
      },
    },
  });

  // ─── Load existing blog ─────────────────────────────────────────────────────
  useEffect(() => {
    if (isNew) return;
    (async () => {
      setLoading(true);
      try {
        const res = await apiFetch(`/api/blogs/${id}`);
        const json = await res.json();
        if (json.success) {
          const b = json.data;
          const loadedForm = {
            title: b.title || "",
            slug: b.slug || "",
            excerpt: b.excerpt || "",
            content: b.content || "",
            thumbnail: b.thumbnail || "",
            thumbnailAlt: b.thumbnailAlt || "",
            author: b.author || "",
            category: b.category || "",
            tags: Array.isArray(b.tags) ? b.tags.join(", ") : "",
            metaTitle: b.metaTitle || "",
            metaDescription: b.metaDescription || "",
            canonicalUrl: b.canonicalUrl || "",
            status: b.status || "draft",
            createdAt: b.createdAt || "",
            createdBy: b.createdBy || "",
            updatedAt: b.updatedAt || "",
            updatedBy: b.updatedBy || "",
          };
          setForm(loadedForm);
          setSavedForm(loadedForm);
          setSlugEdited(true);
          
          // If editor is already initialized, set content immediately
          if (editor && b.content && !contentLoaded.current) {
            editor.commands.setContent(b.content);
            contentLoaded.current = true;
          }
        }
      } catch (err) {
        toast({ title: "Error", message: "Gagal memuat artikel", type: "error" });
      } finally {
        setLoading(false);
      }
    })();
  }, [id, isNew, editor]);

  // Fallback: If editor initialized AFTER data was fetched
  useEffect(() => {
    if (editor && form.content && !isNew && !contentLoaded.current) {
      editor.commands.setContent(form.content);
      contentLoaded.current = true;
    }
  }, [editor, form.content, isNew]);

  // ─── Auto-generate slug from title ─────────────────────────────────────────
  const handleTitleChange = (e) => {
    const val = e.target.value;
    setForm((prev) => ({
      ...prev,
      title: val,
      ...(slugEdited ? {} : { slug: toSlug(val) }),
    }));
  };

  const handleSlugChange = (e) => {
    setSlugEdited(true);
    setForm((prev) => ({ ...prev, slug: toSlug(e.target.value) }));
  };

  const set = (key) => (e) =>
    setForm((prev) => ({ ...prev, [key]: e.target.value }));

  // ─── Save ───────────────────────────────────────────────────────────────────
  const handleSave = async (statusOverride) => {
    if (!form.title.trim()) {
      toast({ title: "Validasi", message: "Judul artikel wajib diisi", type: "error" });
      return;
    }

    setSaving(true);
    try {
      const payload = {
        ...form,
        tags: form.tags
          .split(",")
          .map((t) => t.trim())
          .filter(Boolean),
        status: statusOverride || form.status,
      };

      let res;
      if (isNew) {
        res = await apiFetch("/api/blogs", {
          method: "POST",
          body: JSON.stringify(payload),
        });
      } else {
        res = await apiFetch(`/api/blogs/${id}`, {
          method: "PUT",
          body: JSON.stringify(payload),
        });
      }

      const json = await res.json();
      if (json.success) {
        toast({
          title: "Tersimpan",
          message: `Artikel berhasil ${statusOverride === "published" ? "dipublish" : "disimpan"}`,
          type: "success",
        });
        if (isNew) navigate(`/blogs/${json.data._id}`);
        else {
          const updated = { ...form, status: json.data.status };
          setForm(updated);
          setSavedForm(updated);
        }
      } else {
        toast({ title: "Gagal", message: json.error || "Gagal menyimpan", type: "error" });
      }
    } catch {
      toast({ title: "Error", message: "Kesalahan saat menyimpan", type: "error" });
    } finally {
      setSaving(false);
    }
  };

  // Derived SEO values
  const serpTitle = form.metaTitle || form.title;
  const serpDesc = form.metaDescription || form.excerpt;

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] gap-3">
        <Spinner size="lg" className="text-primary" />
        <p className="text-sm text-muted-foreground">Memuat artikel...</p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Top bar */}
      <div className="flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <BackButton to="/blogs" />
          <div>
            <h1 className="text-lg font-bold text-foreground">
              {isNew ? "Buat Artikel Baru" : "Edit Artikel"}
            </h1>
            <div className="flex items-center gap-2 mt-0.5">
              <Badge
                variant={form.status === "published" ? "success" : "warning"}
                className="text-[10px] uppercase font-bold"
              >
                {form.status}
              </Badge>
              {!isNew && (
                <span className="text-[11px] text-muted-foreground font-mono">
                  /blog/{form.slug}
                </span>
              )}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            onClick={() => handleSave("draft")}
            disabled={saving || !isDirty}
            leftIcon={saving ? <Loader2 size={16} className="animate-spin" /> : <Save size={16} />}
          >
            Simpan Draft
          </Button>
          <Button
            onClick={() => handleSave("published")}
            disabled={saving || !isDirty}
            leftIcon={<Globe size={16} />}
          >
            Publish
          </Button>
        </div>
      </div>

      {/* Two-column layout */}
      <div className="grid grid-cols-1 xl:grid-cols-[1fr_340px] gap-4 items-start">
        {/* ── Left Column: Content ─────────────────────────────────────────── */}
        <div className="space-y-4">
          {/* Title & Slug */}
          <div className="bg-white border border-border rounded-sm p-5 space-y-4">
            <SectionLabel icon={FileText} label="Konten Artikel" />

            <Field label="Judul Artikel *">
              <input
                type="text"
                value={form.title}
                onChange={handleTitleChange}
                placeholder="Masukkan judul artikel..."
                className="w-full rounded-xs border border-border px-3 py-2 text-sm text-foreground bg-background focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary transition-colors"
              />
            </Field>

            <Field
              label="Slug (URL)"
              hint="Auto-generate dari judul. Hanya boleh huruf kecil, angka, dan tanda '-'."
            >
              <div className="flex items-center gap-2">
                <span className="text-xs text-muted-foreground font-mono whitespace-nowrap">
                  /blog/
                </span>
                <input
                  type="text"
                  value={form.slug}
                  onChange={handleSlugChange}
                  placeholder="url-artikel-anda"
                  className="flex-1 rounded-xs border border-border px-3 py-2 text-sm font-mono text-foreground bg-background focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary transition-colors"
                />
              </div>
            </Field>

            <Field
              label="Excerpt (Ringkasan)"
              hint="Tampil di listing blog & sebagai fallback meta description."
              counter={<CharCounter value={form.excerpt} max={160} />}
            >
              <textarea
                rows={3}
                value={form.excerpt}
                onChange={set("excerpt")}
                maxLength={160}
                placeholder="Tuliskan ringkasan singkat artikel ini..."
                className="w-full rounded-xs border border-border px-3 py-2 text-sm text-foreground bg-background focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary transition-colors resize-none"
              />
            </Field>
          </div>

          {/* Rich Text Editor */}
          <div className="bg-white border border-border rounded-sm overflow-hidden">
            <div className="px-5 pt-4 pb-2">
              <SectionLabel icon={FileText} label="Isi Artikel" />
            </div>
            <EditorToolbar editor={editor} />
            <div className="min-h-[320px] cursor-text">
              <EditorContent editor={editor} />
            </div>
            <div className="px-4 py-2 border-t border-border bg-muted/30 flex items-center justify-between">
              <span className="text-[10px] text-muted-foreground">
                Format: Rich HTML · TipTap Editor
              </span>
              {form.content && (
                <span className="text-[10px] text-muted-foreground">
                  ≈ {Math.max(1, Math.ceil(form.content.replace(/<[^>]*>/g, " ").split(/\s+/).filter(Boolean).length / 200))} min baca
                </span>
              )}
            </div>
          </div>

        </div>

        {/* ── Right Column: SEO & Metadata ─────────────────────────────────── */}
        <div className="space-y-4">
          {/* Thumbnail */}
          <div className="bg-white border border-border rounded-sm p-5 space-y-4">
            <SectionLabel icon={ImageIcon} label="Thumbnail" />

            <ThumbnailField
              value={form.thumbnail}
              onChange={(url) => setForm((prev) => ({ ...prev, thumbnail: url }))}
            />

            <Field
              label="Alt Text Thumbnail"
              hint="Deskripsi gambar untuk aksesibilitas & SEO image search."
            >
              <input
                type="text"
                value={form.thumbnailAlt}
                onChange={set("thumbnailAlt")}
                placeholder="Deskripsi gambar thumbnail..."
                className="w-full rounded-xs border border-border px-3 py-2 text-sm text-foreground bg-background focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary transition-colors"
              />
            </Field>
          </div>

          {/* Author & Category */}
          <div className="bg-white border border-border rounded-sm p-5 space-y-4">
            <SectionLabel icon={User} label="Penulis & Kategori" />

            <Field label="Penulis">
              <input
                type="text"
                value={form.author}
                onChange={set("author")}
                placeholder="Nama penulis..."
                className="w-full rounded-xs border border-border px-3 py-2 text-sm text-foreground bg-background focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary transition-colors"
              />
            </Field>

            <Field label="Kategori">
              <input
                type="text"
                value={form.category}
                onChange={set("category")}
                placeholder="Tips, Tutorial, Promo, ..."
                className="w-full rounded-xs border border-border px-3 py-2 text-sm text-foreground bg-background focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary transition-colors"
              />
            </Field>

            <Field label="Tags / Keywords" hint="Pisahkan dengan koma. Contoh: split bill, hemat, tips">
              <input
                type="text"
                value={form.tags}
                onChange={set("tags")}
                placeholder="tag1, tag2, tag3"
                className="w-full rounded-xs border border-border px-3 py-2 text-sm text-foreground bg-background focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary transition-colors"
              />
              {form.tags && (
                <div className="flex flex-wrap gap-1 mt-2">
                  {form.tags.split(",").filter((t) => t.trim()).map((t, i) => (
                    <Badge key={i} variant="info" className="items-center gap-1 text-[10px]">
                      <Tag size={9} />
                      {t.trim()}
                    </Badge>
                  ))}
                </div>
              )}
            </Field>
          </div>

          {/* SEO Meta */}
          <div className="bg-white border border-border rounded-sm p-5 space-y-4">
            <SectionLabel icon={Search} label="SEO Optimization" />

            <Field
              label="Meta Title"
              hint="Jika kosong, judul artikel digunakan. Ideal: 50-60 karakter."
              counter={<CharCounter value={form.metaTitle} max={60} />}
            >
              <input
                type="text"
                value={form.metaTitle}
                onChange={set("metaTitle")}
                maxLength={60}
                placeholder={form.title || "Meta title untuk Google..."}
                className={`w-full rounded-xs border px-3 py-2 text-sm text-foreground bg-background focus:outline-none focus:ring-2 focus:ring-primary/30 transition-colors ${
                  form.metaTitle.length > 60 ? "border-red-400" : "border-border focus:border-primary"
                }`}
              />
            </Field>

            <Field
              label="Meta Description"
              hint="Jika kosong, excerpt digunakan. Ideal: 120-160 karakter."
              counter={<CharCounter value={form.metaDescription} max={160} />}
            >
              <textarea
                rows={3}
                value={form.metaDescription}
                onChange={set("metaDescription")}
                maxLength={160}
                placeholder={form.excerpt || "Meta description untuk Google..."}
                className={`w-full rounded-xs border px-3 py-2 text-sm text-foreground bg-background focus:outline-none focus:ring-2 focus:ring-primary/30 transition-colors resize-none ${
                  form.metaDescription.length > 160 ? "border-red-400" : "border-border focus:border-primary"
                }`}
              />
            </Field>

            <Field label="Canonical URL" hint="Opsional. Isi jika konten ini di-republish dari sumber lain.">
              <div className="relative">
                <Link2 size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
                <input
                  type="text"
                  value={form.canonicalUrl}
                  onChange={set("canonicalUrl")}
                  placeholder="https://sumber-asli.com/artikel"
                  className="w-full rounded-xs border border-border pl-8 pr-3 py-2 text-sm text-foreground bg-background focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary transition-colors"
                />
              </div>
            </Field>

            {/* SERP Preview */}
            <SerpPreview
              title={serpTitle}
              slug={form.slug}
              description={serpDesc}
            />
          </div>

          {/* Audit Trail */}
          {!isNew && (
            <div className="bg-white border border-border rounded-sm p-5 space-y-3 text-xs text-muted-foreground">
              <SectionLabel icon={FileText} label="Audit Trail" />
              <div className="space-y-1 font-mono text-[11px]">
                <div>Dibuat: {form.createdAt ? new Date(form.createdAt).toLocaleString("id-ID") : "—"}</div>
                {form.createdBy && <div>Oleh: {form.createdBy}</div>}
                <div className="border-t border-border my-2 pt-2">
                  Terakhir Diubah: {form.updatedAt ? new Date(form.updatedAt).toLocaleString("id-ID") : "—"}
                </div>
                {form.updatedBy && <div>Oleh: {form.updatedBy}</div>}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
