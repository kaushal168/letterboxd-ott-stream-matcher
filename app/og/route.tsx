import { ImageResponse } from "next/og";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { REGIONS, VALID_REGION_CODES } from "@/lib/constants";

let cachedLogoDataUrl: Promise<string | null> | null = null;

function getLogoDataUrl(): Promise<string | null> {
  if (!cachedLogoDataUrl) {
    cachedLogoDataUrl = readFile(join(process.cwd(), "public", "icon-192.png"))
      .then((buf) => `data:image/png;base64,${buf.toString("base64")}`)
      .catch(() => null);
  }
  return cachedLogoDataUrl;
}

function clampText(value: string | null, fallback: string, maxLen: number): string {
  const clean = (value || "").replace(/\s+/g, " ").trim();
  if (!clean) return fallback;
  return clean.length <= maxLen ? clean : `${clean.slice(0, maxLen - 1).trimEnd()}…`;
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const mode = searchParams.get("mode") || "home";
  const badgeParam = searchParams.get("badge");
  const labelParam = searchParams.get("label");
  const filterParam = searchParams.get("filter");
  const rawRegion = (searchParams.get("region") || "").trim().toUpperCase();

  const regionInfo = VALID_REGION_CODES.has(rawRegion)
    ? REGIONS.find((r) => r.code === rawRegion) ?? null
    : null;

  const badge = clampText(
    badgeParam,
    mode === "party"
      ? "WATCH PARTY OVERLAP"
      : mode === "search"
      ? "STREAMING SEARCH"
      : mode === "list"
      ? "LETTERBOXD LIST"
      : "LETTERBOXD OTT MATCHER",
    32
  );

  const heading = clampText(
    labelParam,
    "Where to Watch Your Watchlist",
    60
  );

  const filterBadge = filterParam ? clampText(filterParam, "", 24) : "";

  const subtitle =
    mode === "party"
      ? `Shared Letterboxd movies streaming${
          regionInfo ? ` in ${regionInfo.label}` : " across 6 countries"
        } on Netflix, Prime Video, JioHotstar & more.`
      : mode === "list"
      ? `Check real-time OTT platforms${
          regionInfo ? ` in ${regionInfo.label}` : " across 6 countries"
        } powered by TMDB & JustWatch.`
      : mode === "search"
      ? `Live streaming availability${
          regionInfo ? ` in ${regionInfo.label}` : " across 6 countries"
        } on CineFind.`
      : "Instant OTT streaming availability across India, USA, UK, Canada, Australia & France.";

  const logoSrc = await getLogoDataUrl();
  const accentColor =
    mode === "party" ? "#a855f7" : mode === "search" ? "#10b981" : "#3b82f6";

  const platforms = ["Netflix", "Prime Video", "JioHotstar", "Apple TV", "Max", "MUBI"];

  return new ImageResponse(
    (
      <div
        style={{
          width: "1200px",
          height: "630px",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          backgroundColor: "#030712",
          backgroundImage:
            "radial-gradient(circle at 12% 15%, rgba(37, 99, 235, 0.28), transparent 45%), radial-gradient(circle at 88% 85%, rgba(147, 51, 234, 0.24), transparent 45%)",
          color: "#f8fafc",
          padding: "56px 64px",
          fontFamily: "system-ui, -apple-system, Segoe UI, Roboto, sans-serif",
        }}
      >
        {/* Top bar: Brand + Region/Filter Pills */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            width: "100%",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "18px" }}>
            {logoSrc ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={logoSrc}
                alt="CineFind"
                width={64}
                height={64}
                style={{
                  borderRadius: "16px",
                  border: "1px solid rgba(148, 163, 184, 0.28)",
                }}
              />
            ) : null}
            <div style={{ display: "flex", flexDirection: "column" }}>
              <span
                style={{
                  fontSize: "34px",
                  fontWeight: 800,
                  letterSpacing: "-0.02em",
                  color: "#ffffff",
                }}
              >
                CineFind
              </span>
              <span
                style={{
                  fontSize: "18px",
                  color: "#94a3b8",
                }}
              >
                cinefind-ott.vercel.app
              </span>
            </div>
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
            {filterBadge ? (
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  padding: "10px 20px",
                  borderRadius: "9999px",
                  backgroundColor: "rgba(16, 185, 129, 0.16)",
                  border: "1px solid rgba(52, 211, 153, 0.45)",
                  color: "#6ee7b7",
                  fontSize: "20px",
                  fontWeight: 700,
                }}
              >
                {filterBadge}
              </div>
            ) : null}

            <div
              style={{
                display: "flex",
                alignItems: "center",
                padding: "10px 22px",
                borderRadius: "9999px",
                backgroundColor: "rgba(30, 41, 59, 0.85)",
                border: "1px solid rgba(148, 163, 184, 0.3)",
                color: "#e2e8f0",
                fontSize: "20px",
                fontWeight: 700,
              }}
            >
              {regionInfo ? `${regionInfo.label} (${regionInfo.code})` : "6 Countries"}
            </div>
          </div>
        </div>

        {/* Center hero copy */}
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            gap: "18px",
            maxWidth: "1020px",
          }}
        >
          <div
            style={{
              display: "flex",
              alignItems: "center",
              alignSelf: "flex-start",
              padding: "8px 18px",
              borderRadius: "9999px",
              backgroundColor: "rgba(15, 23, 42, 0.9)",
              border: `1px solid ${accentColor}`,
              color: "#e2e8f0",
              fontSize: "18px",
              fontWeight: 700,
              letterSpacing: "0.08em",
            }}
          >
            {badge}
          </div>

          <div
            style={{
              fontSize: heading.length > 34 ? "54px" : "64px",
              fontWeight: 800,
              lineHeight: 1.12,
              letterSpacing: "-0.025em",
              color: "#ffffff",
              display: "flex",
            }}
          >
            {heading}
          </div>

          <div
            style={{
              fontSize: "26px",
              lineHeight: 1.38,
              color: "#cbd5e1",
              display: "flex",
            }}
          >
            {subtitle}
          </div>
        </div>

        {/* Bottom strip: supported platforms */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            borderTop: "1px solid rgba(148, 163, 184, 0.2)",
            paddingTop: "24px",
            width: "100%",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
            {platforms.map((platform) => (
              <div
                key={platform}
                style={{
                  display: "flex",
                  padding: "8px 16px",
                  borderRadius: "10px",
                  backgroundColor: "rgba(30, 41, 59, 0.72)",
                  border: "1px solid rgba(148, 163, 184, 0.2)",
                  color: "#cbd5e1",
                  fontSize: "18px",
                  fontWeight: 600,
                }}
              >
                {platform}
              </div>
            ))}
          </div>

          <div
            style={{
              display: "flex",
              fontSize: "18px",
              fontWeight: 600,
              color: "#93c5fd",
            }}
          >
            TMDB + JustWatch Data
          </div>
        </div>
      </div>
    ),
    {
      width: 1200,
      height: 630,
      headers: {
        "Cache-Control": "public, max-age=3600, s-maxage=86400, stale-while-revalidate=604800",
      },
    }
  );
}
