"use client";

import type { Route } from "next";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { type MouseEvent, useEffect, useState } from "react";
import { motion } from "motion/react";
import { useReducedMotion } from "@/hooks/use-reduced-motion";
import type { CelestialCategoryId } from "@/lib/observatory/catalog-preview";
import {
  POLARIS_STAGE_CHANGE_EVENT,
  type PolarisSector,
  type PolarisStageChangeDetail,
  dispatchPolarisCloseGallery,
  dispatchPolarisNavigateSector,
} from "@/lib/observatory/navigation-events";
import { cn } from "@/lib/utils";

const NAV_ITEMS: ReadonlyArray<{
  readonly id: PolarisSector;
  readonly href: Route;
  readonly label: string;
  readonly realm: CelestialCategoryId | null;
}> = [
  { id: "explorador", href: "/", label: "Explorador", realm: null },
  {
    id: "planetaria",
    href: "/?escena=planetaria&vista=galeria" as Route,
    label: "Planetario",
    realm: "planetaria",
  },
  {
    id: "cielo-profundo",
    href: "/?escena=cielo-profundo&vista=galeria" as Route,
    label: "Cielo profundo",
    realm: "cielo-profundo",
  },
];

function isPlainPrimaryClick(event: MouseEvent<HTMLAnchorElement>): boolean {
  return event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey;
}

/**
 * Sticky Spanish observatory navigation header with brand link and sector-synchronized orbital pill rail.
 */
export function PublicHeader() {
  const pathname = usePathname() ?? "";
  const reducedMotion = useReducedMotion();
  const isHome = pathname === "/";
  const [activeSector, setActiveSector] = useState<PolarisSector>("explorador");

  useEffect(() => {
    const handleStageChange = (event: Event) => {
      const detail = (event as CustomEvent<PolarisStageChangeDetail>).detail;
      if (detail?.sector) {
        setActiveSector(detail.sector);
      }
    };

    window.addEventListener(POLARIS_STAGE_CHANGE_EVENT, handleStageChange);
    return () => window.removeEventListener(POLARIS_STAGE_CHANGE_EVENT, handleStageChange);
  }, []);

  const displayedSector: PolarisSector | null = isHome ? activeSector : null;

  const handleExplorerClick = (event: MouseEvent<HTMLAnchorElement>) => {
    if (isHome && isPlainPrimaryClick(event)) {
      event.preventDefault();
      dispatchPolarisCloseGallery();
    }
  };

  const handleSectorClick = (event: MouseEvent<HTMLAnchorElement>, realm: CelestialCategoryId) => {
    if (isHome && isPlainPrimaryClick(event)) {
      event.preventDefault();
      dispatchPolarisNavigateSector(realm);
    }
  };

  return (
    <header className="border-border/60 bg-card/60 fixed inset-x-0 top-0 z-40 border-b backdrop-blur-xl">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-2 px-2 sm:gap-4 sm:px-8">
        <Link
          href="/"
          onClick={handleExplorerClick}
          className="text-foreground hover:text-primary inline-flex shrink-0 items-center gap-2 rounded-md py-1 transition-colors duration-150 sm:gap-2.5"
        >
          <svg
            viewBox="0 0 24 24"
            className="text-foreground size-5 shrink-0"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
            aria-hidden="true"
          >
            <circle cx="12" cy="12" r="8" strokeOpacity="0.45" />
            <path d="M12 2v5M12 17v5M2 12h5M17 12h5" strokeLinecap="round" />
            <circle cx="12" cy="12" r="1.75" fill="currentColor" stroke="none" />
          </svg>
          <span className="font-display text-sm font-semibold tracking-[0.14em] uppercase max-[384px]:sr-only sm:text-lg sm:tracking-[0.18em]">
            Polaris
          </span>
        </Link>

        <nav
          aria-label="Navegación principal"
          className="border-border/60 bg-background/45 flex items-center gap-0.5 rounded-full border p-1 backdrop-blur-md sm:gap-1"
        >
          {NAV_ITEMS.map((item) => {
            const isActive = displayedSector === item.id;
            return (
              <Link
                key={item.id}
                href={item.href}
                onClick={
                  item.realm
                    ? (event) => handleSectorClick(event, item.realm!)
                    : handleExplorerClick
                }
                aria-current={isActive ? "page" : undefined}
                className={cn(
                  "relative inline-flex min-h-8 items-center rounded-full px-1.5 py-1 text-xs font-medium whitespace-nowrap transition-colors duration-150 min-[432px]:px-2.5 sm:px-3.5 sm:py-1.5 sm:text-sm",
                  isActive ? "text-foreground" : "text-muted-foreground hover:text-foreground",
                )}
              >
                {isActive && (
                  <motion.span
                    layoutId="header-active-sector"
                    aria-hidden="true"
                    transition={
                      reducedMotion
                        ? { duration: 0 }
                        : { type: "spring", stiffness: 380, damping: 34 }
                    }
                    className="border-primary/35 bg-primary/14 absolute inset-0 rounded-full border"
                  />
                )}
                <span className="relative z-10">{item.label}</span>
              </Link>
            );
          })}
        </nav>
      </div>
    </header>
  );
}
