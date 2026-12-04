"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { SITE_MEDIA } from "@/lib/media";

const PILLARS = [
  {
    id: "head",
    num: "01",
    title: "EduKabuhayan",
    subtitle: "Head",
    description:
      "One of the four core programs of the 4-H Club Calapan City Federation, aligned with the Head pillar for practical agricultural and livelihood development.",
    image: SITE_MEDIA.handsSoil.src,
    alt: SITE_MEDIA.handsSoil.alt,
  },
  {
    id: "heart",
    num: "02",
    title: "EduKalinga",
    subtitle: "Heart",
    description:
      "One of the four core programs of the 4-H Club Calapan City Federation, aligned with the Heart pillar for community care and youth participation.",
    image: SITE_MEDIA.communityHarvest.src,
    alt: SITE_MEDIA.communityHarvest.alt,
  },
  {
    id: "hands",
    num: "03",
    title: "EduKalikasan",
    subtitle: "Hands",
    description:
      "One of the four core programs of the 4-H Club Calapan City Federation, aligned with the Hands pillar and Learning by Doing in community-based projects.",
    image: SITE_MEDIA.saplingPlanting.src,
    alt: SITE_MEDIA.saplingPlanting.alt,
  },
  {
    id: "health",
    num: "04",
    title: "EduKalusugan",
    subtitle: "Health",
    description:
      "One of the four core programs of the 4-H Club Calapan City Federation, aligned with the Health pillar for holistic youth and community well-being.",
    image: SITE_MEDIA.drrmCamp.src,
    alt: SITE_MEDIA.drrmCamp.alt,
  },
];

export function InteractiveFourHs() {
  const [activeIndex, setActiveIndex] = useState(0);
  const current = PILLARS[activeIndex];

  return (
    <div className="grid grid-cols-1 gap-10 lg:grid-cols-12 lg:items-center lg:gap-14">
      {/* Left: Oversized Interactive Typography Rows */}
      <div className="divide-y divide-[#172E23]/15 border-t border-b border-[#172E23]/15 lg:col-span-7">
        {PILLARS.map((pillar, idx) => {
          const active = idx === activeIndex;
          return (
            <button
              key={pillar.id}
              type="button"
              aria-pressed={active}
              onClick={() => setActiveIndex(idx)}
              onMouseEnter={() => setActiveIndex(idx)}
              className="group flex w-full items-center justify-between gap-4 py-5 text-left transition-colors sm:py-6"
            >
              <div className="flex items-baseline gap-4 sm:gap-6">
                <span
                  className={`font-mono text-xs font-semibold transition-colors ${
                    active ? "text-[#172E23]" : "text-[#202520]/40"
                  }`}
                >
                  {pillar.num}
                </span>
                <span
                  className={`display-lg font-semibold tracking-tight transition-colors ${
                    active
                      ? "text-[#172E23]"
                      : "text-[#202520]/30 group-hover:text-[#172E23]/75"
                  }`}
                >
                  {pillar.title}
                </span>
              </div>

              <span
                className={`rounded-full px-3 py-1 text-xs font-medium transition-colors ${
                  active
                    ? "bg-[#DCEB97] text-[#172E23]"
                    : "text-[#202520]/45 group-hover:text-[#172E23]"
                }`}
              >
                {pillar.subtitle}
              </span>
            </button>
          );
        })}
      </div>

      {/* Right: Dynamic Supporting Detail & Photograph */}
      <div className="lg:col-span-5">
        <div className="overflow-hidden rounded-2xl border border-[#172E23]/12 bg-white">
          <div className="editorial-image-zoom overflow-hidden">
            <img
              src={current.image}
              alt={current.alt}
              className="aspect-[16/10] w-full object-cover"
            />
          </div>
          <div className="p-6 sm:p-7">
            <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#828D6C]">
              {current.num} &mdash; {current.subtitle}
            </p>
            <p className="mt-2.5 text-base leading-relaxed text-[#202520]/85">
              {current.description}
            </p>
            <Link
              href="/about#four-core-programs"
              className="mt-5 inline-flex items-center gap-1.5 text-sm font-semibold text-[#172E23] hover:underline"
            >
              Explore the Four Core Programs
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
