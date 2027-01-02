import { useState } from "react";
import { usePageMeta } from "../lib/usePageMeta";
import { useNavigate } from "react-router-dom";
import {
  Lock,
  Mail,
  Eye,
  EyeOff,
  AlertCircle,
  ArrowRight,
} from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { Button, Input } from "../components/ui";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// The login endpoint is shared with the member app and answers in a mix of
// English and Indonesian. Translate the known messages so the admin page
// always speaks one language.
function toFriendlyError(status, message = "") {
  const msg = message.toLowerCase();
  if (msg.includes("invalid email or password")) {
    return "Email atau password salah.";
  }
  if (msg.includes("locked")) {
    const time = message.match(/after (.+)$/i)?.[1];
    return time
      ? `Akun dikunci sementara karena terlalu banyak percobaan. Coba lagi setelah ${time}.`
      : "Akun dikunci sementara karena terlalu banyak percobaan. Coba lagi nanti.";
  }
  if (msg.includes("not verified")) {
    return "Email belum diverifikasi. Cek inbox untuk link verifikasi.";
  }
  if (status === 429 || msg.includes("too many")) {
    return "Terlalu banyak percobaan. Tunggu sebentar lalu coba lagi.";
  }
  if (status >= 500) {
    return "Server sedang bermasalah. Coba lagi beberapa saat lagi.";
  }
  return message || "Gagal masuk. Coba lagi.";
}

export default function Login() {
  usePageMeta("Login", "Masuk ke dashboard admin Split Bill.");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [capsLock, setCapsLock] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [fieldErrors, setFieldErrors] = useState({});
  const navigate = useNavigate();
  const { login } = useAuth();

  const validate = () => {
    const next = {};
    const trimmed = email.trim();
    if (!trimmed) next.email = "Email wajib diisi.";
    else if (!EMAIL_PATTERN.test(trimmed))
      next.email = "Format email tidak valid.";
    if (!password) next.password = "Password wajib diisi.";
    setFieldErrors(next);
    return Object.keys(next).length === 0;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    if (!validate()) return;
    setLoading(true);

    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          email: email.trim(),
          password,
          requiredRole: "admin",
        }),
      });

      const data = await res.json().catch(() => ({}));

      if (!res.ok || !data?.success) {
        throw new Error(
          toFriendlyError(res.status, data?.error || data?.message),
        );
      }

      login(data.accessToken, data.user || {});

      navigate("/insights");
    } catch (err) {
      setError(
        err instanceof TypeError
          ? "Tidak bisa terhubung ke server. Cek koneksi internet kamu."
          : err.message || "Gagal masuk. Coba lagi.",
      );
    } finally {
      setLoading(false);
    }
  };

  const trackCapsLock = (e) => {
    if (typeof e.getModifierState === "function") {
      setCapsLock(e.getModifierState("CapsLock"));
    }
  };

  return (
    <div className="relative min-h-screen overflow-hidden bg-primary">
      {/* Decorative backdrop: soft light glows */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0">
        <div className="absolute -top-40 -left-32 h-[28rem] w-[28rem] rounded-full bg-white/20 blur-3xl" />
        <div className="absolute -bottom-48 -right-24 h-[32rem] w-[32rem] rounded-full bg-sky-300/30 blur-3xl" />
      </div>

      <main className="relative flex min-h-screen items-center justify-center px-4 py-10 sm:px-6">
        <div className="w-full max-w-[420px] space-y-6">
          <div className="flex justify-center">
            <img
              src="/split-bill-logo-white.png"
              alt="Split Bill"
              className="h-10 w-auto drop-shadow-sm"
            />
          </div>

          <div className="rounded-lg bg-white p-6 shadow-[0_24px_60px_-20px_rgba(15,60,120,0.45)] ring-1 ring-black/5 sm:p-8">
            <div className="space-y-1">
              <h1 className="text-xl font-bold text-foreground">
                Masuk ke dashboard
              </h1>
              <p className="text-sm text-muted-foreground">
                Pakai akun admin Split Bill kamu.
              </p>
            </div>

            <form className="mt-6 space-y-4" onSubmit={handleSubmit} noValidate>
              <Input
                id="email"
                name="email"
                type="email"
                label="Email"
                autoComplete="username"
                autoFocus
                inputMode="email"
                placeholder="nama@splitbill.id"
                leftIcon={<Mail className="h-4 w-4" />}
                value={email}
                error={fieldErrors.email}
                aria-invalid={!!fieldErrors.email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  if (fieldErrors.email)
                    setFieldErrors((f) => ({ ...f, email: undefined }));
                }}
              />

              <div className="space-y-1">
                <div className="relative">
                  <Input
                    id="password"
                    name="password"
                    type={showPassword ? "text" : "password"}
                    label="Password"
                    autoComplete="current-password"
                    placeholder="Masukkan password"
                    leftIcon={<Lock className="h-4 w-4" />}
                    rightIcon={<span className="h-4 w-4" />}
                    value={password}
                    error={fieldErrors.password}
                    aria-invalid={!!fieldErrors.password}
                    onKeyDown={trackCapsLock}
                    onKeyUp={trackCapsLock}
                    onBlur={() => setCapsLock(false)}
                    onChange={(e) => {
                      setPassword(e.target.value);
                      if (fieldErrors.password)
                        setFieldErrors((f) => ({ ...f, password: undefined }));
                    }}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={
                      showPassword
                        ? "Sembunyikan password"
                        : "Tampilkan password"
                    }
                    aria-pressed={showPassword}
                    className="absolute right-0 top-6 flex h-[38px] w-10 items-center justify-center rounded-xs text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
                  >
                    {showPassword ? (
                      <EyeOff className="h-4 w-4" />
                    ) : (
                      <Eye className="h-4 w-4" />
                    )}
                  </button>
                </div>
                {capsLock && (
                  <p className="text-xs font-medium text-warning">
                    Caps Lock sedang aktif.
                  </p>
                )}
              </div>

              {error && (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-xs border border-destructive/20 bg-destructive/10 px-3 py-2 text-sm text-destructive"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 flex-shrink-0" />
                  <span>{error}</span>
                </div>
              )}

              <Button
                type="submit"
                size="lg"
                loading={loading}
                className="group w-full"
              >
                {loading ? "Memeriksa akun..." : "Masuk"}
                {!loading && (
                  <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
                )}
              </Button>
            </form>
          </div>

          <p className="text-center text-xs text-white/70">
            © {new Date().getFullYear()} Split Bill
          </p>
        </div>
      </main>
    </div>
  );
}
