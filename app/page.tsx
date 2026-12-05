import { Suspense } from "react";
import type { Metadata } from "next";
import { headers } from "next/headers";
import CineFindClient, { type InitialQueryState } from "@/components/CineFindClient";
import {
  DEFAULT_REGION,
  detectRegionFromHeaders,
  isSupportedRegion,
} from "@/lib/constants";
import { resolveShareMetadata } from "@/lib/share-metadata";

function firstString(value: string | string[] | undefined): string {
  if (Array.isArray(value)) return value[0] ?? "";
  return value ?? "";
}

export async function generateMetadata({
  searchParams,
}: Pick<PageProps<"/">, "searchParams">): Promise<Metadata> {
  const params = await searchParams;
  const meta = resolveShareMetadata({
    url: firstString(params.url),
    q: firstString(params.q),
    p1: firstString(params.p1),
    p2: firstString(params.p2),
    region: firstString(params.region),
    streamable: firstString(params.streamable),
    unavailable: firstString(params.unavailable),
    genre: firstString(params.genre),
    lang: firstString(params.lang),
  });

  return {
    title: meta.title,
    description: meta.description,
    alternates: {
      canonical: meta.canonicalPath,
    },
    openGraph: {
      title: meta.title,
      description: meta.description,
      url: meta.canonicalPath,
      siteName: "CineFind",
      type: "website",
      images: [
        {
          url: meta.ogImagePath,
          width: 1200,
          height: 630,
          type: "image/png",
          alt: meta.title,
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title: meta.title,
      description: meta.description,
      images: [meta.ogImagePath],
    },
  };
}

async function CineFindWithSearchParams({
  searchParams,
}: Pick<PageProps<"/">, "searchParams">) {
  const [params, requestHeaders] = await Promise.all([searchParams, headers()]);

  const rawRegionParam = firstString(params.region);
  const hasExplicitRegion = isSupportedRegion(rawRegionParam);
  const serverGeo = detectRegionFromHeaders(requestHeaders);

  const resolvedInitialRegion = hasExplicitRegion
    ? rawRegionParam.trim().toUpperCase()
    : serverGeo.region ?? DEFAULT_REGION;

  const providersRaw = firstString(params.providers);
  const availabilityFilter: InitialQueryState["availabilityFilter"] =
    firstString(params.unavailable) === "1"
      ? "unavailable"
      : firstString(params.streamable) === "1"
      ? "streamable"
      : "all";

  const initialState: InitialQueryState = {
    region: resolvedInitialRegion,
    hasExplicitRegion,
    hasServerGeo: serverGeo.hasCountryHeader,
    providers: providersRaw
      ? providersRaw
          .split(",")
          .map((p) => p.trim())
          .filter(Boolean)
      : [],
    availabilityFilter,
    useMySubscriptions: firstString(params.mysubs) === "1",
    sortBy: firstString(params.sort) || "default",
    selectedGenre: firstString(params.genre) || "all",
    selectedLanguage: firstString(params.lang) || "all",
    listUrl: firstString(params.url),
    searchQuery: firstString(params.q),
    partyUrl1: firstString(params.p1),
    partyUrl2: firstString(params.p2),
  };

  return <CineFindClient initialState={initialState} />;
}

function CineFindFallback() {
  return (
    <div className="min-h-screen bg-gray-950 text-gray-100 flex items-center justify-center">
      <div className="flex items-center gap-3 text-sm text-gray-400">
        <div className="animate-spin rounded-full h-4 w-4 border-2 border-blue-500 border-t-transparent" />
        <span>Loading CineFind...</span>
      </div>
    </div>
  );
}

export default function HomePage({ searchParams }: PageProps<"/">) {
  return (
    <Suspense fallback={<CineFindFallback />}>
      <CineFindWithSearchParams searchParams={searchParams} />
    </Suspense>
  );
}
