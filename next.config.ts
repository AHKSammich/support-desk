import type { NextConfig } from "next";

const config: NextConfig = {
  // PGlite loads its own .wasm files, so it must not be bundled.
  serverExternalPackages: ["@electric-sql/pglite"],
  outputFileTracingIncludes: { "/**": ["./data/**"] },
};
export default config;
