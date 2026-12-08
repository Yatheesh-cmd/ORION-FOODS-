import { useCallback, useEffect, useState } from "react";
import { toast } from "react-toastify";
import {
  FaPlus,
  FaUser,
  FaCreditCard,
  FaWallet,
  FaCheckCircle,
  FaExclamationTriangle,
  FaShieldAlt,
  FaHistory,
  FaReceipt,
} from "react-icons/fa";
import API from "../services/api";
import PaymentModal from "../components/PaymentModal";
import { MIN_BALANCE, formatINR } from "../assets/utils/pricing";

const STATUS_STYLE = {
  confirmed: "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200",
  rejected: "bg-red-50 text-red-700 ring-1 ring-red-200",
  processing: "bg-amber-50 text-amber-800 ring-1 ring-amber-200",
  pending: "bg-amber-50 text-amber-800 ring-1 ring-amber-200",
};

const STATUS_DOT = {
  confirmed: "bg-emerald-500",
  rejected: "bg-red-500",
  processing: "bg-amber-500",
  pending: "bg-amber-500",
};

const formatDate = (value) => {
  if (!value) return "";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
};

function StatusPill({ status }) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold capitalize ${
        STATUS_STYLE[status] || "bg-slate-100 text-slate-700 ring-1 ring-slate-200"
      }`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${STATUS_DOT[status] || "bg-slate-400"}`} />
      {status}
    </span>
  );
}

/* circular progress towards the minimum balance */
function Ring({ pct, low }) {
  const r = 42;
  const c = 2 * Math.PI * r;
  return (
    <div className="relative h-24 w-24 flex-none sm:h-28 sm:w-28">
      <svg viewBox="0 0 100 100" className="h-full w-full -rotate-90">
        <circle cx="50" cy="50" r={r} fill="none" strokeWidth="9" className="stroke-white/15" />
        <circle
          cx="50"
          cy="50"
          r={r}
          fill="none"
          strokeWidth="9"
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c - (c * pct) / 100}
          className={`transition-all duration-1000 ease-out ${low ? "stroke-rose-300" : "stroke-lime-300"}`}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="text-xl font-extrabold tabular-nums leading-none sm:text-2xl">{pct}%</span>
        <span className="mt-1 text-[10px] font-medium text-emerald-100/80">of minimum</span>
      </div>
    </div>
  );
}

/* small tile used in the stats grid */
function Stat({ icon: Icon, tone, label, children }) {
  return (
    <div className="rounded-3xl border border-slate-200/70 bg-white p-4 shadow-sm sm:p-5">
      <span className={`flex h-10 w-10 items-center justify-center rounded-xl text-base ${tone}`}>
        <Icon />
      </span>
      <p className="mt-3 text-xs font-semibold text-slate-500">{label}</p>
      <div className="mt-1">{children}</div>
    </div>
  );
}

export default function CustomerDetails() {
  const [customer, setCustomer] = useState(null);
  const [payments, setPayments] = useState([]);
  const [showModal, setShowModal] = useState(false);

  const load = useCallback(async () => {
    try {
      const [c, p] = await Promise.all([API.get("/customers/me"), API.get("/payments/my")]);
      setCustomer(c.data);
      setPayments(Array.isArray(p.data) ? p.data : []);
    } catch (err) {
      toast.error(err?.response?.data?.message || "Couldn't load your wallet");
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const afterPayment = async () => {
    await load();
    window.dispatchEvent(new Event("balance:refresh"));
  };

  if (!customer) {
    return (
      <div className="min-h-[calc(100vh-4rem)] bg-[#f3f7f5]">
        <div className="mx-auto max-w-3xl space-y-5 p-4 sm:p-6">
          <div className="h-8 w-40 animate-pulse rounded-lg bg-slate-200" />
          <div className="h-64 animate-pulse rounded-[2rem] bg-slate-200" />
          <div className="grid grid-cols-2 gap-4">
            <div className="h-32 animate-pulse rounded-3xl bg-slate-200/70" />
            <div className="h-32 animate-pulse rounded-3xl bg-slate-200/70" />
          </div>
          <div className="h-56 animate-pulse rounded-3xl bg-slate-200/60" />
        </div>
      </div>
    );
  }

  const balance = Number(customer.currentBalance || 0);
  const lowBalance = balance < MIN_BALANCE;
  const pct = Math.max(0, Math.min(100, Math.round((balance / MIN_BALANCE) * 100)));
  const last = payments[0];
  const status = last?.status;
  const recent = payments.slice(0, 5);

  return (
    <div className="min-h-[calc(100vh-4rem)] bg-[#f3f7f5]">
      <div className="mx-auto max-w-3xl space-y-5 px-4 py-6 sm:space-y-6 sm:px-6 sm:py-10">
        {/* ============ TITLE ============ */}
        <header>
          <h1 className="text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">My Wallet</h1>
          <p className="mt-1 text-sm text-slate-500">Your balance, payments and account in one place.</p>
        </header>

        {/* ============ BALANCE CARD ============ */}
        <section className="relative overflow-hidden rounded-[2rem] bg-gradient-to-br from-[#064e3b] via-[#065f46] to-[#047857] p-6 text-white shadow-2xl shadow-emerald-900/30 sm:p-8">
          {/* soft light blobs + fine grid */}
          <span className="pointer-events-none absolute -right-20 -top-24 h-72 w-72 rounded-full bg-emerald-300/20 blur-3xl" />
          <span className="pointer-events-none absolute -bottom-28 -left-16 h-64 w-64 rounded-full bg-lime-300/15 blur-3xl" />
          <span className="pointer-events-none absolute inset-0 opacity-50 [background-image:linear-gradient(rgba(255,255,255,0.06)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.06)_1px,transparent_1px)] [background-size:32px_32px] [mask-image:radial-gradient(ellipse_at_top_right,black,transparent_70%)]" />

          <div className="relative z-10">
            {/* top row: brand + status */}
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/15 text-base ring-1 ring-white/25 backdrop-blur">
                  <FaWallet />
                </span>
                <span className="text-sm font-bold tracking-wide text-emerald-50">ORION Wallet</span>
              </div>

              <span
                className={`inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-xs font-bold backdrop-blur ${
                  lowBalance
                    ? "bg-rose-500 text-white shadow-lg shadow-rose-900/30"
                    : "bg-white/15 text-white ring-1 ring-white/25"
                }`}
              >
                <span className="relative flex h-2 w-2">
                  <span
                    className={`absolute inline-flex h-full w-full animate-ping rounded-full opacity-75 ${
                      lowBalance ? "bg-white" : "bg-lime-300"
                    }`}
                  />
                  <span
                    className={`relative inline-flex h-2 w-2 rounded-full ${lowBalance ? "bg-white" : "bg-lime-300"}`}
                  />
                </span>
                {lowBalance ? "Low balance" : "Balance healthy"}
              </span>
            </div>

            {/* balance + ring */}
            <div className="mt-7 flex items-center justify-between gap-4">
              <div className="min-w-0">
                <p className="text-sm font-medium text-emerald-100/90">Available balance</p>
                <p className="mt-1 truncate text-4xl font-extrabold tabular-nums tracking-tight sm:text-5xl">
                  {formatINR(balance)}
                </p>
                <p className="mt-2 text-xs text-emerald-100/75">Minimum balance {formatINR(MIN_BALANCE)}</p>
              </div>
              <Ring pct={pct} low={lowBalance} />
            </div>

            {/* bottom row: holder + button */}
            <div className="mt-7 flex flex-col gap-4 border-t border-white/15 pt-5 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0">
                <p className="text-[11px] font-medium text-emerald-100/70">Account holder</p>
                <p className="truncate text-base font-bold">{customer.name}</p>
              </div>

              <button
                onClick={() => setShowModal(true)}
                className="inline-flex w-full items-center justify-center gap-2.5 rounded-2xl bg-white px-6 py-3.5 text-sm font-extrabold text-emerald-800 shadow-xl shadow-emerald-950/30 transition duration-200 hover:-translate-y-0.5 hover:bg-lime-50 active:translate-y-0 active:scale-95 focus:outline-none focus-visible:ring-4 focus-visible:ring-lime-300/60 sm:w-auto"
              >
                <span className="flex h-6 w-6 items-center justify-center rounded-full bg-emerald-600 text-[10px] text-white">
                  <FaPlus />
                </span>
                Add Payment
              </button>
            </div>
          </div>
        </section>

        {/* ============ LOW BALANCE ALERT ============ */}
        {lowBalance && (
          <div className="flex items-start gap-3 rounded-2xl border border-rose-200 bg-rose-50 px-5 py-4 text-rose-700">
            <span className="flex h-10 w-10 flex-none items-center justify-center rounded-xl bg-rose-500 text-white shadow-md shadow-rose-500/30">
              <FaExclamationTriangle />
            </span>
            <p className="text-sm font-semibold leading-relaxed">
              Your balance is below {formatINR(MIN_BALANCE)}. Please add a payment soon to keep your orders running.
            </p>
          </div>
        )}

        {/* ============ STATS ============ */}
        <section className="grid grid-cols-2 gap-4">
          <Stat icon={FaCreditCard} tone="bg-violet-50 text-violet-600" label="Total payments">
            <p className="truncate text-lg font-extrabold tabular-nums text-slate-900 sm:text-xl">
              {formatINR(customer.totalPaymentsReceived)}
            </p>
          </Stat>

          <Stat icon={FaCheckCircle} tone="bg-amber-50 text-amber-600" label="Last payment">
            {status ? (
              <div className="space-y-1.5">
                <StatusPill status={status} />
                {(last?.amount || last?.createdAt) && (
                  <p className="text-xs font-medium text-slate-400">
                    {last?.amount ? formatINR(last.amount) : ""}
                    {last?.amount && last?.createdAt ? " · " : ""}
                    {formatDate(last?.createdAt)}
                  </p>
                )}
              </div>
            ) : (
              <p className="text-lg font-bold text-slate-300">No payments yet</p>
            )}
          </Stat>
        </section>

        {/* ============ RECENT PAYMENTS ============ */}
        <section className="overflow-hidden rounded-3xl border border-slate-200/70 bg-white shadow-sm">
          <header className="flex items-center justify-between border-b border-slate-100 px-5 py-4 sm:px-6">
            <h2 className="flex items-center gap-2 text-base font-extrabold text-slate-900">
              <FaHistory className="text-sm text-emerald-600" /> Recent payments
            </h2>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-bold text-emerald-700 ring-1 ring-emerald-100">
              <FaShieldAlt className="text-[10px]" /> Secure
            </span>
          </header>

          {recent.length === 0 ? (
            <div className="flex flex-col items-center px-6 py-10 text-center">
              <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-50 text-xl text-emerald-600">
                <FaReceipt />
              </span>
              <p className="mt-3 text-sm font-bold text-slate-800">No payments yet</p>
              <p className="mt-1 text-xs text-slate-500">Add your first payment to start ordering.</p>
            </div>
          ) : (
            <ul className="divide-y divide-slate-100">
              {recent.map((p, i) => (
                <li
                  key={p._id || i}
                  className="flex items-center justify-between gap-4 px-5 py-4 transition-colors hover:bg-slate-50 sm:px-6"
                >
                  <div className="flex min-w-0 items-center gap-3.5">
                    <span className="flex h-11 w-11 flex-none items-center justify-center rounded-2xl bg-gradient-to-br from-emerald-400 to-teal-600 text-base text-white shadow-md shadow-emerald-500/25">
                      <FaCreditCard />
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-extrabold tabular-nums text-slate-900">
                        {p.amount ? formatINR(p.amount) : "Payment"}
                      </p>
                      <p className="text-xs font-medium text-slate-400">{formatDate(p.createdAt) || "—"}</p>
                    </div>
                  </div>
                  {p.status && <StatusPill status={p.status} />}
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* ============ ACCOUNT ============ */}
        <section className="flex items-center gap-4 rounded-3xl border border-slate-200/70 bg-white px-5 py-4 shadow-sm sm:px-6">
          <span className="flex h-12 w-12 flex-none items-center justify-center rounded-2xl bg-sky-50 text-lg text-sky-600">
            <FaUser />
          </span>
          <div className="min-w-0">
            <p className="text-xs font-semibold text-slate-500">Name</p>
            <p className="truncate text-base font-bold text-slate-900">{customer.name}</p>
          </div>
        </section>
      </div>

      {showModal && <PaymentModal onClose={() => setShowModal(false)} onSuccess={afterPayment} />}
    </div>
  );
}
