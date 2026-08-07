/* ============================================================
   Dragonfly-style motion layer (GSAP + ScrollTrigger + Lenis)
   ------------------------------------------------------------
   SAFETY CONTRACT
   Elements marked [data-anim] are hidden by CSS ONLY when
   <html> carries `.df-ready`. Every entry point here is wrapped
   so that if GSAP throws, we strip `.df-ready` and the content
   becomes permanently visible. A broken animation must never
   produce a blank page.
   ============================================================ */

import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import Lenis from "lenis";

gsap.registerPlugin(ScrollTrigger);

// dragonfly's primary curve
export const DF_EASE = "power4.inOut";
export const DF_OUT = "expo.out";

const prefersReduced =
  typeof window !== "undefined" &&
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Escape hatch: reveal everything, disable the hiding CSS. */
export function revealAll() {
  try {
    document.documentElement.classList.remove("df-ready");
    document.querySelectorAll("[data-anim]").forEach((el) => {
      el.style.opacity = "1";
      el.style.transform = "none";
    });
  } catch {
    /* nothing left to do */
  }
}

/** Smooth scroll, dragonfly-style. Returns a cleanup fn. */
export function initSmoothScroll() {
  if (prefersReduced) return () => {};
  try {
    const lenis = new Lenis({
      duration: 1.1,
      easing: (t) => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
      smoothWheel: true,
    });
    let id;
    const raf = (time) => {
      lenis.raf(time);
      id = requestAnimationFrame(raf);
    };
    id = requestAnimationFrame(raf);
    lenis.on("scroll", ScrollTrigger.update);
    return () => {
      cancelAnimationFrame(id);
      lenis.destroy();
    };
  } catch (e) {
    console.warn("[motion] smooth scroll unavailable:", e);
    return () => {};
  }
}

/**
 * Animate every [data-anim] inside `root` on scroll.
 *  data-anim="up"    → rise + fade
 *  data-anim="line"  → masked line reveal (inside .df-line-mask)
 *  data-anim="scale" → scale + fade
 * data-anim-delay="0.1" for stagger offset.
 */
export function initReveals(root = document) {
  if (prefersReduced) {
    revealAll();
    return () => {};
  }

  const ctx = gsap.context(() => {
    const items = gsap.utils.toArray("[data-anim]", root);

    items.forEach((el) => {
      const kind = el.dataset.anim;
      const delay = parseFloat(el.dataset.animDelay || "0");

      const from =
        kind === "line"
          ? { yPercent: 100, opacity: 0 }
          : kind === "scale"
          ? { scale: 0.94, opacity: 0 }
          : { y: 28, opacity: 0 };

      const to =
        kind === "line"
          ? { yPercent: 0, opacity: 1 }
          : kind === "scale"
          ? { scale: 1, opacity: 1 }
          : { y: 0, opacity: 1 };

      gsap.fromTo(el, from, {
        ...to,
        duration: 1.05,
        ease: DF_OUT,
        delay,
        scrollTrigger: {
          trigger: el,
          start: "top 88%",
          once: true,
        },
      });
    });

    ScrollTrigger.refresh();
  }, root);

  return () => ctx.revert();
}

/** Split a string into word spans wrapped in line masks. */
export function splitWords(text) {
  return String(text || "").split(/\s+/).filter(Boolean);
}

/** Boot the whole motion system with a global failsafe. */
export function bootMotion() {
  try {
    document.documentElement.classList.add("df-ready");
    const killScroll = initSmoothScroll();
    const killReveals = initReveals(document);

    // Failsafe: if anything is still invisible after 3s, force it visible.
    const guard = setTimeout(() => {
      const stuck = Array.from(document.querySelectorAll("[data-anim]")).filter(
        (el) => getComputedStyle(el).opacity === "0"
      );
      if (stuck.length) {
        console.warn(`[motion] ${stuck.length} element(s) stuck hidden — revealing.`);
        revealAll();
      }
    }, 3000);

    return () => {
      clearTimeout(guard);
      killScroll();
      killReveals();
    };
  } catch (e) {
    console.error("[motion] boot failed, revealing content:", e);
    revealAll();
    return () => {};
  }
}
