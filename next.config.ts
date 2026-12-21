import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Campaigns moved out of the Contacts tabs to its own page.
  async redirects() {
    return [
      { source: "/dashboard/contacts/campaigns", destination: "/dashboard/campaigns", permanent: false },
      { source: "/dashboard/contacts/campaigns/:path*", destination: "/dashboard/campaigns/:path*", permanent: false },
    ];
  },
  /* config options here */
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
