"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";

/**
 * One GSAP instance for the whole site, driven by data attributes so server
 * components stay server components.
 *
 *   data-hero-item        staggered entrance on first paint
 *   data-word             word-by-word text reveal (inside data-split)
 *   data-reveal           scroll-triggered fade/slide
 *   data-stagger (group)  children marked data-stagger-item animate together
 *
 * Everything is wrapped in gsap.matchMedia so prefers-reduced-motion keeps the
 * static layout with no movement at all.
 */
export function MotionProvider() {
  const pathname = usePathname();

  useEffect(() => {
    gsap.registerPlugin(ScrollTrigger);

    const media = gsap.matchMedia();

    media.add("(prefers-reduced-motion: no-preference)", () => {
      const heroItems = gsap.utils.toArray<HTMLElement>("[data-hero-item]");
      if (heroItems.length > 0) {
        gsap.from(heroItems, {
          y: 32,
          opacity: 0,
          duration: 0.85,
          stagger: 0.08,
          ease: "power3.out",
          clearProps: "transform,opacity",
        });
      }

      gsap.utils.toArray<HTMLElement>("[data-split]").forEach((block) => {
        const words = block.querySelectorAll<HTMLElement>("[data-word]");
        if (words.length === 0) return;
        gsap.from(words, {
          yPercent: 118,
          duration: 0.9,
          stagger: 0.035,
          ease: "power3.out",
          clearProps: "transform",
        });
      });

      gsap.utils.toArray<HTMLElement>("[data-reveal]").forEach((element) => {
        gsap.from(element, {
          y: 26,
          opacity: 0,
          duration: 0.65,
          ease: "power2.out",
          clearProps: "transform,opacity",
          scrollTrigger: {
            trigger: element,
            start: "top 90%",
            once: true,
          },
        });
      });

      gsap.utils.toArray<HTMLElement>("[data-stagger]").forEach((group) => {
        const items = group.querySelectorAll<HTMLElement>("[data-stagger-item]");
        if (items.length === 0) return;
        gsap.from(items, {
          y: 24,
          opacity: 0,
          duration: 0.5,
          stagger: 0.05,
          ease: "power2.out",
          clearProps: "transform,opacity",
          scrollTrigger: {
            trigger: group,
            start: "top 88%",
            once: true,
          },
        });
      });

      return () => {
        // gsap.matchMedia reverts inline styles automatically.
      };
    });

    ScrollTrigger.refresh();

    return () => {
      media.revert();
      ScrollTrigger.getAll().forEach((trigger) => trigger.kill());
    };
  }, [pathname]);

  return null;
}
