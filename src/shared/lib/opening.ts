// The opening of the phone app, about three seconds, built from the company logo itself: the book opens,
// the globe rises from it, the name appears, and the logo then moves to its own place at the top left of the page.
// It covers the time the app needs to load. Plain DOM, so it is on the screen before React starts.
//
// Rules: once each time the app is started, never between pages. A tap skips it. People who ask their
// phone for less motion see the still logo for a moment. It can never keep anybody out of the app.

/** When each part starts and ends, in milliseconds. */
export const TIMES = { book: [0, 450], globe: [300, 1150], name: [1000, 1700], leave: 2150, move: 800, give_up: 6000, no_logo: 2900 } as const;
const MARK = .376;
const SEEN = "fm:opening-shown";
const EASE = "cubic-bezier(.22,.8,.3,1)";

/** The move that puts a box exactly over another one. */
export function moveTo(from: { left: number; top: number; width: number }, to: { left: number; top: number; width: number }) {
  return { x: to.left - from.left, y: to.top - from.top, scale: to.width / from.width };
}

function firstTime() {
  try {
    if (sessionStorage.getItem(SEEN)) return false;
    sessionStorage.setItem(SEEN, "1");
  } catch { /* storage is off: show it */ }
  return true;
}

/** The logo on the page: the full one, or on the public pages the globe and book alone. */
const pageLogo = () => [...document.querySelectorAll<HTMLElement>('.st-logo, img[src*="logo-mark"]')].find((logo) => {
  const box = logo.getBoundingClientRect();
  return box.width > 0 && box.top >= 0 && box.bottom <= window.innerHeight;
});

export function playOpening(): Promise<void> {
  if (typeof document === "undefined" || !firstTime()) return Promise.resolve();
  const root = document.documentElement;
  const still = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  const cover = document.createElement("div");
  cover.id = "fm-opening";
  cover.setAttribute("role", "img");
  cover.setAttribute("aria-label", "Fly Masters");
  cover.innerHTML = `<div class="paper"></div><div class="mark">
    <div class="part globe"><img src="/logo.png" alt=""></div>
    <div class="part book"><img src="/logo.png" alt=""></div>
    <div class="part name"><img src="/logo.png" alt=""></div></div>`;
  const css = document.createElement("style");
  // The logo is 809 by 228. The mark ends 37.6% from the left; the book covers the part below 63%.
  css.textContent = `#fm-opening{position:fixed;inset:0;z-index:2147483000;display:grid;place-items:center;touch-action:none}
#fm-opening .paper{position:absolute;inset:0;background:#F5F7FB}
#fm-opening .mark{position:relative;width:min(76vw,340px);aspect-ratio:809/228;transform-origin:0 0;will-change:transform}
#fm-opening .part{position:absolute;inset:0}
#fm-opening img{display:block;width:100%;height:100%;max-width:none}
#fm-opening .globe{inset:0 62.4% 37% 0;overflow:hidden}
#fm-opening .globe img{width:265.96%;height:158.73%}
#fm-opening .book{clip-path:inset(63% 62.4% 0 0);transform-origin:18.6% 100%}
#fm-opening .name{clip-path:inset(0 0 0 37.6%)}`;
  root.dataset.opening = "on";
  document.head.append(css);
  document.body.append(cover);

  const part = (name: string) => cover.querySelector<HTMLElement>("." + name)!;
  const mark = part("mark"), started = performance.now();
  let hidden: HTMLElement | undefined;
  return new Promise<void>((resolve) => {
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      if (hidden) hidden.style.visibility = "";
      cover.remove();
      css.remove();
      delete root.dataset.opening;
      resolve();
    };
    const fade = (ms: number) => { cover.animate([{ opacity: 1 }, { opacity: 0 }], { duration: ms, fill: "forwards" }).finished.then(finish, finish); window.setTimeout(finish, ms + 300); };
    cover.addEventListener("pointerdown", () => fade(180), { once: true });
    if (!cover.animate) { window.setTimeout(finish, 900); return; }

    if (!still) {
      const run = (el: Element, frames: Keyframe[], [from, to]: readonly [number, number]) =>
        el.animate(frames, { delay: from, duration: to - from, easing: EASE, fill: "both" });
      run(part("book"), [{ opacity: 0, transform: "scaleX(.35)" }, { opacity: 1, transform: "none" }], TIMES.book);
      run(part("globe").firstElementChild!, [{ transform: "translateY(64%)" }, { transform: "none" }], TIMES.globe);
      // The globe and book start in the middle of the screen and make room for the name.
      run(mark, [{ transform: "translateX(31.2%)" }, { transform: "none" }], TIMES.name);
      run(part("name"), [{ clipPath: "inset(0 62.4% 0 37.6%)", transform: "translateX(-3%)" }, { clipPath: "inset(0 0 0 37.6%)", transform: "none" }], TIMES.name);
    }
    // The page may still be loading. Wait for its logo, but not for ever.
    const leave = () => {
      if (done) return;
      const target = pageLogo();
      const wait = document.querySelector("#root h1") ? TIMES.no_logo : TIMES.give_up;
      if (!target && performance.now() - started < wait) { window.setTimeout(leave, 80); return; }
      if (!target || still) { fade(320); return; }
      const from = mark.getBoundingClientRect(), box = target.getBoundingClientRect(), whole = target.classList.contains("st-logo");
      // The globe and book are the left 37.6% of the logo; put their middle on the middle of the small logo.
      const wide = box.width / MARK, tall = wide * from.height / from.width;
      const move = moveTo(from, whole ? box : { left: box.left, top: box.top + (box.height - tall) / 2, width: wide });
      if (!whole) part("name").animate([{ opacity: 1 }, { opacity: 0 }], { duration: 250, fill: "forwards" });
      hidden = target;
      target.style.visibility = "hidden";
      part("paper").animate([{ opacity: 1 }, { opacity: 0 }], { duration: TIMES.move * .55, delay: TIMES.move * .45, easing: "ease-out", fill: "both" });
      mark.animate([{ transform: "none" }, { transform: `translate(${move.x}px,${move.y}px) scale(${move.scale})` }],
        { duration: TIMES.move, easing: "cubic-bezier(.6,0,.2,1)", fill: "forwards" }).finished.then(finish, finish);
      window.setTimeout(finish, TIMES.move + 400);
    };
    window.setTimeout(leave, still ? 700 : TIMES.leave);
  });
}
