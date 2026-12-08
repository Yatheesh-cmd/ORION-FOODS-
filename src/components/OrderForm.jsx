import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "react-toastify";
import API from "../services/api";
import { PRICE, formatINR, normalCost } from "../assets/utils/pricing";
import { pincodeMessage, hasLocation } from "../assets/utils/delivery";
import { useBackClose } from "../assets/utils/backClose";
import { useCustomerDelivery } from "../components/DeliveryLocation";
import MealLocationPicker from "../components/MealLocationPicker";
import {
  ExtraPicker,
  MotionStyles,
  useExtraItems,
  buildExtras,
  snapshotsOf,
  qtyOf,
} from "../components/Extras";
import {
  MEAL_KEYS,
  MEAL_LABEL,
  addDays,
  todayIST,
  isMealOpen,
  closedMessage,
  dateKey,
  openUntil,
  useNow,
} from "../assets/utils/cutoff";

/* Day prices (keep in sync with the backend). */
const FULL_DAY_COMBO = 200;
const TWO_MEAL_COMBO = 145;

const dayBreakdown = (b, l, d) => {
  const sets = Math.min(b, l, d);
  const rest = { breakfast: b - sets, lunch: l - sets, dinner: d - sets };
  let total = sets * FULL_DAY_COMBO;
  let pairs = 0;

  const kinds = Object.keys(rest).filter((k) => rest[k] > 0);
  if (kinds.length === 2) {
    const [m1, m2] = kinds;
    pairs = Math.min(rest[m1], rest[m2]);
    total += pairs * Math.min(TWO_MEAL_COMBO, PRICE[m1] + PRICE[m2]);
    rest[m1] -= pairs;
    rest[m2] -= pairs;
  }

  total += normalCost(rest.breakfast, rest.lunch, rest.dinner);
  return { total, sets, pairs };
};

const MEALS = [
  { key: "breakfast", icon: "🍳", tile: "from-amber-200 to-orange-300", ring: "ring-orange-300", glow: "shadow-orange-500/15" },
  { key: "lunch", icon: "🍛", tile: "from-green-200 to-emerald-300", ring: "ring-emerald-300", glow: "shadow-emerald-500/15" },
  { key: "dinner", icon: "🍽️", tile: "from-indigo-200 to-purple-300", ring: "ring-purple-300", glow: "shadow-purple-500/15" },
];

const COMBOS = [
  { label: "Breakfast + Lunch", short: "B + L", meals: ["breakfast", "lunch"] },
  { label: "Breakfast + Dinner", short: "B + D", meals: ["breakfast", "dinner"] },
  { label: "Breakfast + Lunch + Dinner", short: "Full day", meals: ["breakfast", "lunch", "dinner"] },
];

const STEP_LABEL = { meals: "Meals", extras: "Extras", delivery: "Delivery" };

const emptyLocs = () => ({ breakfast: null, lunch: null, dinner: null });

const defaultDate = () => {
  const tomorrow = addDays(todayIST(), 1);
  return isMealOpen(tomorrow, "dinner") ? tomorrow : addDays(tomorrow, 1);
};

/* number that counts smoothly up or down to its target */
function useCountUp(target, ms = 450) {
  const [value, setValue] = useState(target);
  const from = useRef(target);

  useEffect(() => {
    const start = from.current;
    if (start === target) return undefined;
    const reduce =
      typeof window !== "undefined" &&
      window.matchMedia &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduce) {
      from.current = target;
      setValue(target);
      return undefined;
    }
    let raf;
    const t0 = performance.now();
    const tick = (t) => {
      const p = Math.min(1, (t - t0) / ms);
      const eased = 1 - Math.pow(1 - p, 3);
      const v = Math.round(start + (target - start) * eased);
      from.current = v;
      setValue(v);
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, ms]);

  return value;
}

/* numbered step indicator with a line that fills as you move on */
function Stepper({ steps, index }) {
  return (
    <div className="mt-3 flex items-center" aria-label={`Step ${index + 1} of ${steps.length}`}>
      {steps.map((s, i) => {
        const done = i < index;
        const current = i === index;
        return (
          <Fragment key={s}>
            <div className="flex flex-none flex-col items-center gap-1">
              <span
                className={`flex h-7 w-7 items-center justify-center rounded-full text-xs font-extrabold transition-all duration-300 ${
                  done
                    ? "bg-white text-orange-600"
                    : current
                    ? "scale-110 bg-white text-orange-600 shadow-lg shadow-orange-900/30 ring-4 ring-white/30"
                    : "bg-white/20 text-white/80"
                }`}
              >
                {done ? (
                  <svg key="c" viewBox="0 0 24 24" className="of-check h-4 w-4" fill="none" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M20 6 9 17l-5-5" />
                  </svg>
                ) : (
                  i + 1
                )}
              </span>
              <span className={`text-[10px] font-bold uppercase tracking-wide transition-colors duration-300 ${i <= index ? "text-white" : "text-white/60"}`}>
                {STEP_LABEL[s]}
              </span>
            </div>
            {i < steps.length - 1 && (
              <div className="relative mx-2 mb-4 h-0.5 flex-1 overflow-hidden rounded-full bg-white/25">
                <div
                  className="absolute inset-y-0 left-0 rounded-full bg-white transition-all duration-500 ease-out"
                  style={{ width: i < index ? "100%" : "0%" }}
                />
              </div>
            )}
          </Fragment>
        );
      })}
    </div>
  );
}

export default function OrderForm({ customer, order, onClose, onSuccess }) {
  const editing = Boolean(order);
  const now = useNow();
  const delivery = useCustomerDelivery(true);
  const blocked = !editing && !delivery.loading && !delivery.deliverable;
  const original = editing
    ? { breakfast: order.breakfastCount, lunch: order.lunchCount, dinner: order.dinnerCount }
    : { breakfast: 0, lunch: 0, dinner: 0 };

  /* close with an exit animation */
  const [closing, setClosing] = useState(false);
  const closingRef = useRef(false);
  const requestClose = useCallback(() => {
    if (closingRef.current) return;
    closingRef.current = true;
    setClosing(true);
    setTimeout(onClose, 200);
  }, [onClose]);

  /* phone / browser BACK closes this form instead of leaving the page
     (when the map is open on top, back closes only the map) */
  useBackClose(true, requestClose);

  /* keep the page behind the form from scrolling */
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, []);

  const [date, setDate] = useState(editing ? dateKey(order.date) : defaultDate());
  const [counts, setCounts] = useState(original);
  const [loading, setLoading] = useState(false);
  const [booked, setBooked] = useState(() => new Set());
  const [step, setStep] = useState("meals");
  const [dir, setDir] = useState(null);
  const scrollRef = useRef(null);

  /* special extras (boiled egg, fish curry ...) */
  const { items: extraItems, loading: extrasLoading } = useExtraItems(true);
  const [extraQty, setExtraQty] = useState(() => qtyOf(order));
  const extraSnaps = useMemo(() => snapshotsOf(order), [order]);

  /* location mode + per-meal locations */
  const [locMode, setLocMode] = useState(() => {
    if (!editing || !order?.locations) return "same";
    const locs = order.locations;
    const vals = ["breakfast", "lunch", "dinner"]
      .map((k) => locs[k])
      .filter(hasLocation)
      .map((l) => `${l.lat},${l.lng}`);
    const unique = new Set(vals);
    return unique.size > 1 ? "different" : "same";
  });

  const [locations, setLocations] = useState(() => {
    if (editing && order?.locations) {
      return {
        breakfast: order.locations.breakfast || null,
        lunch: order.locations.lunch || null,
        dinner: order.locations.dinner || null,
      };
    }
    return emptyLocs();
  });

  /* seed from the profile location when nothing is chosen yet */
  useEffect(() => {
    if (editing) return;
    if (!hasLocation(delivery.location)) return;
    setLocations((prev) => {
      const hasAny = hasLocation(prev.breakfast) || hasLocation(prev.lunch) || hasLocation(prev.dinner);
      if (hasAny) return prev;
      const seed = { ...delivery.location };
      return { breakfast: seed, lunch: seed, dinner: seed };
    });
  }, [delivery.location, editing]);

  useEffect(() => {
    if (editing) return undefined;
    let alive = true;
    (async () => {
      try {
        const { data } = await API.get("/orders/my");
        if (!alive) return;
        const set = new Set((Array.isArray(data) ? data : []).map((o) => dateKey(o.date)));
        setBooked(set);
        setDate((current) => {
          let d = current;
          for (let i = 0; i < 60 && set.has(d); i += 1) d = addDays(d, 1);
          if (d !== current) {
            setCounts({ breakfast: 0, lunch: 0, dinner: 0 });
            setExtraQty({});
          }
          return d;
        });
      } catch {
        /* server still blocks duplicates */
      }
    })();
    return () => {
      alive = false;
    };
  }, [editing]);

  const dateTaken = !editing && booked.has(date);

  const open = (meal, d = date) => isMealOpen(d, meal, now);

  const activeMeals = useMemo(
    () => MEAL_KEYS.filter((k) => Number(counts[k] || 0) > 0),
    [counts]
  );

  /* the Extras step only appears when some extra can be chosen for the ordered meals */
  const hasExtras = useMemo(
    () =>
      activeMeals.some((meal) => extraItems.some((i) => i.active !== false && (i.meals || []).includes(meal))) ||
      Object.keys(extraSnaps).some((k) => activeMeals.includes(k.split(":")[0])),
    [activeMeals, extraItems, extraSnaps]
  );

  const steps = useMemo(() => ["meals", ...(hasExtras ? ["extras"] : []), "delivery"], [hasExtras]);
  const stepIndex = Math.max(0, steps.indexOf(step));
  const isLast = stepIndex === steps.length - 1;

  /* every step starts at the top */
  useEffect(() => {
    if (scrollRef.current) scrollRef.current.scrollTop = 0;
  }, [step]);

  const change = (meal, delta) => {
    if (!open(meal)) return toast.error(closedMessage(date, meal));
    setCounts((c) => ({ ...c, [meal]: Math.max(0, Math.min(20, c[meal] + delta)) }));
  };

  const changeExtra = (key, delta) => {
    const meal = key.split(":")[0];
    if (!open(meal)) return toast.error(closedMessage(date, meal));
    setExtraQty((q) => ({ ...q, [key]: Math.max(0, Math.min(20, (q[key] || 0) + delta)) }));
  };

  const pickCombo = (meals) => {
    const blockedMeal = meals.find((m) => !open(m));
    if (blockedMeal) return toast.error(closedMessage(date, blockedMeal));
    setCounts((c) => {
      const next = { ...c };
      MEAL_KEYS.forEach((k) => {
        if (open(k)) next[k] = meals.includes(k) ? 1 : 0;
      });
      return next;
    });
  };

  const changeDate = (value) => {
    setDate(value);
    setCounts((c) => {
      const next = { ...c };
      MEAL_KEYS.forEach((k) => {
        if (!isMealOpen(value, k, now)) next[k] = 0;
      });
      return next;
    });
  };

  /* The final location of each ordered meal:
     "same"      -> the one shared pin goes to every ordered meal
     "different" -> every ordered meal uses its own pin */
  const resolveLocations = () => {
    const out = emptyLocs();
    if (locMode === "same") {
      const base = activeMeals.map((m) => locations[m]).find(hasLocation) || null;
      activeMeals.forEach((m) => {
        out[m] = base;
      });
    } else {
      activeMeals.forEach((m) => {
        out[m] = hasLocation(locations[m]) ? locations[m] : null;
      });
    }
    return out;
  };

  const totalMeals = counts.breakfast + counts.lunch + counts.dinner;
  const { total: dayAmount, sets, pairs } = dayBreakdown(counts.breakfast, counts.lunch, counts.dinner);
  const { lines: extraLines, cost: extrasCost } = buildExtras({
    items: extraItems,
    snaps: extraSnaps,
    qty: extraQty,
    activeMeals,
  });
  const totalAmount = dayAmount + extrasCost;
  const shownTotal = useCountUp(totalAmount);
  const fullDay = sets >= 1;
  const twoMeal = pairs >= 1;
  const extra = totalAmount - (editing ? Number(order.totalCost || 0) : 0);

  /* checks for the first step, run before moving on */
  const validateMeals = () => {
    if (blocked) return toast.error(pincodeMessage(delivery.pincode)), false;
    if (!date) return toast.error("Please select a date"), false;
    if (dateTaken) {
      return toast.error("You already have an order on this date. Please edit that order instead."), false;
    }
    if (totalMeals === 0) return toast.error("Add at least one meal"), false;
    const touched = MEAL_KEYS.find((m) => counts[m] !== original[m] && !open(m));
    if (touched) return toast.error(closedMessage(date, touched)), false;
    return true;
  };

  const goNext = () => {
    if (step === "meals" && !validateMeals()) return;
    setDir("next");
    setStep(steps[Math.min(stepIndex + 1, steps.length - 1)]);
  };

  const goBack = () => {
    setDir("prev");
    setStep(steps[Math.max(stepIndex - 1, 0)]);
  };

  const handleSubmit = async () => {
    if (!validateMeals()) {
      setDir("prev");
      setStep("meals");
      return;
    }

    if (extra > 0 && Number(customer.currentBalance) - extra <= 0) {
      return toast.error("Not enough balance. Your balance must stay above ₹0. Please add a payment first.");
    }

    /* every ordered meal needs a delivery location */
    const finalLocations = resolveLocations();
    for (const meal of activeMeals) {
      if (!hasLocation(finalLocations[meal])) {
        return toast.error(`Please set a delivery location for ${MEAL_LABEL[meal]}`);
      }
    }

    const body = {
      date,
      breakfastCount: counts.breakfast,
      lunchCount: counts.lunch,
      dinnerCount: counts.dinner,
      locations: finalLocations,
      extras: extraLines,
    };

    try {
      setLoading(true);
      if (editing) await API.put(`/orders/${order._id}/mine`, body);
      else await API.post("/orders", body);
      toast.success(editing ? "Order updated" : "Order placed");
      if (onSuccess) await onSuccess();
      requestClose();
    } catch (err) {
      toast.error(err.response?.data?.message || "Could not save the order");
    } finally {
      setLoading(false);
    }
  };

  const nextDisabled = step === "meals" && (totalMeals === 0 || blocked || dateTaken);
  const stepAnim = dir === "next" ? "of-next" : dir === "prev" ? "of-prev" : "";

  const primaryBtn =
    "flex flex-[1.4] items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-orange-500 to-orange-600 py-3 text-sm font-bold text-white shadow-lg shadow-orange-500/30 transition active:scale-[.97] hover:from-orange-600 hover:to-orange-700 disabled:cursor-not-allowed disabled:opacity-50 disabled:shadow-none";
  const ghostBtn =
    "flex-1 rounded-xl border border-slate-200 bg-white py-3 text-sm font-bold text-slate-700 transition active:scale-[.97] hover:bg-slate-50 disabled:opacity-50";

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-4">
      <MotionStyles />

      {/* overlay */}
      <div
        aria-hidden="true"
        onClick={() => !loading && requestClose()}
        className={`of-overlay absolute inset-0 bg-slate-900/55 backdrop-blur-sm ${closing ? "of-out" : ""}`}
      />

      {/* sheet (mobile) / dialog (desktop) */}
      <div
        role="dialog"
        aria-modal="true"
        aria-label={editing ? "Edit order" : "Add new order"}
        className={`of-modal relative flex max-h-[94dvh] w-full max-w-md flex-col overflow-hidden rounded-t-3xl bg-white shadow-2xl sm:max-h-[calc(100dvh-2rem)] sm:rounded-3xl ${
          closing ? "of-out" : ""
        }`}
      >
        {/* header + stepper */}
        <div className="relative flex-none overflow-hidden bg-gradient-to-br from-orange-500 via-orange-500 to-orange-600 px-4 pb-3 pt-3 text-white">
          <span className="pointer-events-none absolute -right-8 -top-10 h-32 w-32 rounded-full bg-white/10" />
          <span className="pointer-events-none absolute -bottom-12 left-10 h-24 w-24 rounded-full bg-white/10" />
          <div className="relative flex items-center justify-between">
            <div className="min-w-0">
              <h2 className="text-lg font-extrabold leading-tight">{editing ? "Edit Order" : "New Order"}</h2>
              <p className="truncate text-xs text-orange-100">
                {editing ? `Service ${order.serviceId}` : "Choose meals, extras and delivery"}
              </p>
            </div>
            <button
              onClick={requestClose}
              disabled={loading}
              className="flex h-9 w-9 flex-none items-center justify-center rounded-full bg-white/20 text-xl leading-none transition hover:bg-white/30 active:scale-90 disabled:opacity-50"
              aria-label="Close"
            >
              ×
            </button>
          </div>
          <div className="relative">
            <Stepper steps={steps} index={stepIndex} />
          </div>
        </div>

        {/* step content */}
        <div
          ref={scrollRef}
          className="min-h-0 flex-1 overflow-y-auto overscroll-contain bg-slate-50/60 px-3.5 pb-3 pt-3"
        >
          <div key={step} className={`space-y-3 ${stepAnim}`}>
            {step === "meals" && (
              <>
                {/* date */}
                <div className="of-rise">
                  <label htmlFor="order-date" className="mb-1 block text-[11px] font-bold uppercase tracking-wide text-slate-500">
                    Order date
                  </label>
                  <input
                    id="order-date"
                    type="date"
                    value={date}
                    min={addDays(todayIST(), 1)}
                    disabled={editing}
                    onChange={(e) => changeDate(e.target.value)}
                    className={`w-full rounded-xl border bg-white px-3 py-2.5 text-sm font-bold text-slate-800 outline-none transition focus:ring-4 disabled:bg-slate-100 disabled:text-slate-500 ${
                      dateTaken
                        ? "border-red-400 focus:border-red-500 focus:ring-red-100"
                        : "border-slate-200 focus:border-orange-500 focus:ring-orange-100"
                    }`}
                  />
                  {dateTaken && (
                    <p className="mt-1 text-[11px] font-semibold leading-tight text-red-600">
                      You already have an order on this date. Edit that order instead, or choose another date.
                    </p>
                  )}
                </div>

                {/* pincode block only */}
                {blocked && (
                  <p className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-red-600">
                    {pincodeMessage(delivery.pincode)}
                  </p>
                )}

                {/* combos */}
                <div className="of-rise" style={{ "--d": "60ms" }}>
                  <p className="mb-1 text-[11px] font-bold uppercase tracking-wide text-slate-500">Quick pick</p>
                  <div className="grid grid-cols-3 gap-2">
                    {COMBOS.map((c) => (
                      <button
                        key={c.label}
                        type="button"
                        title={c.label}
                        onClick={() => pickCombo(c.meals)}
                        className="rounded-xl border border-orange-200 bg-white px-1 py-2 text-xs font-bold text-orange-700 shadow-sm transition hover:border-orange-400 hover:bg-orange-50 active:scale-95"
                      >
                        {c.short}
                      </button>
                    ))}
                  </div>
                </div>

                {/* meals */}
                <div className="space-y-2">
                  {MEALS.map((m, i) => {
                    const isOpen = open(m.key);
                    const active = counts[m.key] > 0;
                    return (
                      <div
                        key={m.key}
                        style={{ "--d": `${120 + i * 60}ms` }}
                        className={`of-rise flex items-center justify-between rounded-2xl border bg-white p-2.5 transition-all duration-300 ${
                          active
                            ? `border-transparent shadow-lg ring-2 ${m.ring} ${m.glow}`
                            : "border-slate-200 shadow-sm"
                        } ${isOpen ? "" : "opacity-60"}`}
                      >
                        <div className="flex min-w-0 items-center gap-3">
                          <span
                            className={`flex h-12 w-12 flex-none items-center justify-center rounded-2xl bg-gradient-to-br text-2xl shadow-inner transition-transform duration-300 ${m.tile} ${
                              active ? "scale-105" : ""
                            }`}
                            aria-hidden="true"
                          >
                            {m.icon}
                          </span>
                          <div className="min-w-0">
                            <p className="text-sm font-extrabold leading-tight text-slate-800">{MEAL_LABEL[m.key]}</p>
                            <p className="truncate text-[11px] leading-tight text-slate-500">
                              <span className="font-bold text-orange-600">{formatINR(PRICE[m.key])}</span> each ·{" "}
                              {isOpen ? (
                                <>closes {openUntil(date, m.key)}</>
                              ) : (
                                <span className="font-bold text-red-600">Closed</span>
                              )}
                            </p>
                          </div>
                        </div>

                        <div className="flex flex-none items-center gap-1 rounded-full bg-slate-50 p-1 ring-1 ring-slate-200">
                          <button
                            type="button"
                            onClick={() => change(m.key, -1)}
                            disabled={counts[m.key] === 0}
                            aria-label={`Remove ${MEAL_LABEL[m.key]}`}
                            className="flex h-8 w-8 items-center justify-center rounded-full bg-white text-lg font-bold text-slate-600 shadow-sm transition hover:bg-slate-100 active:scale-90 disabled:cursor-not-allowed disabled:opacity-40"
                          >
                            −
                          </button>
                          <span
                            key={counts[m.key]}
                            className="of-bump w-6 text-center text-base font-extrabold tabular-nums text-slate-800"
                          >
                            {counts[m.key]}
                          </span>
                          <button
                            type="button"
                            onClick={() => change(m.key, 1)}
                            aria-label={`Add ${MEAL_LABEL[m.key]}`}
                            className="flex h-8 w-8 items-center justify-center rounded-full bg-gradient-to-br from-orange-500 to-orange-600 text-lg font-bold text-white shadow transition active:scale-90"
                          >
                            +
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </>
            )}

            {step === "extras" && (
              <ExtraPicker
                items={extraItems}
                loading={extrasLoading}
                snaps={extraSnaps}
                qty={extraQty}
                activeMeals={activeMeals}
                isOpen={open}
                onChange={changeExtra}
              />
            )}

            {step === "delivery" && (
              <MealLocationPicker
                mode={locMode}
                onModeChange={setLocMode}
                locations={locations}
                onChange={setLocations}
                activeMeals={activeMeals}
                defaultLocation={delivery.location}
              />
            )}
          </div>
        </div>

        {/* total: always visible on every step */}
        <div className="flex flex-none items-center justify-between border-t border-orange-100 bg-gradient-to-r from-orange-50 to-amber-50 px-4 py-2">
          <div className="min-w-0 leading-tight">
            <p className="text-xs font-bold text-slate-700">Total amount</p>
            <p className="truncate text-[11px] text-slate-500">
              {totalMeals} {totalMeals === 1 ? "meal" : "meals"}
              {fullDay && <span className="ml-1 font-bold text-emerald-600">· Full day {formatINR(FULL_DAY_COMBO)}</span>}
              {twoMeal && <span className="ml-1 font-bold text-emerald-600">· Two meal {formatINR(TWO_MEAL_COMBO)}</span>}
              {extrasCost > 0 && <span className="ml-1 font-bold text-orange-600">· Extras {formatINR(extrasCost)}</span>}
            </p>
          </div>
          <span className="flex-none text-2xl font-extrabold tabular-nums text-orange-600">{formatINR(shownTotal)}</span>
        </div>

        {/* footer */}
        <div
          className="flex flex-none gap-2.5 border-t border-slate-100 bg-white px-3.5 pt-3"
          style={{ paddingBottom: "max(0.75rem, env(safe-area-inset-bottom))" }}
        >
          {stepIndex === 0 ? (
            <button onClick={requestClose} disabled={loading} className={ghostBtn}>
              Cancel
            </button>
          ) : (
            <button onClick={goBack} disabled={loading} className={ghostBtn}>
              ← Back
            </button>
          )}

          {isLast ? (
            <button
              onClick={handleSubmit}
              disabled={loading || totalMeals === 0 || blocked || dateTaken}
              className={primaryBtn}
            >
              {loading && (
                <span className="of-spin inline-block h-4 w-4 rounded-full border-2 border-white/40 border-t-white" />
              )}
              {loading ? "Saving..." : editing ? "Save Changes" : "Place Order"}
            </button>
          ) : (
            <button onClick={goNext} disabled={nextDisabled} className={primaryBtn}>
              Next →
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
