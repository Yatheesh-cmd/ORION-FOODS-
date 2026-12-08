import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { toast } from "react-toastify";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import {
  FaLocationArrow,
  FaMapMarkerAlt,
  FaPen,
  FaExternalLinkAlt,
  FaExclamationTriangle,
  FaCheck,
  FaArrowLeft,
  FaPlus,
  FaMinus,
  FaRegStickyNote,
  FaCheckCircle,
} from "react-icons/fa";
import API from "../services/api";
import { useBackClose } from "../assets/utils/backClose";
import {
  LOW_ACCURACY_METERS,
  KITCHEN_LOCATION,
  MAX_DELIVERY_KM,
  isDeliverable,
  pincodeMessage,
  hasLocation,
  mapsLink,
  distanceFromKitchen,
  distanceMessage,
} from "../assets/utils/delivery";

/* Map opens centred on the kitchen when nothing is saved and GPS is not used. */
const DEFAULT_CENTER = [KITCHEN_LOCATION.lat, KITCHEN_LOCATION.lng];

/* Clean, modern map tiles (OpenStreetMap data styled by CARTO) */
const TILE_URL = "https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png";
const TILE_OPTIONS = {
  maxZoom: 19,
  subdomains: "abcd",
  detectRetina: true,
  attribution: "&copy; OpenStreetMap contributors &copy; CARTO",
};

/* ---------- map styles (injected once) ---------- */
const STYLE_ID = "orion-map-styles";
if (typeof document !== "undefined" && !document.getElementById(STYLE_ID)) {
  const style = document.createElement("style");
  style.id = STYLE_ID;
  style.textContent = `
    .orion-pin { position: relative; width: 40px; height: 50px; }
    .orion-pin svg { position: absolute; left: 3px; top: 0; filter: drop-shadow(0 5px 6px rgba(0,0,0,.35)); animation: orion-drop .45s cubic-bezier(.3,1.4,.5,1); }
    .orion-pin-shadow { position: absolute; left: 12px; top: 41px; width: 16px; height: 6px; border-radius: 50%; background: rgba(0,0,0,.28); filter: blur(1.5px); }
    .orion-pin-pulse { position: absolute; left: 12px; top: 36px; width: 16px; height: 16px; border-radius: 50%; background: rgba(239,68,68,.45); animation: orion-pulse 1.9s ease-out infinite; }
    @keyframes orion-drop { 0% { transform: translateY(-18px); opacity: 0; } 100% { transform: translateY(0); opacity: 1; } }
    @keyframes orion-pulse { 0% { transform: scale(.4); opacity: .7; } 100% { transform: scale(3.2); opacity: 0; } }
    .orion-kitchen { width: 38px; height: 38px; border-radius: 50%; background: linear-gradient(135deg,#fb923c,#ea580c); border: 3px solid #fff; box-shadow: 0 6px 14px rgba(234,88,12,.45); display: flex; align-items: center; justify-content: center; font-size: 17px; }
    .orion-tip.leaflet-tooltip { background: #fff7ed; color: #9a3412; border: 1px solid #fed7aa; border-radius: 999px; font-weight: 800; font-size: 10px; padding: 2px 8px; box-shadow: 0 2px 8px rgba(0,0,0,.12); }
    .orion-tip.leaflet-tooltip-bottom:before { display: none; }
    .orion-map .leaflet-control-zoom { border: none !important; box-shadow: none !important; display: flex; flex-direction: column; gap: 6px; }
    .orion-map .leaflet-control-zoom a { width: 36px; height: 36px; line-height: 36px; border-radius: 12px !important; border: none !important; background: #fff; color: #0f172a; font-weight: 800; box-shadow: 0 4px 14px rgba(15,23,42,.18); }
    .orion-map .leaflet-control-attribution { font-size: 9px; background: rgba(255,255,255,.75); border-radius: 8px 0 0 0; }
    .orion-map .leaflet-container { font-family: inherit; background: #eef2f7; }
  `;
  document.head.appendChild(style);
}

const PIN_ICON = L.divIcon({
  className: "",
  html: `<div class="orion-pin"><span class="orion-pin-pulse"></span><span class="orion-pin-shadow"></span><svg width="34" height="44" viewBox="0 0 24 32" xmlns="http://www.w3.org/2000/svg"><defs><linearGradient id="orionPinGrad" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f87171"/><stop offset="1" stop-color="#dc2626"/></linearGradient></defs><path d="M12 0C5.4 0 0 5.2 0 11.7 0 20 12 32 12 32s12-12 12-20.3C24 5.2 18.6 0 12 0z" fill="url(#orionPinGrad)" stroke="#ffffff" stroke-width="1.5"/><circle cx="12" cy="11.5" r="4.5" fill="#ffffff"/></svg></div>`,
  iconSize: [40, 50],
  iconAnchor: [20, 44],
});

const KITCHEN_ICON = L.divIcon({
  className: "",
  html: `<div class="orion-kitchen">🍽️</div>`,
  iconSize: [38, 38],
  iconAnchor: [19, 19],
});

/* ---------- address (place name) from lat/lng, with caching so it shows instantly ---------- */
const ADDRESS_TIMEOUT_MS = 6000;
const STORE_PREFIX = "addr:";

const resolvedAddresses = new Map();
const inflightAddresses = new Map();

const cacheKey = (lat, lng) => `${Number(lat).toFixed(5)},${Number(lng).toFixed(5)}`;

const readStored = (key) => {
  try {
    return sessionStorage.getItem(STORE_PREFIX + key) || "";
  } catch {
    return "";
  }
};

const writeStored = (key, value) => {
  try {
    sessionStorage.setItem(STORE_PREFIX + key, value);
  } catch {
    /* storage can be full or blocked: ignore */
  }
};

const getCachedAddress = (lat, lng) => {
  if (typeof lat !== "number" || typeof lng !== "number") return "";
  const key = cacheKey(lat, lng);
  if (resolvedAddresses.has(key)) return resolvedAddresses.get(key);
  const stored = readStored(key);
  if (stored) {
    resolvedAddresses.set(key, stored);
    return stored;
  }
  return "";
};

const fetchAddress = (lat, lng) => {
  const key = cacheKey(lat, lng);

  const cached = getCachedAddress(lat, lng);
  if (cached) return Promise.resolve(cached);
  if (inflightAddresses.has(key)) return inflightAddresses.get(key);

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ADDRESS_TIMEOUT_MS);

  const promise = fetch(
    `https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=18&addressdetails=1&accept-language=en&lat=${lat}&lon=${lng}`,
    { signal: controller.signal }
  )
    .then((res) => {
      if (!res.ok) throw new Error("Address lookup failed");
      return res.json();
    })
    .then((data) => {
      const a = (data && data.address) || {};
      const parts = [
        a.amenity || a.building || a.shop,
        a.road,
        a.neighbourhood || a.suburb,
        a.village || a.town || a.city,
        a.state_district || a.county,
        a.postcode,
      ].filter(Boolean);
      const unique = parts.filter((p, i) => parts.indexOf(p) === i);
      const text = unique.length
        ? unique.join(", ")
        : String((data && data.display_name) || "").replace(/,\s*India$/i, "");
      if (!text) throw new Error("No address found");

      resolvedAddresses.set(key, text);
      writeStored(key, text);
      return text;
    })
    .finally(() => {
      clearTimeout(timer);
      inflightAddresses.delete(key);
    });

  inflightAddresses.set(key, promise);
  return promise;
};

export function useLocationAddress(location) {
  const lat = location && typeof location.lat === "number" ? location.lat : null;
  const lng = location && typeof location.lng === "number" ? location.lng : null;
  const saved = (location && location.address) || "";

  const [state, setState] = useState(() => ({
    address: saved || (lat != null && lng != null ? getCachedAddress(lat, lng) : ""),
    loading: false,
  }));

  useEffect(() => {
    if (lat == null || lng == null) {
      setState({ address: "", loading: false });
      return undefined;
    }
    if (saved) {
      setState({ address: saved, loading: false });
      return undefined;
    }
    const cached = getCachedAddress(lat, lng);
    if (cached) {
      setState({ address: cached, loading: false });
      return undefined;
    }

    let active = true;
    setState({ address: "", loading: true });
    fetchAddress(lat, lng)
      .then((address) => active && setState({ address, loading: false }))
      .catch(() => active && setState({ address: "", loading: false }));

    return () => {
      active = false;
    };
  }, [lat, lng, saved]);

  return state;
}

/* ---------- small non-interactive map preview ---------- */
export function MiniMap({ lat, lng, className = "h-32" }) {
  const elRef = useRef(null);
  const mapRef = useRef(null);
  const markerRef = useRef(null);

  useEffect(() => {
    if (!elRef.current) return undefined;
    const map = L.map(elRef.current, {
      zoomControl: false,
      attributionControl: false,
      dragging: false,
      scrollWheelZoom: false,
      doubleClickZoom: false,
      boxZoom: false,
      keyboard: false,
      touchZoom: false,
    }).setView([lat, lng], 16);
    L.tileLayer(TILE_URL, TILE_OPTIONS).addTo(map);
    markerRef.current = L.marker([lat, lng], { icon: PIN_ICON, interactive: false }).addTo(map);
    mapRef.current = map;
    const t = setTimeout(() => map.invalidateSize(), 150);
    return () => {
      clearTimeout(t);
      map.remove();
      mapRef.current = null;
      markerRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!mapRef.current || !markerRef.current) return;
    mapRef.current.setView([lat, lng], 16);
    markerRef.current.setLatLng([lat, lng]);
  }, [lat, lng]);

  return (
    <div className={`orion-map relative overflow-hidden rounded-xl ring-1 ring-slate-200 ${className}`}>
      <div ref={elRef} style={{ position: "absolute", inset: 0, zIndex: 0 }} />
      <div
        className="pointer-events-none absolute inset-0 rounded-xl ring-1 ring-inset ring-black/5"
        style={{ zIndex: 400 }}
      />
      <span
        className="pointer-events-none absolute bottom-0 right-0 rounded-tl-lg bg-white/80 px-1.5 py-0.5 text-[8px] text-slate-500"
        style={{ zIndex: 450 }}
      >
        © OpenStreetMap · CARTO
      </span>
    </div>
  );
}

export function LocationSummary({ location, showMap = false }) {
  const has = hasLocation(location);
  const { address, loading } = useLocationAddress(has ? location : null);

  return (
    <div className="overflow-hidden rounded-2xl bg-white ring-1 ring-slate-200">
      {has && showMap && <MiniMap lat={location.lat} lng={location.lng} className="h-28 rounded-none ring-0" />}
      <div className="flex items-start gap-3 p-3">
        <span className="flex h-10 w-10 flex-none items-center justify-center rounded-xl bg-gradient-to-br from-orange-400 to-orange-600 text-sm text-white shadow-md shadow-orange-500/30">
          <FaMapMarkerAlt />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Delivery location</p>
          {has ? (
            <>
              {loading ? (
                <p className="text-sm font-semibold text-slate-400">Finding address…</p>
              ) : (
                address && <p className="break-words text-sm font-bold leading-snug text-slate-800">{address}</p>
              )}
              {location.note && (
                <p className="mt-0.5 flex items-start gap-1 break-words text-xs text-slate-600">
                  <FaRegStickyNote className="mt-0.5 flex-none text-slate-400" />
                  {location.note}
                </p>
              )}
              <p className="mt-0.5 text-[11px] tabular-nums text-slate-400">
                {location.lat.toFixed(5)}, {location.lng.toFixed(5)}
              </p>
              <a
                href={mapsLink(location.lat, location.lng)}
                target="_blank"
                rel="noreferrer"
                className="mt-1.5 inline-flex items-center gap-1 rounded-full bg-sky-50 px-2.5 py-1 text-xs font-bold text-sky-700 transition hover:bg-sky-100"
              >
                Open in Maps <FaExternalLinkAlt className="text-[10px]" />
              </a>
            </>
          ) : (
            <p className="text-sm font-bold text-slate-500">No location set yet</p>
          )}
        </div>
      </div>
    </div>
  );
}

let deliveryCache = null;

const currentUserId = () => {
  try {
    const stored = JSON.parse(localStorage.getItem("user") || "null");
    return (stored && stored._id) || null;
  } catch {
    return null;
  }
};

const cachedCustomer = () => {
  const id = currentUserId();
  return id && deliveryCache && deliveryCache.userId === id ? deliveryCache.customer : null;
};

const rememberCustomer = (customer) => {
  const id = currentUserId();
  if (id && customer) deliveryCache = { userId: id, customer };
};

export function useCustomerDelivery(active = true) {
  const [customer, setCustomerState] = useState(() => cachedCustomer());
  const [loading, setLoading] = useState(() => !cachedCustomer());

  const load = useCallback(async () => {
    if (!cachedCustomer()) setLoading(true);
    try {
      const { data } = await API.get("/customers/me");
      rememberCustomer(data);
      setCustomerState(data);
    } catch (err) {
      toast.error(err?.response?.data?.message || "Couldn't load your delivery details");
    } finally {
      setLoading(false);
    }
  }, []);

  const setCustomer = useCallback((next) => {
    rememberCustomer(next);
    setCustomerState(next);
  }, []);

  useEffect(() => {
    if (active) load();
  }, [active, load]);

  const pincode = customer?.pincode || "";

  return {
    customer,
    setCustomer,
    loading,
    pincode,
    deliverable: isDeliverable(pincode),
    location: hasLocation(customer?.location) ? customer.location : null,
    reload: load,
  };
}

/* Full-screen (mobile) / centred (desktop) map to pick one location.
   The phone/browser BACK button and the back arrow both close only this map. */
export function MapPicker({ initial, initialNote, autoLocate, allowDetect, onClose, onConfirm }) {
  const elRef = useRef(null);
  const mapRef = useRef(null);
  const markerRef = useRef(null);
  const circleRef = useRef(null);

  const [point, setPoint] = useState(initial ? { lat: initial.lat, lng: initial.lng } : null);
  const [accuracy, setAccuracy] = useState(null);
  const [note, setNote] = useState(initialNote || "");
  const [locating, setLocating] = useState(false);
  const [saving, setSaving] = useState(false);
  const [pickAddress, setPickAddress] = useState("");

  /* back button closes only the map */
  useBackClose(true, onClose);

  /* keep the page behind the map from scrolling */
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, []);

  const place = useCallback((lat, lng, fromGps, acc) => {
    const map = mapRef.current;
    if (!map) return;

    if (!markerRef.current) {
      const marker = L.marker([lat, lng], { draggable: true, icon: PIN_ICON }).addTo(map);
      marker.on("dragend", () => {
        const p = marker.getLatLng();
        setPoint({ lat: p.lat, lng: p.lng });
        setAccuracy(null);
        if (circleRef.current) {
          circleRef.current.remove();
          circleRef.current = null;
        }
      });
      markerRef.current = marker;
    } else {
      markerRef.current.setLatLng([lat, lng]);
    }

    setPoint({ lat, lng });

    if (circleRef.current) {
      circleRef.current.remove();
      circleRef.current = null;
    }
    if (fromGps && acc > 0) {
      circleRef.current = L.circle([lat, lng], {
        radius: acc,
        color: "#0ea5e9",
        weight: 1,
        fillColor: "#0ea5e9",
        fillOpacity: 0.14,
        interactive: false,
      }).addTo(map);
      setAccuracy(acc);
    } else {
      setAccuracy(null);
    }
  }, []);

  const locate = useCallback(() => {
    if (!navigator.geolocation) {
      toast.error("Your browser doesn't support location. Tap the map to choose your spot.");
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const { latitude, longitude, accuracy: acc } = pos.coords;
        place(latitude, longitude, true, Math.round(acc || 0));
        if (mapRef.current) mapRef.current.setView([latitude, longitude], 16);
        setLocating(false);
      },
      (err) => {
        setLocating(false);
        toast.error(
          err.code === 1
            ? "Location permission denied. You can still tap the map to choose your spot."
            : "Couldn't get your location. Tap the map to choose your spot."
        );
      },
      { enableHighAccuracy: true, timeout: 20000, maximumAge: 0 }
    );
  }, [place]);

  useEffect(() => {
    if (!elRef.current) return undefined;

    const start = initial ? [initial.lat, initial.lng] : DEFAULT_CENTER;
    const map = L.map(elRef.current, { zoomControl: false }).setView(start, initial ? 16 : 15);
    L.control.zoom({ position: "bottomright" }).addTo(map);
    L.tileLayer(TILE_URL, TILE_OPTIONS).addTo(map);
    mapRef.current = map;

    /* delivery area circle */
    L.circle(DEFAULT_CENTER, {
      radius: MAX_DELIVERY_KM * 1000,
      color: "#f97316",
      weight: 2,
      dashArray: "8 8",
      fillColor: "#f97316",
      fillOpacity: 0.08,
      interactive: false,
    }).addTo(map);

    /* kitchen marker */
    L.marker(DEFAULT_CENTER, { icon: KITCHEN_ICON, interactive: false, keyboard: false })
      .addTo(map)
      .bindTooltip("Our kitchen", {
        permanent: true,
        direction: "bottom",
        offset: [0, 14],
        className: "orion-tip",
      });

    map.on("click", (e) => place(e.latlng.lat, e.latlng.lng, false, 0));

    if (initial) place(initial.lat, initial.lng, false, 0);

    const t = setTimeout(() => map.invalidateSize(), 150);

    /* re-measure the map whenever its box changes (rotate, keyboard, resize) */
    let ro = null;
    if (typeof ResizeObserver !== "undefined") {
      ro = new ResizeObserver(() => map.invalidateSize());
      ro.observe(elRef.current);
    }

    return () => {
      clearTimeout(t);
      if (ro) ro.disconnect();
      map.remove();
      mapRef.current = null;
      markerRef.current = null;
      circleRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (autoLocate) locate();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!point) {
      setPickAddress("");
      return undefined;
    }
    const cached = getCachedAddress(point.lat, point.lng);
    if (cached) {
      setPickAddress(cached);
      return undefined;
    }

    setPickAddress("");
    let active = true;
    const timer = setTimeout(() => {
      fetchAddress(point.lat, point.lng)
        .then((address) => active && setPickAddress(address))
        .catch(() => {});
    }, 700);

    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [point]);

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        if (!saving) onClose();
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [onClose, saving]);

  const km = point ? distanceFromKitchen(point.lat, point.lng) : null;
  const tooFar = km != null && km > MAX_DELIVERY_KM;

  const confirm = async () => {
    if (!point) {
      toast.error("Tap the map or use your current location to place the pin");
      return;
    }
    if (tooFar) {
      toast.error(distanceMessage(km));
      return;
    }
    setSaving(true);
    const payload = { lat: point.lat, lng: point.lng, note: note.trim() };
    if (accuracy != null) payload.accuracy = accuracy;
    if (pickAddress) payload.address = pickAddress;
    const ok = await onConfirm(payload);
    setSaving(false);
    if (ok) onClose();
  };

  const lowAccuracy = accuracy != null && accuracy > LOW_ACCURACY_METERS;

  return createPortal(
    <div className="fixed inset-0 z-[100] flex items-end justify-center bg-slate-900/70 backdrop-blur-sm sm:items-center sm:p-4">
      <div className="flex h-[100dvh] w-full max-w-lg flex-col overflow-hidden bg-white shadow-2xl sm:h-auto sm:max-h-[94dvh] sm:rounded-3xl">
        {/* header with back arrow */}
        <div className="flex flex-none items-center gap-3 bg-gradient-to-r from-slate-900 to-slate-800 px-3 py-3 text-white">
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            aria-label="Back"
            className="flex h-9 w-9 flex-none items-center justify-center rounded-full bg-white/10 text-white transition hover:bg-white/20 disabled:opacity-50"
          >
            <FaArrowLeft />
          </button>
          <div className="min-w-0">
            <h3 className="text-base font-extrabold leading-tight">Choose delivery location</h3>
            <p className="text-[11px] leading-snug text-slate-300">
              Tap the map or drag the pin · we deliver within {MAX_DELIVERY_KM} km of our kitchen
            </p>
          </div>
        </div>

        {/* map */}
        <div className="orion-map relative min-h-[220px] flex-1 sm:h-[46dvh] sm:flex-none">
          <div ref={elRef} style={{ position: "absolute", inset: 0, zIndex: 0 }} />

          {/* floating address card */}
          <div className="pointer-events-none absolute left-3 right-3 top-3" style={{ zIndex: 500 }}>
            <div className="flex items-center gap-2.5 rounded-2xl bg-white/95 px-3 py-2.5 shadow-lg shadow-slate-900/15 ring-1 ring-slate-200 backdrop-blur">
              <span className="flex h-8 w-8 flex-none items-center justify-center rounded-full bg-red-50 text-sm text-red-500">
                <FaMapMarkerAlt />
              </span>
              <div className="min-w-0">
                <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Deliver to</p>
                <p className="truncate text-xs font-bold text-slate-800">
                  {!point
                    ? "Tap the map to drop a pin"
                    : pickAddress || "Finding address…"}
                </p>
              </div>
            </div>
          </div>

          {allowDetect && (
            <button
              type="button"
              onClick={locate}
              disabled={locating}
              className="absolute bottom-4 left-3 inline-flex items-center gap-1.5 rounded-full bg-white px-4 py-2.5 text-xs font-extrabold text-slate-800 shadow-lg shadow-slate-900/20 ring-1 ring-slate-200 transition hover:bg-slate-50 active:scale-95 disabled:opacity-60"
              style={{ zIndex: 500 }}
            >
              <FaLocationArrow className={`text-sky-600 ${locating ? "animate-pulse" : ""}`} />
              {locating ? "Locating…" : "My location"}
            </button>
          )}
        </div>

        {/* details + confirm (bottom sheet) */}
        <div
          className="relative -mt-4 max-h-[45dvh] flex-none space-y-3 overflow-y-auto rounded-t-3xl bg-white px-4 pt-4 shadow-[0_-10px_30px_rgba(15,23,42,0.12)]"
          style={{ paddingBottom: "max(0.9rem, env(safe-area-inset-bottom))", zIndex: 600 }}
        >
          <div className="mx-auto h-1 w-10 rounded-full bg-slate-200" />

          {point ? (
            <div className="flex flex-wrap items-center gap-2">
              {km != null &&
                (tooFar ? (
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-red-50 px-3 py-1 text-xs font-bold text-red-600 ring-1 ring-red-200">
                    <FaExclamationTriangle /> {km.toFixed(2)} km · outside delivery area
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-xs font-bold text-emerald-700 ring-1 ring-emerald-200">
                    <FaCheckCircle /> {km.toFixed(2)} km from kitchen · deliverable
                  </span>
                ))}
              {accuracy != null && (
                <span
                  className={`rounded-full px-3 py-1 text-xs font-bold ring-1 ${
                    lowAccuracy
                      ? "bg-amber-50 text-amber-700 ring-amber-200"
                      : "bg-sky-50 text-sky-700 ring-sky-200"
                  }`}
                >
                  GPS ±{accuracy} m{lowAccuracy ? " · drag the pin if it's off" : ""}
                </span>
              )}
              <span className="ml-auto text-[11px] font-semibold tabular-nums text-slate-400">
                {point.lat.toFixed(5)}, {point.lng.toFixed(5)}
              </span>
            </div>
          ) : (
            <p className="text-center text-xs font-semibold text-slate-400">No pin placed yet</p>
          )}

          {tooFar && (
            <p className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-red-600">
              <FaExclamationTriangle className="mt-0.5 flex-none" />
              {distanceMessage(km)}
            </p>
          )}

          <div>
            <label className="mb-1 block text-[11px] font-bold uppercase tracking-wide text-slate-500">
              Landmark / note (optional)
            </label>
            <div className="relative">
              <FaRegStickyNote className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                maxLength={200}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="e.g. Near the temple, 2nd floor"
                className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-9 pr-3 text-sm text-slate-900 outline-none transition focus:border-orange-400 focus:bg-white focus:ring-4 focus:ring-orange-100"
              />
            </div>
          </div>

          <div className="flex gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              disabled={saving}
              className="flex-1 rounded-xl border border-slate-200 bg-white py-3 text-sm font-bold text-slate-700 transition hover:bg-slate-50 disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={confirm}
              disabled={saving || !point || tooFar}
              className="inline-flex flex-[1.6] items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-emerald-500 to-emerald-600 py-3 text-sm font-extrabold text-white shadow-lg shadow-emerald-600/30 transition hover:from-emerald-600 hover:to-emerald-700 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50 disabled:shadow-none"
            >
              <FaCheck />
              {saving ? "Saving…" : "Confirm location"}
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}

export function LocationPanel({ location, onSave, allowDetect = true }) {
  const [picker, setPicker] = useState(null);
  const has = hasLocation(location);
  const lowAccuracy = has && typeof location.accuracy === "number" && location.accuracy > LOW_ACCURACY_METERS;
  const { address, loading: addressLoading } = useLocationAddress(has ? location : null);

  return (
    <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
      {has && <MiniMap lat={location.lat} lng={location.lng} className="h-36 rounded-none ring-0" />}

      <div className="p-3.5">
        <div className="flex items-start gap-3">
          <span className="flex h-10 w-10 flex-none items-center justify-center rounded-xl bg-gradient-to-br from-orange-400 to-orange-600 text-white shadow-md shadow-orange-500/30">
            <FaMapMarkerAlt />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Delivery location</p>
            {has ? (
              <>
                {addressLoading ? (
                  <p className="mt-0.5 text-sm font-semibold text-slate-400">Finding address…</p>
                ) : address ? (
                  <p className="mt-0.5 break-words text-sm font-bold leading-snug text-slate-900">{address}</p>
                ) : (
                  <p className="mt-0.5 text-sm font-bold text-slate-900">Pinned location</p>
                )}
                {location.note && (
                  <p className="mt-1 flex items-start gap-1 break-words text-xs text-slate-600">
                    <FaRegStickyNote className="mt-0.5 flex-none text-slate-400" />
                    {location.note}
                  </p>
                )}
                <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                  {typeof location.accuracy === "number" && (
                    <span
                      className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${
                        lowAccuracy ? "bg-amber-50 text-amber-700" : "bg-emerald-50 text-emerald-700"
                      }`}
                    >
                      GPS ±{location.accuracy} m{lowAccuracy ? " · low accuracy" : ""}
                    </span>
                  )}
                  <span className="text-[11px] font-semibold tabular-nums text-slate-400">
                    {location.lat.toFixed(5)}, {location.lng.toFixed(5)}
                  </span>
                </div>
                {location.updatedAt && (
                  <p className="mt-0.5 text-[11px] text-slate-400">
                    Updated {new Date(location.updatedAt).toLocaleString("en-IN")}
                  </p>
                )}
                <a
                  href={mapsLink(location.lat, location.lng)}
                  target="_blank"
                  rel="noreferrer"
                  className="mt-2 inline-flex items-center gap-1 rounded-full bg-sky-50 px-2.5 py-1 text-xs font-bold text-sky-700 transition hover:bg-sky-100"
                >
                  Open in Maps <FaExternalLinkAlt className="text-[10px]" />
                </a>
              </>
            ) : (
              <p className="mt-0.5 text-sm text-slate-500">No location set yet. Pin your spot for doorstep delivery.</p>
            )}
          </div>
        </div>

        <div className="mt-3.5 flex flex-wrap gap-2">
          {allowDetect && (
            <button
              type="button"
              onClick={() => setPicker({ auto: true })}
              className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-slate-900 px-3 py-2.5 text-xs font-bold text-white shadow-md shadow-slate-900/20 transition hover:bg-slate-700 active:scale-[0.98]"
            >
              <FaLocationArrow />
              Use my current location
            </button>
          )}
          <button
            type="button"
            onClick={() => setPicker({ auto: false })}
            className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-xs font-bold text-slate-700 transition hover:bg-slate-50 active:scale-[0.98]"
          >
            <FaPen />
            {has ? "Edit on map" : "Choose on map"}
          </button>
        </div>
      </div>

      {picker && (
        <MapPicker
          initial={has ? { lat: location.lat, lng: location.lng } : null}
          initialNote={has ? location.note || "" : ""}
          autoLocate={picker.auto}
          allowDetect={allowDetect}
          onClose={() => setPicker(null)}
          onConfirm={onSave}
        />
      )}
    </div>
  );
}

export function DeliveryLocationCard({ delivery, showAlert = true }) {
  const { loading, pincode, deliverable, location, setCustomer } = delivery;

  const save = async (payload) => {
    try {
      const { data } = await API.put("/customers/me/location", payload);
      setCustomer(data);
      toast.success("Delivery location saved");
      window.dispatchEvent(new Event("profile:updated"));
      return true;
    } catch (err) {
      toast.error(err?.response?.data?.message || "Couldn't save the location");
      return false;
    }
  };

  if (loading) return <div className="h-40 animate-pulse rounded-2xl bg-slate-200/70" />;

  return (
    <div className="space-y-2">
      {showAlert && !deliverable && (
        <p className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3 py-2.5 text-xs font-semibold text-red-600">
          <FaExclamationTriangle className="mt-0.5 flex-none" />
          {pincodeMessage(pincode)}
        </p>
      )}
      <LocationPanel location={location} onSave={save} />
    </div>
  );
}
