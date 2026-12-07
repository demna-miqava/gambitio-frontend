import { useEffect, useState } from "react";

/**
 * Whether the tab has been hidden for `ms` in a row. False again the moment
 * it is shown.
 *
 * Browsers slow a hidden tab's timers (to once a minute after a while) and
 * may freeze the tab altogether, so this can turn true late, never early.
 */
export const useHiddenFor = (ms: number): boolean => {
  const [hiddenLong, setHiddenLong] = useState(false);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const startTimer = () => {
      timer = setTimeout(() => {
        // A frozen tab's timer can fire as the tab is shown again
        if (document.visibilityState === "hidden") setHiddenLong(true);
      }, ms);
    };
    const onVisibilityChange = () => {
      clearTimeout(timer);
      if (document.visibilityState === "hidden") startTimer();
      else setHiddenLong(false);
    };
    // A tab opened in the background starts out hidden
    if (document.visibilityState === "hidden") startTimer();
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [ms]);

  return hiddenLong;
};
