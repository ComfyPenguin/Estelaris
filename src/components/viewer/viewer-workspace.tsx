"use client";

import type { ReactNode } from "react";
import { ViewerCanvas } from "@/components/viewer/viewer-canvas";
import { ViewerHud } from "@/components/viewer/viewer-hud";

export function ViewerHeader({
  back,
  children,
}: {
  readonly back: ReactNode;
  readonly children?: ReactNode;
}) {
  return (
    <div className="text-muted-foreground group/header grid min-h-[3.125rem] grid-cols-[1fr_auto_auto] items-center gap-1 text-sm has-[[role=group]]:grid-cols-[minmax(2.75rem,1fr)_minmax(0,auto)_minmax(2.75rem,1fr)] sm:gap-2">
      <div className="col-start-1 row-start-1 flex min-w-0 items-center gap-2">{back}</div>
      {children}
    </div>
  );
}

export function ViewerWorkspace() {
  return (
    <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12 lg:gap-10">
      <ViewerCanvas className="lg:sticky lg:top-20 lg:col-span-8" />
      <ViewerHud className="lg:col-span-4" />
    </div>
  );
}
