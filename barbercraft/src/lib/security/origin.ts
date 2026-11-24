/**
 * Verifikasi header Origin untuk mencegah CSRF pada endpoint mutasi.
 * Membandingkan Origin dengan Host / X-Forwarded-Host / APP_URL.
 */
export function verifySameOrigin(request: Request): boolean {
  const origin = request.headers.get("origin");
  if (!origin) return false;

  let originUrl: URL;
  try {
    originUrl = new URL(origin);
  } catch {
    return false;
  }

  const forwardedHost = request.headers.get("x-forwarded-host");
  const host = forwardedHost || request.headers.get("host");
  if (host && originUrl.host === host) {
    return true;
  }

  const appUrl =
    process.env.NEXT_PUBLIC_APP_URL || process.env.BETTER_AUTH_URL;
  if (appUrl) {
    try {
      const parsedApp = new URL(appUrl);
      if (originUrl.origin === parsedApp.origin) {
        return true;
      }
    } catch {
      // Ignore malformed env URL
    }
  }

  return false;
}

