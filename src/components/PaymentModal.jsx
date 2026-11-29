import { useEffect, useMemo, useRef, useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import API from "../services/api";
import { toast } from "react-toastify";

/* ============================ CONFIG ============================ */
const BRAND_NAME = "Golden Kitchen";
const UPI_ID = "golden120029604689@canara";
// Name registered with the bank (taken from the original Canara QR)
const UPI_PAYEE_NAME = "GOLDEN KITCHEN FOODS";
// Merchant fields taken from the original Canara QR
const MERCHANT_PARAMS = "mc=5812&mid=M0BEC94&msid=S4A06F9&mtid=T155D34";

// true  -> show the fixed bank QR image (no amount filled)
// false -> generate QR with the entered amount filled in
const USE_STATIC_QR = false;
const STATIC_QR_SRC = "/imgs/qr.png";

const QUICK_AMOUNTS = [200, 500, 1000, 2000];
const MIN_AMOUNT = 1;
const MAX_AMOUNT = 100000;
const MAX_FILE_MB = 5;

const STEPS = [
  { key: "amount", label: "Amount" },
  { key: "pay", label: "Pay" },
  { key: "proof", label: "Upload proof" },
  { key: "done", label: "Done" },
];

const APPS = [
  { id: "gpay", name: "Google Pay", sub: "Pay instantly with GPay", badge: "G", tone: "bg-blue-50 text-blue-600", pkg: "com.google.android.apps.nbu.paisa.user", ios: "gpay://upi/pay" },
  { id: "phonepe", name: "PhonePe", sub: "Pay with PhonePe", badge: "പേ", tone: "bg-violet-100 text-violet-700", pkg: "com.phonepe.app", ios: "phonepe://pay" },
  { id: "paytm", name: "Paytm", sub: "Pay with Paytm", badge: "P", tone: "bg-sky-100 text-sky-700", pkg: "net.one97.paytm", ios: "paytmmp://pay" },
  { id: "other", name: "Other UPI apps", sub: "BHIM, Canara ai1, CRED & more", badge: "UPI", tone: "bg-slate-100 text-slate-600", pkg: null, ios: "upi://pay" },
];

/* ============================ HELPERS ============================ */
const enc = encodeURIComponent;

function buildQuery(amt, ref) {
  const parts = [`pa=${UPI_ID}`, `pn=${enc(UPI_PAYEE_NAME)}`];
  if (amt) parts.push(`am=${amt.toFixed(2)}`);
  parts.push("cu=INR", `tn=${enc(`${BRAND_NAME} ${ref}`)}`);
  return parts.join("&");
}

function buildQrValue(amt, ref) {
  return `upi://pay?ver=01&mode=01&${buildQuery(amt, ref)}&${MERCHANT_PARAMS}`;
}

function appLink(app, query, platform) {
  if (platform === "android") {
    return app.pkg
      ? `intent://pay?${query}#Intent;scheme=upi;package=${app.pkg};end`
      : `upi://pay?${query}`;
  }
  return `${app.ios}?${query}`; // iOS
}

function detectPlatform() {
  const ua = navigator.userAgent || "";
  if (/Android/i.test(ua)) return "android";
  if (/iPhone|iPad|iPod/i.test(ua)) return "ios";
  return "desktop";
}

const formatINR = (n) =>
  Number(n).toLocaleString("en-IN", { minimumFractionDigits: 0, maximumFractionDigits: 2 });

/* ============================ ICONS ============================ */
const Icon = {
  Lock: (p) => (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" {...p}>
      <rect x="4" y="11" width="16" height="9" rx="2" />
      <path d="M8 11V8a4 4 0 0 1 8 0v3" />
    </svg>
  ),
  Check: (p) => (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" {...p}>
      <path d="M5 12.5l4.5 4.5L19 7.5" />
    </svg>
  ),
  Chevron: (p) => (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" {...p}>
      <path d="M9 6l6 6-6 6" />
    </svg>
  ),
  Copy: (p) => (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" {...p}>
      <rect x="9" y="9" width="11" height="11" rx="2" />
      <path d="M5 15V6a2 2 0 0 1 2-2h9" />
    </svg>
  ),
  Upload: (p) => (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" {...p}>
      <path d="M12 16V4m0 0L7 9m5-5l5 5" />
      <path d="M4 16v3a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-3" />
    </svg>
  ),
  Shield: (p) => (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" {...p}>
      <path d="M12 3l8 3v6c0 4.5-3.2 7.8-8 9-4.8-1.2-8-4.5-8-9V6l8-3z" />
      <path d="M9 12l2 2 4-4" />
    </svg>
  ),
};

/* ============================ SMALL PIECES ============================ */
function VerticalSteps({ index }) {
  return (
    <ol className="space-y-0">
      {STEPS.map((s, i) => {
        const done = index > i;
        const active = index === i;
        return (
          <li key={s.key} className="flex gap-3">
            <div className="flex flex-col items-center">
              <span
                className={`flex h-6 w-6 items-center justify-center rounded-full text-[11px] font-bold transition ${
                  done
                    ? "bg-emerald-400 text-emerald-950"
                    : active
                    ? "bg-white text-indigo-700"
                    : "bg-white/15 text-white/70"
                }`}
              >
                {done ? <Icon.Check className="h-3.5 w-3.5" /> : i + 1}
              </span>
              {i < STEPS.length - 1 && (
                <span className={`my-1 h-6 w-px ${done ? "bg-emerald-400/70" : "bg-white/20"}`} />
              )}
            </div>
            <span
              className={`pt-0.5 text-sm font-semibold ${
                active ? "text-white" : done ? "text-emerald-200" : "text-white/50"
              }`}
            >
              {s.label}
            </span>
          </li>
        );
      })}
    </ol>
  );
}

function PrimaryButton({ className = "", ...props }) {
  return (
    <button
      type="button"
      {...props}
      className={`flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 py-3.5 text-[15px] font-semibold text-white shadow-lg shadow-indigo-600/25 transition hover:from-indigo-700 hover:to-violet-700 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50 ${className}`}
    />
  );
}

/* ============================ MAIN ============================ */
export default function PaymentModal({ onClose, onSuccess }) {
  const [step, setStep] = useState("amount"); // amount | pay | proof | done
  const [amount, setAmount] = useState("");
  const [tab, setTab] = useState("apps"); // apps | qr
  const [file, setFile] = useState(null);
  const [preview, setPreview] = useState(null);
  const [dragOver, setDragOver] = useState(false);
  const [loading, setLoading] = useState(false);
  const [qrFailed, setQrFailed] = useState(false);

  const launchedRef = useRef(false);
  const [ref] = useState(() => "GK" + Date.now().toString(36).toUpperCase());
  const platform = useMemo(detectPlatform, []);

  const amt = Number(amount);
  const validAmt = Number.isFinite(amt) && amt >= MIN_AMOUNT && amt <= MAX_AMOUNT;
  const stepIndex = STEPS.findIndex((s) => s.key === step);

  // default tab: QR on laptop, apps on phone
  useEffect(() => {
    setTab(platform === "desktop" ? "qr" : "apps");
  }, [platform]);

  // lock body scroll + Escape to close
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e) => {
      if (e.key === "Escape" && !loading) onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener("keydown", onKey);
    };
  }, [onClose, loading]);

  // coming back from a UPI app -> go to upload step
  useEffect(() => {
    if (step !== "pay") return;
    const onVisible = () => {
      if (document.visibilityState === "visible" && launchedRef.current) {
        launchedRef.current = false;
        setStep("proof");
      }
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [step]);

  // screenshot preview
  useEffect(() => {
    if (!file) {
      setPreview(null);
      return;
    }
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  /* ---------- actions ---------- */
  const goPay = () => {
    if (!validAmt) {
      return toast.error(`Enter an amount between ₹${MIN_AMOUNT} and ₹${formatINR(MAX_AMOUNT)}`);
    }
    setStep("pay");
  };

  const openApp = (app) => {
    if (platform === "desktop") {
      setTab("qr");
      return toast.info("Scan the QR code with your phone to pay.");
    }
    launchedRef.current = true;
    toast.info(`Opening ${app.name}… after paying, come back to upload the screenshot.`, {
      autoClose: 4000,
    });
    window.location.href = appLink(app, buildQuery(amt, ref), platform);
  };

  const copyUpiId = async () => {
    try {
      await navigator.clipboard.writeText(UPI_ID);
      toast.success("UPI ID copied!");
    } catch {
      toast.error("Could not copy. Please copy it manually.");
    }
  };

  const acceptFile = (f) => {
    if (!f) return setFile(null);
    if (!f.type.startsWith("image/")) return toast.error("Please select an image file");
    if (f.size > MAX_FILE_MB * 1024 * 1024) return toast.error(`Image must be under ${MAX_FILE_MB} MB`);
    setFile(f);
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setDragOver(false);
    acceptFile(e.dataTransfer.files?.[0]);
  };

  const handleUpload = async (e) => {
    e.preventDefault();
    if (!validAmt) {
      setStep("amount");
      return toast.error("Enter a valid amount");
    }
    if (!file) return toast.error("Please upload payment screenshot");
    setLoading(true);
    try {
      const fd = new FormData();
      fd.append("amount", amt.toFixed(2));
      fd.append("screenshot", file);
      fd.append("reference", ref);
      await API.post("/payments", fd, {
        headers: { "Content-Type": "multipart/form-data" },
      });
      onSuccess?.();
      setStep("done");
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to upload");
    } finally {
      setLoading(false);
    }
  };

  /* ---------- render ---------- */
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/70 p-3 backdrop-blur-sm">
      <style>{`
        @keyframes gk-pop { 0% { transform: scale(.5); opacity: 0 } 70% { transform: scale(1.08) } 100% { transform: scale(1); opacity: 1 } }
        @keyframes gk-draw { to { stroke-dashoffset: 0 } }
        @keyframes gk-up { from { transform: translateY(10px); opacity: 0 } to { transform: none; opacity: 1 } }
        .gk-pop { animation: gk-pop .5s cubic-bezier(.2,.8,.3,1) both }
        .gk-draw { stroke-dasharray: 30; stroke-dashoffset: 30; animation: gk-draw .45s .35s ease-out forwards }
        .gk-up { animation: gk-up .35s ease-out both }
      `}</style>

      <div
        role="dialog"
        aria-modal="true"
        aria-label={`Pay ${BRAND_NAME}`}
        className="flex max-h-[96dvh] w-full max-w-3xl flex-col overflow-hidden rounded-3xl bg-white shadow-2xl md:flex-row"
      >
        {/* =============== LEFT : brand + summary =============== */}
        <aside className="relative shrink-0 overflow-hidden bg-gradient-to-br from-slate-900 via-indigo-950 to-indigo-800 p-5 text-white md:flex md:w-[36%] md:flex-col md:justify-between md:p-7">
          <span className="pointer-events-none absolute -right-12 -top-14 h-44 w-44 rounded-full bg-white/10" />
          <span className="pointer-events-none absolute -bottom-16 -left-10 h-44 w-44 rounded-full bg-violet-500/20" />

          <div className="relative z-10">
            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-to-br from-amber-300 to-orange-500 text-lg font-extrabold text-slate-900 shadow-lg">
                GK
              </div>
              <div className="min-w-0">
                <p className="truncate text-base font-bold leading-tight">{BRAND_NAME}</p>
                <p className="flex items-center gap-1 text-[11px] text-indigo-200">
                  <Icon.Shield className="h-3 w-3" /> Verified merchant
                </p>
              </div>
            </div>

            <div className="mt-5 rounded-2xl border border-white/10 bg-white/10 p-4 backdrop-blur">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-indigo-200">Amount to pay</p>
              <p className="mt-1 text-3xl font-extrabold tracking-tight">
                ₹{validAmt ? formatINR(amt) : "0"}
              </p>
              <div className="mt-3 flex items-center justify-between border-t border-white/10 pt-3 text-xs text-indigo-100">
                <span>Order ref</span>
                <span className="font-mono font-semibold text-white">{ref}</span>
              </div>
            </div>

            {/* desktop vertical stepper */}
            <div className="mt-6 hidden md:block">
              <VerticalSteps index={stepIndex} />
            </div>

            {/* mobile mini progress */}
            <div className="mt-4 flex gap-1.5 md:hidden">
              {STEPS.map((s, i) => (
                <span
                  key={s.key}
                  className={`h-1 flex-1 rounded-full transition ${i <= stepIndex ? "bg-white" : "bg-white/20"}`}
                />
              ))}
            </div>
          </div>

          <p className="relative z-10 mt-5 hidden items-center gap-1.5 text-xs text-indigo-200 md:flex">
            <Icon.Lock className="h-3.5 w-3.5" /> Secured by UPI
          </p>
        </aside>

        {/* =============== RIGHT : steps =============== */}
        <section className="flex min-h-0 flex-1 flex-col">
          <div className="flex items-center justify-between border-b border-slate-100 px-5 py-3.5 md:px-7">
            <div>
              <h2 className="text-base font-bold text-slate-900">
                {step === "amount" && "Add money"}
                {step === "pay" && "Choose how to pay"}
                {step === "proof" && "Upload payment proof"}
                {step === "done" && "Payment submitted"}
              </h2>
              <p className="text-xs text-slate-500">
                Step {Math.min(stepIndex + 1, STEPS.length)} of {STEPS.length}
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              disabled={loading}
              aria-label="Close"
              className="flex h-9 w-9 items-center justify-center rounded-full bg-slate-100 text-xl leading-none text-slate-600 transition hover:bg-slate-200 disabled:opacity-50"
            >
              ×
            </button>
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto px-5 py-5 md:px-7">
            {/* ---------------- STEP 1 : AMOUNT ---------------- */}
            {step === "amount" && (
              <div className="gk-up space-y-5">
                <div>
                  <label htmlFor="pay-amount" className="mb-2 block text-sm font-semibold text-slate-700">
                    Enter amount
                  </label>
                  <div className="relative">
                    <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-2xl font-bold text-slate-400">
                      ₹
                    </span>
                    <input
                      id="pay-amount"
                      type="number"
                      inputMode="decimal"
                      min={MIN_AMOUNT}
                      max={MAX_AMOUNT}
                      placeholder="0"
                      value={amount}
                      autoFocus
                      onChange={(e) => setAmount(e.target.value)}
                      onKeyDown={(e) => e.key === "Enter" && goPay()}
                      className="w-full rounded-2xl border border-slate-300 py-4 pl-11 pr-4 text-3xl font-bold text-slate-900 outline-none transition focus:border-indigo-500 focus:ring-4 focus:ring-indigo-100"
                    />
                  </div>
                  <div className="mt-3 flex flex-wrap gap-2">
                    {QUICK_AMOUNTS.map((v) => (
                      <button
                        key={v}
                        type="button"
                        onClick={() => setAmount(String(v))}
                        className={`rounded-full border px-4 py-1.5 text-sm font-bold transition ${
                          String(amount) === String(v)
                            ? "border-indigo-600 bg-indigo-600 text-white"
                            : "border-slate-200 bg-white text-slate-600 hover:border-indigo-300 hover:text-indigo-600"
                        }`}
                      >
                        ₹{formatINR(v)}
                      </button>
                    ))}
                  </div>
                </div>

                <PrimaryButton onClick={goPay} disabled={!validAmt}>
                  Continue to pay {validAmt && <>₹{formatINR(amt)}</>}
                </PrimaryButton>

                <button
                  type="button"
                  onClick={() => (validAmt ? setStep("proof") : toast.error("Enter the amount you paid"))}
                  className="w-full text-center text-sm font-medium text-slate-500 hover:text-slate-700 hover:underline"
                >
                  I have already paid — upload screenshot
                </button>
              </div>
            )}

            {/* ---------------- STEP 2 : PAY ---------------- */}
            {step === "pay" && (
              <div className="gk-up space-y-5">
                <div className="flex items-center justify-between rounded-xl bg-slate-50 px-4 py-3 ring-1 ring-slate-200">
                  <div>
                    <p className="text-xs text-slate-500">Paying to</p>
                    <p className="text-sm font-bold text-slate-900">{BRAND_NAME}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setStep("amount")}
                    className="text-xs font-semibold text-indigo-600 hover:underline"
                  >
                    Change amount
                  </button>
                </div>

                {/* tabs */}
                <div className="grid grid-cols-2 rounded-xl bg-slate-100 p-1 text-sm font-semibold">
                  {[
                    { k: "apps", l: "UPI apps" },
                    { k: "qr", l: "Scan QR" },
                  ].map((t) => (
                    <button
                      key={t.k}
                      type="button"
                      onClick={() => setTab(t.k)}
                      className={`rounded-lg py-2 transition ${
                        tab === t.k ? "bg-white text-indigo-700 shadow-sm" : "text-slate-500 hover:text-slate-700"
                      }`}
                    >
                      {t.l}
                    </button>
                  ))}
                </div>

                {/* UPI apps */}
                {tab === "apps" && (
                  <div className="space-y-2.5">
                    {platform === "desktop" && (
                      <p className="rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-700 ring-1 ring-amber-100">
                        You are on a laptop. UPI apps open only on phones, so please use the Scan QR tab.
                      </p>
                    )}
                    {APPS.map((app) => (
                      <button
                        key={app.id}
                        type="button"
                        onClick={() => openApp(app)}
                        className="group flex w-full items-center gap-3 rounded-2xl border border-slate-200 bg-white p-3 text-left transition hover:border-indigo-300 hover:shadow-md active:scale-[0.99]"
                      >
                        <span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-sm font-extrabold ${app.tone}`}>
                          {app.badge}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block text-sm font-bold text-slate-900">{app.name}</span>
                          <span className="block truncate text-xs text-slate-500">{app.sub}</span>
                        </span>
                        <Icon.Chevron className="h-5 w-5 text-slate-300 transition group-hover:translate-x-0.5 group-hover:text-indigo-500" />
                      </button>
                    ))}
                  </div>
                )}

                {/* QR */}
                {tab === "qr" && (
                  <div className="flex flex-col items-center rounded-2xl border border-slate-200 bg-gradient-to-b from-slate-50 to-white p-5">
                    <div className="rounded-2xl bg-white p-3 shadow-sm ring-1 ring-slate-200">
                      {USE_STATIC_QR ? (
                        qrFailed ? (
                          <div className="flex h-48 w-48 items-center justify-center text-center text-xs text-slate-500">
                            QR unavailable. Please use the UPI ID below.
                          </div>
                        ) : (
                          <img
                            src={STATIC_QR_SRC}
                            alt={`${BRAND_NAME} UPI QR`}
                            className="h-48 w-48 object-contain"
                            onError={() => setQrFailed(true)}
                          />
                        )
                      ) : (
                        <QRCodeSVG value={buildQrValue(amt, ref)} size={192} level="M" />
                      )}
                    </div>
                    <p className="mt-3 text-sm font-semibold text-slate-800">Scan with any UPI app</p>
                    <p className="text-xs text-slate-500">
                      {USE_STATIC_QR ? "Enter the amount in your app" : `₹${formatINR(amt)} will be filled in automatically`}
                    </p>

                    <div className="mt-3 flex max-w-full items-center gap-2 rounded-full border border-slate-200 bg-white py-1.5 pl-4 pr-1.5 shadow-sm">
                      <span className="truncate text-sm font-bold text-slate-900">{UPI_ID}</span>
                      <button
                        type="button"
                        onClick={copyUpiId}
                        className="flex shrink-0 items-center gap-1 rounded-full bg-indigo-50 px-3 py-1 text-xs font-bold text-indigo-600 transition hover:bg-indigo-100"
                      >
                        <Icon.Copy className="h-3.5 w-3.5" /> Copy
                      </button>
                    </div>
                  </div>
                )}

                <div className="space-y-2">
                  <PrimaryButton onClick={() => setStep("proof")}>I have completed the payment</PrimaryButton>
                  <p className="text-center text-xs text-slate-400">
                    After paying, take a screenshot and upload it in the next step.
                  </p>
                </div>
              </div>
            )}

            {/* ---------------- STEP 3 : PROOF ---------------- */}
            {step === "proof" && (
              <form onSubmit={handleUpload} className="gk-up space-y-5">
                <div className="flex items-center justify-between rounded-xl bg-indigo-50 px-4 py-3 ring-1 ring-indigo-100">
                  <div>
                    <p className="text-xs text-indigo-600">Amount paid</p>
                    <p className="text-lg font-extrabold text-indigo-900">₹{validAmt ? formatINR(amt) : "—"}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setStep("amount")}
                    className="text-xs font-semibold text-indigo-600 hover:underline"
                  >
                    Edit
                  </button>
                </div>

                <div>
                  <p className="mb-2 text-sm font-semibold text-slate-700">Payment screenshot</p>

                  {!file ? (
                    <label
                      htmlFor="pay-file"
                      onDragOver={(e) => {
                        e.preventDefault();
                        setDragOver(true);
                      }}
                      onDragLeave={() => setDragOver(false)}
                      onDrop={handleDrop}
                      className={`flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed px-4 py-9 text-center transition ${
                        dragOver
                          ? "border-indigo-500 bg-indigo-50"
                          : "border-slate-300 bg-slate-50 hover:border-indigo-400 hover:bg-indigo-50/50"
                      }`}
                    >
                      <span className="mb-2 flex h-12 w-12 items-center justify-center rounded-full bg-white text-indigo-600 shadow-sm ring-1 ring-slate-200">
                        <Icon.Upload className="h-6 w-6" />
                      </span>
                      <span className="text-sm font-semibold text-slate-800">Tap to choose screenshot</span>
                      <span className="mt-0.5 text-xs text-slate-500">or drag and drop · PNG, JPG up to {MAX_FILE_MB} MB</span>
                      <input
                        id="pay-file"
                        type="file"
                        accept="image/*"
                        onChange={(e) => {
                          acceptFile(e.target.files?.[0]);
                          e.target.value = "";
                        }}
                        className="sr-only"
                      />
                    </label>
                  ) : (
                    <div className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-white p-3 shadow-sm">
                      {preview && (
                        <img src={preview} alt="Screenshot preview" className="h-20 w-16 shrink-0 rounded-lg object-cover ring-1 ring-slate-200" />
                      )}
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold text-slate-900">{file.name}</p>
                        <p className="text-xs text-slate-500">{(file.size / 1024).toFixed(0)} KB</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setFile(null)}
                        disabled={loading}
                        className="rounded-full bg-rose-50 px-3 py-1.5 text-xs font-bold text-rose-600 transition hover:bg-rose-100 disabled:opacity-50"
                      >
                        Remove
                      </button>
                    </div>
                  )}
                </div>

                <div className="space-y-2">
                  <button
                    type="submit"
                    disabled={loading || !file}
                    className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 py-3.5 text-[15px] font-semibold text-white shadow-lg shadow-indigo-600/25 transition hover:from-indigo-700 hover:to-violet-700 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {loading ? (
                      <>
                        <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" />
                        Uploading…
                      </>
                    ) : (
                      "Submit payment proof"
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => setStep("pay")}
                    disabled={loading}
                    className="w-full py-1.5 text-sm font-medium text-slate-500 hover:text-slate-700 hover:underline disabled:opacity-50"
                  >
                    ← Back to payment
                  </button>
                </div>
              </form>
            )}

            {/* ---------------- STEP 4 : DONE ---------------- */}
            {step === "done" && (
              <div className="flex flex-col items-center py-4 text-center">
                <div className="gk-pop flex h-20 w-20 items-center justify-center rounded-full bg-emerald-100">
                  <svg viewBox="0 0 24 24" className="h-11 w-11 text-emerald-600" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                    <path className="gk-draw" d="M5 12.5l4.5 4.5L19 7.5" />
                  </svg>
                </div>
                <h3 className="gk-up mt-5 text-xl font-extrabold text-slate-900" style={{ animationDelay: ".5s" }}>
                  Payment submitted
                </h3>
                <p className="gk-up mt-1 max-w-xs text-sm text-slate-500" style={{ animationDelay: ".6s" }}>
                  We will confirm your payment once it is verified. Your balance updates after confirmation.
                </p>

                <div className="gk-up mt-5 w-full max-w-xs divide-y divide-slate-100 rounded-2xl border border-slate-200 bg-slate-50 text-sm" style={{ animationDelay: ".7s" }}>
                  <div className="flex items-center justify-between px-4 py-2.5">
                    <span className="text-slate-500">Amount</span>
                    <span className="font-bold text-slate-900">₹{formatINR(amt)}</span>
                  </div>
                  <div className="flex items-center justify-between px-4 py-2.5">
                    <span className="text-slate-500">Reference</span>
                    <span className="font-mono font-semibold text-slate-900">{ref}</span>
                  </div>
                  <div className="flex items-center justify-between px-4 py-2.5">
                    <span className="text-slate-500">Status</span>
                    <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-bold text-amber-700">
                      Pending verification
                    </span>
                  </div>
                </div>

                <div className="mt-6 w-full max-w-xs">
                  <PrimaryButton onClick={onClose}>Done</PrimaryButton>
                </div>
              </div>
            )}
          </div>

          <div className="flex items-center justify-center gap-1.5 border-t border-slate-100 px-5 py-2.5 text-[11px] text-slate-400">
            <Icon.Lock className="h-3 w-3" /> Payments are verified by {BRAND_NAME} before balance is added
          </div>
        </section>
      </div>
    </div>
  );
}
