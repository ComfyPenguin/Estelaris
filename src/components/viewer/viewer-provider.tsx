"use client";

import { createContext, useContext, useState, type ReactNode } from "react";
import { useReducedMotion } from "@/hooks/use-reduced-motion";
import type { CelestialCategoryId } from "@/lib/observatory/catalog-preview";
import type { PublicPhotoMediaDto, PublishedPhotoDetailDto } from "@/lib/schemas/photos";

const viewOrder = ["photo", "details", "process"] as const;
type ViewerView = (typeof viewOrder)[number];

interface ViewerContextValue {
  readonly photo: PublishedPhotoDetailDto;
  readonly view: ViewerView;
  readonly availableViews: readonly ViewerView[];
  readonly media: PublicPhotoMediaDto | null;
  readonly poster: string | null;
  readonly alternate: PublicPhotoMediaDto | null;
  readonly isVideo: boolean;
  readonly videoUnavailable: boolean;
  readonly onVideoError: () => void;
  readonly pausePlayback: () => void;
  readonly isPaused: boolean;
  readonly togglePlayback: () => void;
  readonly selectView: (view: ViewerView) => void;
  readonly onExploreObject?: (query: string, realm: CelestialCategoryId) => void;
  readonly headingLevel: "h1" | "h2";
}

const ViewerContext = createContext<ViewerContextValue | null>(null);

export interface ViewerProviderProps {
  readonly photo: PublishedPhotoDetailDto;
  readonly children: ReactNode;
  readonly onExploreObject?: (query: string, realm: CelestialCategoryId) => void;
  readonly headingLevel?: "h1" | "h2";
}

export function ViewerProvider({
  photo,
  children,
  onExploreObject,
  headingLevel = "h1",
}: ViewerProviderProps) {
  const [videoFailed, setVideoFailed] = useState(false);
  const [view, setView] = useState<ViewerView>("photo");
  const [paused, setPaused] = useState<boolean | null>(null);
  const reducedMotion = useReducedMotion();
  const isPaused = paused ?? reducedMotion;
  const details =
    photo.media.find((item) => item.kind === "annotated") ??
    photo.media.find((item) => item.kind !== "process");
  const files = photo.media.filter((item) => item.kind === "process");
  const webm = files.find((item) => item.mimeType === "video/webm");
  const mp4 = files.find((item) => item.mimeType === "video/mp4");
  const webp = files.find((item) => item.mimeType === "image/webp");
  const avif = files.find((item) => item.mimeType === "image/avif");
  const still = webp ?? avif ?? files.find((item) => item.mimeType.startsWith("image/"));
  const video = webm ?? mp4;
  const process = videoFailed ? (still ?? video) : (video ?? still);

  const companions = { details, process };
  const availableViews = viewOrder.filter((id) => id === "photo" || companions[id]);
  const media = view === "photo" ? null : (companions[view] ?? null);
  const isVideo = view === "process" && !videoFailed && Boolean(video);
  const videoUnavailable = view === "process" && videoFailed && !still;
  const videoAlternate = webm && mp4;
  const imageAlternate = webp && avif;
  const alternate =
    view === "process" ? ((isVideo ? videoAlternate : imageAlternate) ?? null) : null;
  const poster = isVideo
    ? (video?.thumbUrl ?? webp?.url ?? avif?.url ?? null)
    : media?.mimeType === "image/gif" && media.thumbUrl !== media.url
      ? media.thumbUrl
      : null;

  return (
    <ViewerContext.Provider
      value={{
        photo,
        view,
        availableViews,
        media,
        poster,
        isVideo,
        videoUnavailable,
        onVideoError: () => setVideoFailed(true),
        alternate,
        pausePlayback: () => setPaused(true),
        isPaused,
        togglePlayback: () => setPaused(!isPaused),
        selectView: (nextView) => {
          setVideoFailed(false);
          setView(nextView);
        },
        onExploreObject,
        headingLevel,
      }}
    >
      {children}
    </ViewerContext.Provider>
  );
}

export function useViewer(): ViewerContextValue {
  const ctx = useContext(ViewerContext);
  if (!ctx) {
    throw new Error("useViewer must be used within a ViewerProvider");
  }
  return ctx;
}
