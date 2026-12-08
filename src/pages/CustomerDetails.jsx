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

/* each row: coloured gradient icon + colour-matched label pill */
function Row({ icon: Icon, label, iconTone, labelTone, children }) {
  return (
    <li className="group flex items-center justify-between gap-4 px-5 py-4 transition-colors duration-200 hover:bg-slate-50 sm:px-6">
      <div className="flex min-w-0 items-center gap-3.5">
        <span
          className={`flex h-12 w-12 flex-none items-center justify-center rounded-2xl text-lg text-white shadow-lg transition-transform duration-200 group-hover:-rotate-6 group-hover:scale-110 ${iconTone}`}
        >
          <Icon />
        </span>
        <span className={`rounded-full px-3 py-1 text-[11px] font-extrabold uppercase tracking-wider ${labelTone}`}>
          {label}
        </span>
      </div>
      <div className="min-w-0 text-right">{children}</div>
    </li>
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
      <div className="min-h-[calc(100vh-4rem)] bg-gradient-to-b from-emerald-600 via-emerald-500 to-teal-600">
        <div className="mx-auto max-w-3xl space-y-5 p-4 sm:p-6">
          <div className="h-8 w-40 animate-pulse rounded-lg bg-white/25" />
          <div className="h-60 animate-pulse rounded-[2rem] bg-white/20" />
          <div className="h-64 animate-pulse rounded-3xl bg-white/20" />
        </div>
      </div>
    );
  }

  const balance = Number(customer.currentBalance || 0);
  const lowBalance = balance < MIN_BALANCE;
  const pct = Math.max(0, Math.min(100, Math.round((balance / MIN_BALANCE) * 100)));
  const last = payments[0];
  const status = last?.status;

  return (
    <div className="relative min-h-[calc(100vh-4rem)] overflow-hidden bg-gradient-to-b from-emerald-600 via-emerald-500 to-teal-600">
      {/* page background decoration */}
      <span className="pointer-events-none absolute -left-24 top-10 h-72 w-72 rounded-full bg-lime-300/20 blur-3xl" />
      <span className="pointer-events-none absolute -right-24 top-96 h-80 w-80 rounded-full bg-teal-200/20 blur-3xl" />
      <span className="pointer-events-none absolute inset-0 opacity-50 [background-image:radial-gradient(circle_at_1px_1px,rgba(255,255,255,0.18)_1px,transparent_0)] [background-size:22px_22px]" />

      <div className="relative mx-auto max-w-3xl space-y-6 px-4 py-6 sm:px-6 sm:py-10">
        {/* ============ TITLE ============ */}
        <header className="flex items-center gap-3">
          <span className="flex h-12 w-12 flex-none items-center justify-center rounded-2xl bg-white/20 text-xl text-white ring-1 ring-white/30 backdrop-blur">
            <FaWallet />
          </span>
          <div>
            <h1 className="text-2xl font-extrabold tracking-tight text-white sm:text-3xl">My Wallet</h1>
            <p className="text-sm font-medium text-emerald-50/90">Your balance and payment status.</p>
          </div>
        </header>

        {/* ============ BALANCE CARD (dark green so it pops on green bg) ============ */}
        <section className="relative overflow-hidden rounded-[2rem] bg-gradient-to-br from-emerald-900 via-green-900 to-teal-950 p-6 text-white shadow-2xl shadow-emerald-950/40 ring-1 ring-white/10 sm:p-8">
          <span className="pointer-events-none absolute -right-16 -top-20 h-64 w-64 rounded-full bg-emerald-400/15" />
          <span className="pointer-events-none absolute right-10 top-24 h-24 w-24 rounded-full bg-lime-300/10" />
          <span className="pointer-events-none absolute -bottom-24 -left-10 h-56 w-56 rounded-full bg-lime-400/20 blur-3xl" />
          <span className="pointer-events-none absolute inset-0 opacity-60 [background-image:radial-gradient(circle_at_1px_1px,rgba(255,255,255,0.10)_1px,transparent_0)] [background-size:20px_20px]" />

          <div className="relative z-10">
            <div className="flex items-start justify-between gap-4">
              <div className="min-w-0">
                <p className="text-sm font-semibold text-emerald-100/80">Current balance</p>
                <p className="mt-1 truncate text-4xl font-extrabold tabular-nums tracking-tight sm:text-5xl">
                  {formatINR(balance)}
                </p>
              </div>
              <span className="flex h-12 w-12 flex-none items-center justify-center rounded-2xl bg-gradient-to-br from-lime-300 to-emerald-400 text-xl text-emerald-950 shadow-lg shadow-lime-400/30">
                <FaWallet />
              </span>
            </div>

            <span
              className={`mt-4 inline-flex items-center gap-2 rounded-full px-3.5 py-1.5 text-xs font-bold ${
                lowBalance
                  ? "bg-rose-500 text-white shadow-lg shadow-rose-900/30"
                  : "bg-lime-300/15 text-lime-200 ring-1 ring-lime-300/30"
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

            <div className="mt-6 rounded-2xl bg-white/5 p-4 ring-1 ring-white/10 backdrop-blur-sm">
              <div className="flex items-center justify-between text-xs font-semibold text-emerald-100">
                <span>Minimum balance {formatINR(MIN_BALANCE)}</span>
                <span className="tabular-nums">{pct}%</span>
              </div>
              <div className="mt-2 h-2.5 overflow-hidden rounded-full bg-white/15">
                <div
                  className={`h-full rounded-full transition-all duration-700 ease-out ${
                    lowBalance
                      ? "bg-gradient-to-r from-rose-400 to-orange-300"
                      : "bg-gradient-to-r from-lime-300 to-emerald-300"
                  }`}
                  style={{ width: `${pct}%` }}
                />
              </div>
            </div>

            <button
              onClick={() => setShowModal(true)}
              className="mt-6 inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-lime-300 to-emerald-300 px-6 py-3.5 text-sm font-extrabold text-emerald-950 shadow-xl shadow-lime-400/20 transition duration-200 hover:-translate-y-0.5 hover:shadow-2xl hover:shadow-lime-400/30 active:translate-y-0 active:scale-95 sm:w-auto"
            >
              <span className="flex h-6 w-6 items-center justify-center rounded-full bg-emerald-900 text-[10px] text-lime-300">
                <FaPlus />
              </span>
              Add Payment
            </button>
          </div>
        </section>

        {lowBalance && (
          <div className="flex items-start gap-3 rounded-2xl border border-rose-200 bg-white px-5 py-4 text-rose-700 shadow-xl shadow-emerald-950/15">
            <span className="flex h-10 w-10 flex-none items-center justify-center rounded-xl bg-gradient-to-br from-rose-400 to-red-500 text-white shadow-md shadow-rose-500/30">
              <FaExclamationTriangle />
            </span>
            <p className="text-sm font-semibold leading-relaxed">
              Your balance is below {formatINR(MIN_BALANCE)}. Please add a payment soon to keep your orders running.
            </p>
          </div>
        )}

        {/* ============ ACCOUNT SUMMARY ============ */}
        <section className="overflow-hidden rounded-3xl bg-white shadow-2xl shadow-emerald-950/20 ring-1 ring-white/40">
          <header className="flex items-center justify-between border-b border-slate-100 px-5 py-4 sm:px-6">
            <h2 className="text-sm font-extrabold uppercase tracking-wider text-slate-700">Account summary</h2>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-100 px-2.5 py-1 text-[11px] font-bold text-emerald-700">
              <FaShieldAlt className="text-[10px]" /> Secure
            </span>
          </header>

          <ul className="divide-y divide-slate-100">
            <Row
              icon={FaUser}
              label="Name"
              iconTone="bg-gradient-to-br from-sky-400 to-blue-600 shadow-sky-500/30"
              labelTone="bg-sky-50 text-sky-700"
            >
              <p className="truncate text-base font-bold text-slate-900">{customer.name}</p>
            </Row>

            <Row
              icon={FaCreditCard}
              label="Total payments"
              iconTone="bg-gradient-to-br from-violet-400 to-purple-600 shadow-violet-500/30"
              labelTone="bg-violet-50 text-violet-700"
            >
              <p className="text-base font-extrabold tabular-nums text-slate-900">
                {formatINR(customer.totalPaymentsReceived)}
              </p>
            </Row>

            <Row
              icon={FaCheckCircle}
              label="Payment status"
              iconTone="bg-gradient-to-br from-amber-400 to-orange-500 shadow-amber-500/30"
              labelTone="bg-amber-50 text-amber-700"
            >
              {status ? (
                <>
                  <span
                    className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold capitalize ${
                      STATUS_STYLE[status] || "bg-slate-100 text-slate-700 ring-1 ring-slate-200"
                    }`}
                  >
                    <span className={`h-1.5 w-1.5 rounded-full ${STATUS_DOT[status] || "bg-slate-400"}`} />
                    {status}
                  </span>
                  {(last?.amount || last?.createdAt) && (
                    <p className="mt-1 text-xs font-medium text-slate-400">
                      {last?.amount ? formatINR(last.amount) : ""}
                      {last?.amount && last?.createdAt ? " · " : ""}
                      {formatDate(last?.createdAt)}
                    </p>
                  )}
                </>
              ) : (
                <p className="text-base font-bold text-slate-400">—</p>
              )}
            </Row>
          </ul>
        </section>
      </div>

      {showModal && <PaymentModal onClose={() => setShowModal(false)} onSuccess={afterPayment} />}
    </div>
  );
}
