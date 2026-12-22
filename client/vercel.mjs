// Build-time Vercel configuration. Never route public preview builds to owner data.
const production = process.env.VERCEL_ENV === "production";
const origin = process.env.OPSBUNKER_API_ORIGIN;
if (production && !/^https:\/\/[a-z0-9-]+\.onrender\.com$/.test(origin ?? "")) {
  throw new Error(
    "Set OPSBUNKER_API_ORIGIN to the verified Render HTTPS origin without a trailing slash.",
  );
}

export const config = {
  framework: "vite",
  buildCommand: "npm run build",
  outputDirectory: "dist",
  rewrites: [
    ...(production
      ? [{ source: "/api/:path*", destination: `${origin}/api/:path*` }]
      : []),
    {
      source: "/((?!api/|assets/|favicon\\.ico).*)",
      destination: "/index.html",
    },
  ],
  headers: [
    {
      source: "/(.*)",
      headers: [
        { key: "X-Content-Type-Options", value: "nosniff" },
        { key: "Referrer-Policy", value: "no-referrer" },
        { key: "X-Frame-Options", value: "DENY" },
        {
          key: "Content-Security-Policy",
          value:
            "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'",
        },
      ],
    },
  ],
};
