import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { getRateLimiter } from "@/lib/redis";

export async function proxy(request: NextRequest) {
  const ratelimit = getRateLimiter();
  if (!ratelimit) {
    return NextResponse.next();
  }

  const ip =
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
    request.headers.get("x-real-ip") ??
    "anonymous";

  try {
    const { success, limit, reset, remaining } = await ratelimit.limit(ip);

    if (!success) {
      return new NextResponse("Too Many Requests. Please wait a moment before trying again.", {
        status: 429,
        headers: {
          "X-RateLimit-Limit": limit.toString(),
          "X-RateLimit-Remaining": remaining.toString(),
          "X-RateLimit-Reset": reset.toString(),
          "Retry-After": Math.max(1, Math.ceil((reset - Date.now()) / 1000)).toString(),
        },
      });
    }

    const response = NextResponse.next();
    response.headers.set("X-RateLimit-Remaining", remaining.toString());
    return response;
  } catch (error) {
    // Degrade gracefully if Redis is temporarily unavailable
    console.warn("Rate limiter error, bypassing check:", error);
    return NextResponse.next();
  }
}

export const config = {
  matcher: ["/api/scrape/:path*", "/api/search/:path*"],
};