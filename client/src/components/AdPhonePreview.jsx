import { useEffect, useLayoutEffect, useRef, useState } from "react";
import {
  BatteryFull,
  ChevronRight,
  ExternalLink,
  Lock,
  Play,
  RotateCcw,
  Signal,
  SkipForward,
  VolumeX,
  Wifi,
  Image as ImageIcon,
  Video,
} from "lucide-react";

/**
 * Mirrors splitbill-web's InterstitialAdModal (src/components/ads/InterstitialAdModal.tsx)
 * inside an iPhone-sized frame, so admins see the ad exactly as non-VIP users do:
 * progress bar, sponsor chip, countdown, and the bottom tray in both its
 * "counting" and "finished" states. Keep the markup in sync with that file.
 */

// iPhone 15 / 16 CSS viewport (same as PhonePreview)
const SCREEN_WIDTH = 393;
const SCREEN_HEIGHT = 852;
const STATUS_BAR_HEIGHT = 54;
const SAFARI_BAR_HEIGHT = 74;
const HOME_INDICATOR_SPACE = 34; // safe-area-inset-bottom in a standalone PWA
const BEZEL = 12;
const DEVICE_WIDTH = SCREEN_WIDTH + BEZEL * 2;
const DEVICE_HEIGHT = SCREEN_HEIGHT + BEZEL * 2;
const WEB_HOST = "splitbill.my.id";

// splitbill-web light theme tokens (globals.css)
const WEB = {
  background: "#f8f9fd",
  card: "#ffffff",
  foreground: "#2d2d3e",
  muted: "#64748b",
  primary: "#479fea",
};

// ─── media helpers (ported from InterstitialAdModal) ─────────────────────────

function getYouTubeEmbedUrl(url) {
  const match = url.match(
    /(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/embed\/|youtube\.com\/shorts\/)([A-Za-z0-9_-]{11})/
  );
  return match
    ? `https://www.youtube.com/embed/${match[1]}?autoplay=1&mute=1&loop=1&playlist=${match[1]}&controls=1&rel=0&modestbranding=1`
    : null;
}

function getTikTokEmbedUrl(url) {
  const match = url.match(/tiktok\.com\/@[^/]+\/video\/(\d+)/);
  return match ? `https://www.tiktok.com/embed/v2/${match[1]}` : null;
}

function detectVideoMode(url) {
  const yt = getYouTubeEmbedUrl(url);
  if (yt) return { mode: "youtube", embedUrl: yt };
  const tt = getTikTokEmbedUrl(url);
  if (tt) return { mode: "tiktok", embedUrl: tt };
  return { mode: "direct", embedUrl: url };
}

function gcd(a, b) {
  return b ? gcd(b, a % b) : a;
}

function ratioLabel(w, h) {
  const d = gcd(w, h);
  const rw = w / d;
  const rh = h / d;
  // Odd sizes give useless ratios like 1079:1921; show a decimal instead.
  return rw <= 32 && rh <= 32 ? `${rw}:${rh}` : `${(w / h).toFixed(2)}:1`;
}

// ─── component ───────────────────────────────────────────────────────────────

export default function AdPhonePreview({ ad, topOffset = 92 }) {
  const containerRef = useRef(null);
  const trayRef = useRef(null);
  const [scale, setScale] = useState(1);
  const [mode, setMode] = useState("browser"); // browser | pwa
  const [timeLeft, setTimeLeft] = useState(ad.durationSeconds);
  const [playing, setPlaying] = useState(true);
  // Keyed by src so a new URL drops the old measurement without an effect.
  const [measured, setMeasured] = useState(null); // { src, w, h } | { src, error: true }
  const [prevDuration, setPrevDuration] = useState(ad.durationSeconds);
  const [trayHeight, setTrayHeight] = useState(0);

  const duration = Math.max(1, Number(ad.durationSeconds) || 10);
  const current = measured?.src === ad.mediaUrl ? measured : null;
  const mediaSize = current && !current.error ? current : null;
  const mediaError = Boolean(current?.error);

  // Restart the countdown whenever the duration changes.
  if (ad.durationSeconds !== prevDuration) {
    setPrevDuration(ad.durationSeconds);
    setTimeLeft(duration);
    setPlaying(true);
  }
  const isFinished = timeLeft <= 0;
  const hasCta = Boolean(ad.ctaUrl && ad.ctaText);
  const progressPercent = ((duration - timeLeft) / duration) * 100;
  const videoInfo = ad.mediaType === "video" && ad.mediaUrl ? detectVideoMode(ad.mediaUrl) : null;
  const isEmbedVideo = videoInfo && videoInfo.mode !== "direct";

  const bottomChrome = mode === "browser" ? SAFARI_BAR_HEIGHT : 0;
  const safeBottom = mode === "pwa" ? HOME_INDICATOR_SPACE : 0;
  const viewportHeight = SCREEN_HEIGHT - STATUS_BAR_HEIGHT - bottomChrome;

  // Fit the device to the column width and the viewport height.
  useLayoutEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const update = () => {
      const byWidth = el.clientWidth / DEVICE_WIDTH;
      // 150px: controls above the device + fit report below it
      const byHeight = (window.innerHeight - topOffset - 150) / DEVICE_HEIGHT;
      setScale(Math.max(0.4, Math.min(1, byWidth, byHeight)));
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(el);
    window.addEventListener("resize", update);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", update);
    };
  }, [topOffset]);

  useEffect(() => {
    if (!playing || timeLeft <= 0) return;
    const timer = setInterval(() => {
      setTimeLeft((prev) => {
        const next = parseFloat((prev - 0.1).toFixed(1));
        return next <= 0 ? 0 : next;
      });
    }, 100);
    return () => clearInterval(timer);
  }, [playing, timeLeft]);

  // Track the tray height (it grows when Lanjut appears) for the fit report.
  useLayoutEffect(() => {
    const el = trayRef.current;
    if (!el) return;
    const update = () => setTrayHeight(el.offsetHeight);
    update();
    const observer = new ResizeObserver(update);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const replay = () => {
    setTimeLeft(duration);
    setPlaying(true);
  };

  const skipToEnd = () => {
    setTimeLeft(0);
    setPlaying(false);
  };

  // ─── fit report ────────────────────────────────────────────────────────────
  const renderFitReport = () => {
    if (!ad.mediaUrl) return null;
    if (isEmbedVideo) {
      return (
        <p className="text-xs text-muted-foreground">
          Embed {videoInfo.mode === "youtube" ? "YouTube" : "TikTok"} memenuhi layar; ukuran asli tidak bisa dicek.
        </p>
      );
    }
    if (mediaError) {
      return <p className="text-xs text-destructive">Media gagal dimuat. Cek lagi URL-nya.</p>;
    }
    if (!mediaSize) {
      return <p className="text-xs text-muted-foreground">Mengukur media...</p>;
    }

    const renderedHeight = Math.round((SCREEN_WIDTH * mediaSize.h) / mediaSize.w);
    const visibleHeight = viewportHeight - trayHeight;
    const covered = Math.max(0, Math.min(renderedHeight, viewportHeight) - visibleHeight);
    const cutOff = Math.max(0, renderedHeight - viewportHeight);
    const gap = Math.max(0, visibleHeight - renderedHeight);
    // Best: media fills the area above the tray, give or take a little.
    const idealW = 1080;
    const idealH = Math.round((idealW * visibleHeight) / SCREEN_WIDTH);

    let tone = "ok";
    let verdict = "Pas: media terlihat penuh di atas tray.";
    if (cutOff > 0) {
      tone = "bad";
      verdict = `Terlalu tinggi: ${cutOff}px bagian bawah terpotong layar, ${Math.round(covered)}px lagi tertutup tray.`;
    } else if (covered > 24) {
      tone = "warn";
      verdict = `${Math.round(covered)}px bagian bawah media tertutup tray. Jaga teks/logo penting di area atas.`;
    } else if (gap > 80) {
      tone = "warn";
      verdict = `Media pendek: ada ruang kosong ${Math.round(gap)}px di antara media dan tray.`;
    }

    const toneClass = {
      ok: "border-green-200 bg-green-50 text-green-700",
      warn: "border-amber-200 bg-amber-50 text-amber-700",
      bad: "border-red-200 bg-red-50 text-red-700",
    }[tone];

    return (
      <div className={`rounded-xs border px-3 py-2 text-xs space-y-1 ${toneClass}`}>
        <p className="font-semibold">{verdict}</p>
        <p className="opacity-80">
          Ukuran asli {mediaSize.w}×{mediaSize.h} ({ratioLabel(mediaSize.w, mediaSize.h)}) · tampil{" "}
          {SCREEN_WIDTH}×{renderedHeight}px · area di atas tray {SCREEN_WIDTH}×{visibleHeight}px
        </p>
        <p className="opacity-80">
          Rekomendasi: ±{idealW}×{idealH}px ({mode === "browser" ? "browser" : "PWA"}, tray{" "}
          {isFinished ? "selesai" : "countdown"}).
        </p>
      </div>
    );
  };

  // ─── media ─────────────────────────────────────────────────────────────────
  const renderMedia = () => {
    if (!ad.mediaUrl) {
      return (
        <div className="flex h-full w-full flex-col items-center justify-center gap-2" style={{ color: WEB.muted }}>
          {ad.mediaType === "video" ? <Video className="h-12 w-12 opacity-30" /> : <ImageIcon className="h-12 w-12 opacity-30" />}
          <span className="text-sm">Masukkan Media URL untuk preview</span>
        </div>
      );
    }
    if (videoInfo && isEmbedVideo) {
      return (
        <iframe
          key={videoInfo.embedUrl}
          src={videoInfo.embedUrl}
          title={ad.title || "Ad preview"}
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
          allowFullScreen
          className="h-full w-full border-0"
        />
      );
    }
    if (videoInfo) {
      return (
        <video
          key={videoInfo.embedUrl}
          src={videoInfo.embedUrl}
          autoPlay
          muted
          playsInline
          loop
          className="h-auto w-full object-contain"
          onLoadedMetadata={(e) =>
            setMeasured({ src: ad.mediaUrl, w: e.currentTarget.videoWidth, h: e.currentTarget.videoHeight })
          }
          onError={() => setMeasured({ src: ad.mediaUrl, error: true })}
        />
      );
    }
    return (
      <img
        key={ad.mediaUrl}
        src={ad.mediaUrl}
        alt={ad.title || "Ad preview"}
        className="h-auto w-full object-contain"
        onLoad={(e) => setMeasured({ src: ad.mediaUrl, w: e.currentTarget.naturalWidth, h: e.currentTarget.naturalHeight })}
        onError={() => setMeasured({ src: ad.mediaUrl, error: true })}
      />
    );
  };

  const segBtn = (active) =>
    `px-2.5 py-1 text-xs font-medium rounded-xs transition-colors ${
      active ? "bg-primary/10 text-primary" : "text-muted-foreground hover:text-foreground"
    }`;

  return (
    <div ref={containerRef} className="w-full space-y-3">
      {/* Controls */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1 rounded-xs border border-border p-0.5">
          <button type="button" className={segBtn(mode === "browser")} onClick={() => setMode("browser")}>
            Browser
          </button>
          <button type="button" className={segBtn(mode === "pwa")} onClick={() => setMode("pwa")}>
            PWA
          </button>
        </div>
        <div className="flex items-center gap-1 rounded-xs border border-border p-0.5">
          <button type="button" className={segBtn(!isFinished)} onClick={replay} title="Putar ulang countdown">
            <span className="flex items-center gap-1">
              {isFinished ? <RotateCcw className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
              {isFinished ? "Ulang" : `${Math.ceil(timeLeft)}s`}
            </span>
          </button>
          <button type="button" className={segBtn(isFinished)} onClick={skipToEnd} title="Lihat tray setelah countdown">
            <span className="flex items-center gap-1">
              <SkipForward className="h-3.5 w-3.5" />
              Selesai
            </span>
          </button>
        </div>
      </div>

      {/* Scaled device; the outer box reserves the scaled height. */}
      <div className="mx-auto" style={{ width: DEVICE_WIDTH * scale, height: DEVICE_HEIGHT * scale }}>
        <div
          className="relative origin-top-left"
          style={{ width: DEVICE_WIDTH, height: DEVICE_HEIGHT, transform: `scale(${scale})` }}
        >
          {/* Side buttons */}
          <span className="absolute -left-[3px] top-[120px] h-8 w-[3px] rounded-l bg-[#2a2a2e]" />
          <span className="absolute -left-[3px] top-[180px] h-14 w-[3px] rounded-l bg-[#2a2a2e]" />
          <span className="absolute -left-[3px] top-[250px] h-14 w-[3px] rounded-l bg-[#2a2a2e]" />
          <span className="absolute -right-[3px] top-[200px] h-20 w-[3px] rounded-r bg-[#2a2a2e]" />

          {/* Body */}
          <div
            className="absolute inset-0 rounded-[64px] bg-[#1c1c1f] shadow-[0_24px_60px_-12px_rgba(0,0,0,0.45)] ring-1 ring-black/40"
            style={{ padding: BEZEL }}
          >
            {/* Screen */}
            <div className="relative h-full w-full overflow-hidden rounded-[52px]" style={{ background: WEB.background }}>
              {/* Status bar */}
              <div
                className="absolute inset-x-0 top-0 z-50 flex items-center justify-between px-9 text-black"
                style={{ height: STATUS_BAR_HEIGHT, background: WEB.background }}
              >
                <span className="text-[16px] font-semibold tracking-tight">9:41</span>
                <span className="flex items-center gap-1.5">
                  <Signal className="h-4 w-4" strokeWidth={2.5} />
                  <Wifi className="h-4 w-4" strokeWidth={2.5} />
                  <BatteryFull className="h-5 w-5" strokeWidth={2} />
                </span>
              </div>
              <div className="absolute left-1/2 top-[11px] z-50 h-[35px] w-[124px] -translate-x-1/2 rounded-full bg-black" />

              {/* ── App viewport: the modal is fixed inset-0 here ── */}
              <div
                className="absolute inset-x-0 overflow-hidden"
                style={{ top: STATUS_BAR_HEIGHT, height: viewportHeight, background: WEB.background, color: WEB.foreground }}
              >
                <div className="relative flex h-full w-full flex-col justify-between">
                  {/* Header: progress bar + floating chips over the media */}
                  <div className="pointer-events-none absolute inset-x-0 top-0 z-30 flex flex-col">
                    <div className="relative h-1 bg-black/20">
                      <div
                        className="absolute bottom-0 left-0 top-0"
                        style={{ width: `${progressPercent}%`, background: WEB.primary }}
                      />
                    </div>
                    <div className="flex items-center justify-between gap-3 p-3">
                      <div className="flex min-w-0 items-center gap-2 rounded-full border border-white/10 bg-black/50 px-3 py-1.5 backdrop-blur-sm">
                        <span className="shrink-0 text-[10px] font-black uppercase tracking-wider text-white/70">
                          Sponsor
                        </span>
                        <span className="truncate text-xs font-black tracking-tight text-white">
                          {ad.sponsorName || "Nama Sponsor"}
                        </span>
                      </div>
                      {!isFinished ? (
                        <div className="flex shrink-0 items-center gap-2 rounded-full border border-white/10 bg-black/50 px-3 py-1.5 text-xs font-bold text-white backdrop-blur-sm">
                          <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-white/30 border-t-white" />
                          <span>{Math.ceil(timeLeft)}s</span>
                        </div>
                      ) : (
                        <span className="flex shrink-0 items-center justify-center rounded-full bg-blue-950/70 p-1.5 text-blue-400 shadow-md">
                          <ChevronRight className="h-4 w-4" />
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Media */}
                  <div
                    className="absolute inset-0 z-10 flex h-full w-full items-start justify-center overflow-hidden"
                    style={{ background: WEB.background }}
                  >
                    {renderMedia()}
                  </div>

                  <div className="z-10 grow" />

                  {/* Bottom tray */}
                  <div
                    ref={trayRef}
                    className="relative z-20 flex w-full flex-col gap-3 rounded-t-[14px] px-6 pt-6 shadow-[0_-4px_24px_rgba(0,0,0,0.06)]"
                    style={{ background: WEB.card, paddingBottom: 24 + safeBottom }}
                  >
                    {videoInfo && !isEmbedVideo && (
                      <span className="absolute bottom-full right-4 mb-3 rounded-full bg-black/60 p-2.5 text-white">
                        <VolumeX className="h-4 w-4" />
                      </span>
                    )}

                    {(ad.title || ad.description || (hasCta && isFinished)) && (
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0 flex-1 space-y-2 text-left">
                          {ad.title && (
                            <h3 className="text-base font-black leading-snug tracking-tight" style={{ color: WEB.foreground }}>
                              {ad.title}
                            </h3>
                          )}
                          {ad.description && (
                            <p className="text-xs font-semibold leading-relaxed" style={{ color: WEB.muted }}>
                              {ad.description}
                            </p>
                          )}
                        </div>
                        {hasCta && isFinished && (
                          <span
                            title={ad.ctaText}
                            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border"
                            style={{ borderColor: `${WEB.primary}4d`, color: WEB.primary, background: WEB.card }}
                          >
                            <ExternalLink className="h-4 w-4" />
                          </span>
                        )}
                      </div>
                    )}

                    {hasCta && !isFinished && (
                      <span
                        className="flex h-14 w-full items-center justify-center gap-2 rounded-[12px] border text-sm font-black"
                        style={{ borderColor: `${WEB.primary}4d`, color: WEB.primary, background: WEB.card }}
                      >
                        <span>{ad.ctaText}</span>
                        <ExternalLink className="h-4 w-4" />
                      </span>
                    )}

                    {isFinished && (
                      <div className="mt-2 flex items-center justify-center">
                        <button
                          type="button"
                          onClick={replay}
                          title="Putar ulang"
                          className="flex h-14 w-full items-center justify-center gap-2 rounded-[12px] bg-blue-600 text-sm font-black text-white shadow-lg shadow-blue-600/20"
                        >
                          Lanjut
                          <ChevronRight className="h-4 w-4" />
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* Safari URL bar */}
              {mode === "browser" && (
                <div
                  className="absolute inset-x-0 bottom-0 z-50 border-t border-black/5 bg-[#f6f6f8] px-4 pt-2"
                  style={{ height: SAFARI_BAR_HEIGHT }}
                >
                  <div className="flex h-10 items-center justify-center gap-1.5 rounded-xl bg-white text-[15px] text-black shadow-[0_1px_3px_rgba(0,0,0,0.08)]">
                    <Lock className="h-3.5 w-3.5 text-black/50" strokeWidth={2.5} />
                    {WEB_HOST}
                  </div>
                </div>
              )}

              <div className="pointer-events-none absolute bottom-2 left-1/2 z-50 h-[5px] w-[134px] -translate-x-1/2 rounded-full bg-black/80" />
            </div>
          </div>
        </div>
      </div>

      {renderFitReport()}
    </div>
  );
}
