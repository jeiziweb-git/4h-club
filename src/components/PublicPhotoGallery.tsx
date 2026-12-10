"use client";

import { useCallback, useEffect, useState } from "react";
import { ChevronLeft, ChevronRight, X } from "lucide-react";

export interface GalleryPhoto {
  id: number | string;
  url: string;
  alt: string;
  caption?: string | null;
}

export function PublicPhotoGallery({
  photos,
  heading = "Photo Gallery",
}: {
  photos: GalleryPhoto[];
  heading?: string;
}) {
  const [activeIndex, setActiveIndex] = useState<number | null>(null);

  const close = useCallback(() => setActiveIndex(null), []);
  const showPrev = useCallback(() => {
    setActiveIndex((prev) =>
      prev === null ? null : (prev - 1 + photos.length) % photos.length,
    );
  }, [photos.length]);
  const showNext = useCallback(() => {
    setActiveIndex((prev) =>
      prev === null ? null : (prev + 1) % photos.length,
    );
  }, [photos.length]);

  useEffect(() => {
    if (activeIndex === null) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        close();
      } else if (e.key === "ArrowLeft" && photos.length > 1) {
        e.preventDefault();
        showPrev();
      } else if (e.key === "ArrowRight" && photos.length > 1) {
        e.preventDefault();
        showNext();
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [activeIndex, close, photos.length, showNext, showPrev]);

  if (photos.length === 0) return null;

  const activePhoto = activeIndex !== null ? photos[activeIndex] ?? null : null;

  return (
    <section aria-label={heading} className="mt-8 border-t border-[#18382B]/15 pt-6">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-sm font-semibold uppercase tracking-[0.14em] text-[#18382B]">
          {heading}
        </h2>
        <span className="font-mono text-xs text-[#738269]">
          {photos.length} {photos.length === 1 ? "photo" : "photos"}
        </span>
      </div>

      <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {photos.map((photo, index) => (
          <figure key={photo.id} className="group flex flex-col">
            <button
              type="button"
              onClick={() => setActiveIndex(index)}
              aria-label={`View photo ${index + 1}: ${photo.alt}`}
              className="relative aspect-[4/3] w-full overflow-hidden rounded-sm border border-[#18382B]/15 bg-[#F6F5F0] focus:outline-none focus:ring-2 focus:ring-[#18382B]"
            >
              <img
                src={photo.url}
                alt={photo.alt}
                loading="lazy"
                className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
              />
            </button>
            {photo.caption && (
              <figcaption className="mt-1.5 text-xs leading-relaxed text-[#738269]">
                {photo.caption}
              </figcaption>
            )}
          </figure>
        ))}
      </div>

      {activePhoto && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Photo lightbox"
          className="fixed inset-0 z-[100] flex items-center justify-center bg-black/85 p-3 sm:p-6"
          onClick={(e) => {
            if (e.target === e.currentTarget) close();
          }}
        >
          <button
            type="button"
            onClick={close}
            aria-label="Close photo lightbox"
            className="absolute top-4 right-4 z-10 inline-flex h-10 w-10 items-center justify-center rounded-full bg-white/15 text-white transition-colors hover:bg-white/25"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>

          {photos.length > 1 && (
            <>
              <button
                type="button"
                onClick={showPrev}
                aria-label="Previous photo"
                className="absolute left-3 z-10 inline-flex h-11 w-11 items-center justify-center rounded-full bg-white/15 text-white transition-colors hover:bg-white/25 sm:left-6"
              >
                <ChevronLeft className="h-6 w-6" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={showNext}
                aria-label="Next photo"
                className="absolute right-3 z-10 inline-flex h-11 w-11 items-center justify-center rounded-full bg-white/15 text-white transition-colors hover:bg-white/25 sm:right-6"
              >
                <ChevronRight className="h-6 w-6" aria-hidden="true" />
              </button>
            </>
          )}

          <div className="flex max-h-[88vh] max-w-4xl flex-col items-center">
            <img
              src={activePhoto.url}
              alt={activePhoto.alt}
              className="max-h-[75vh] w-auto max-w-full rounded-sm object-contain"
            />
            {(activePhoto.caption || photos.length > 1) && (
              <div className="mt-3 text-center text-xs text-white/90">
                {activePhoto.caption && (
                  <p className="max-w-2xl text-sm">{activePhoto.caption}</p>
                )}
                {photos.length > 1 && activeIndex !== null && (
                  <p className="mt-1 font-mono text-[11px] text-white/65">
                    {activeIndex + 1} / {photos.length}
                  </p>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
