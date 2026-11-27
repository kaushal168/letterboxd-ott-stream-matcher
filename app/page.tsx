import { Suspense } from "react";
import CineFindClient, { type InitialQueryState } from "@/components/CineFindClient";
import { normalizeRegion } from "@/lib/constants";

function firstString(value: string | string[] | undefined): string {
  if (Array.isArray(value)) return value[0] ?? "";
  return value ?? "";
}

async function CineFindWithSearchParams({
  searchParams,
}: Pick<PageProps<"/">, "searchParams">) {
  const params = await searchParams;

  const providersRaw = firstString(params.providers);
  const availabilityFilter: InitialQueryState["availabilityFilter"] =
    firstString(params.unavailable) === "1"
      ? "unavailable"
      : firstString(params.streamable) === "1"
      ? "streamable"
      : "all";

  const initialState: InitialQueryState = {
    region: normalizeRegion(firstString(params.region)),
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
