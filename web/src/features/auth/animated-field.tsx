"use client";

import { useCallback, useEffect, useRef, type ReactNode } from "react";

// AnimateIcons / Lucide, Avijit Dey (MIT), https://github.com/Avijit07x/animateicons
// docs/design/DESIGN.md (MailIcon), references/{user,lock}-icon.original.tsx.
// Field owns the controls: decorative SVGs deliberately don't receive pointer events.
export function AnimatedField({ children, className }: { children: ReactNode; className: string }) {
  const field = useRef<HTMLDivElement>(null);
  const running = useRef<Animation[]>([]);

  const stopAnimation = useCallback(() => {
    for (const animation of running.current) animation.cancel();
    running.current = [];
  }, []);

  const startAnimation = useCallback(() => {
    stopAnimation();
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const icon = field.current?.querySelector(".icon-mail, .icon-user, .icon-lock");
    const svg = icon?.querySelector("svg");
    if (!icon || !svg) return;
    function play(target: Element, frames: Keyframe[], duration: number, delay = 0) {
      running.current.push(target.animate(frames, { duration, delay, fill: "backwards" }));
    }
    if (icon.classList.contains("icon-mail")) {
      play(svg, [.85, 1.06, .98, 1].map((scale, i) => ({
        transform: `scale(${scale})`, offset: [0, .55, .8, 1][i], easing: "ease-out",
      })), 500);
      play(icon.querySelector("rect")!, [1, .95, 1].map(opacity => ({opacity, easing:"ease-out"})), 450);
      play(icon.querySelector("path")!, [
        {strokeDasharray:"24", strokeDashoffset:"24", opacity:0, easing:"ease-out"},
        {strokeDasharray:"24", strokeDashoffset:"0", opacity:1},
      ], 350, 220);
    } else if (icon.classList.contains("icon-user")) {
      play(icon.querySelector(".user-body")!, [
        {strokeDasharray:"40", strokeDashoffset:"40", opacity:.3, easing:"ease-in-out"},
        {strokeDasharray:"40", strokeDashoffset:"0", opacity:1},
      ], 600);
      const head = icon.querySelector(".user-head")!;
      play(head, [.6, 1.2, 1].map(scale => ({
        transformOrigin:"12px 7px", transform:`scale(${scale})`, easing:"ease-out",
      })), 500, 200);
      play(head, [{opacity:0, easing:"ease-out"}, {opacity:1}], 500, 200);
    } else {
      play(svg, [0,-1,1,-1,1,0].map(n => ({
        transform:`translateX(${3*n}px) rotate(${2*n}deg)`, easing:"ease-in-out",
      })), 400);
    }
  }, [stopAnimation]);

  useEffect(() => {
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    motion.addEventListener("change", stopAnimation);
    // An input can already have focus before hydration.
    if (field.current?.querySelector("input:focus")) startAnimation();
    return () => {
      motion.removeEventListener("change", stopAnimation);
      stopAnimation();
    };
  }, [startAnimation, stopAnimation]);

  return <div ref={field} className={className}
    onPointerEnter={event => { if (event.pointerType !== "touch") startAnimation(); }}
    onPointerLeave={event => { if (!event.currentTarget.querySelector("input:focus")) stopAnimation(); }}
    onFocus={event => { if (event.target instanceof HTMLInputElement) startAnimation(); }}
    onBlur={event => { if (!event.currentTarget.matches(":hover")) stopAnimation(); }}>
    {children}
  </div>;
}
