import type { Metadata } from "next";

export const SITE_URL = "https://4hclubcalapan.org";
export const SITE_NAME = "4-H Club Calapan City Federation";
export const SITE_SHORT_NAME = "4-H Calapan";
export const HOME_TITLE =
  "4-H Club Calapan City Federation | Angat Kabataan, Sakalapan!";
export const DEFAULT_DESCRIPTION =
  "Discover the 4-H Club Calapan City Federation, empowering Filipino youth through agriculture, leadership, community service, and sustainable development in Calapan City, Oriental Mindoro.";

export const DEFAULT_OG_IMAGE = {
  url: "/images/og-4hweb.png",
  width: 1731,
  height: 909,
  alt: "4-H Club Calapan City Federation — Angat Kabataan, Sakalapan!",
} as const;

export interface BuildPageMetadataInput {
  title: string;
  description: string;
  path: string;
  absoluteTitle?: boolean;
  type?: "website" | "article";
  image?: {
    url: string;
    width?: number;
    height?: number;
    alt?: string;
  } | null;
  noIndex?: boolean;
}

/**
 * Builds consistent Next.js Metadata with canonical URLs, Open Graph,
 * Twitter summary_large_image cards, and robots directives.
 */
export function buildPageMetadata({
  title,
  description,
  path,
  absoluteTitle = false,
  type = "website",
  image,
  noIndex = false,
}: BuildPageMetadataInput): Metadata {
  const fullTitle = absoluteTitle ? title : `${title} | ${SITE_SHORT_NAME}`;
  const ogImage = image?.url
    ? {
        url: image.url,
        ...(image.width ? { width: image.width } : {}),
        ...(image.height ? { height: image.height } : {}),
        alt: image.alt ?? title,
      }
    : DEFAULT_OG_IMAGE;

  return {
    title: absoluteTitle ? { absolute: title } : title,
    description,
    alternates: {
      canonical: path,
    },
    openGraph: {
      title: fullTitle,
      description,
      url: path,
      siteName: SITE_NAME,
      locale: "en_PH",
      type,
      images: [ogImage],
    },
    twitter: {
      card: "summary_large_image",
      title: fullTitle,
      description,
      images: [ogImage.url],
    },
    robots: noIndex
      ? { index: false, follow: false }
      : { index: true, follow: true },
  };
}
