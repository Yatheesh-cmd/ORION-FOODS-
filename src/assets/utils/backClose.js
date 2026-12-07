import { useEffect, useRef } from "react";

/*
  Makes the phone / browser BACK button close the top-most popup (map, order form…)
  instead of leaving the page.

  Every open popup adds one history entry. Back closes only the top one.
  When a popup is closed with its own button, its history entry is removed quietly.
*/

let stack = [];
let skip = 0; // popstate events caused by our own history.back()
let bound = false;

const onPop = () => {
  if (skip > 0) {
    skip -= 1;
    return;
  }
  const top = stack.pop();
  if (top) {
    top.popped = true;
    top.close();
  }
};

export function useBackClose(open, onClose) {
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  useEffect(() => {
    if (!open) return undefined;

    if (!bound) {
      window.addEventListener("popstate", onPop);
      bound = true;
    }

    const entry = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
      popped: false,
      close: () => closeRef.current && closeRef.current(),
    };
    stack.push(entry);

    try {
      window.history.pushState({ ...(window.history.state || {}), __layer: entry.id }, "");
    } catch {
      /* history not available */
    }

    return () => {
      stack = stack.filter((e) => e !== entry);
      if (entry.popped) return; // closed by the back button, nothing to clean

      // closed by a button: drop the extra history entry we added
      setTimeout(() => {
        if (window.history.state && window.history.state.__layer === entry.id) {
          skip += 1;
          window.history.back();
        }
      }, 0);
    };
  }, [open]);
}

export default useBackClose;
