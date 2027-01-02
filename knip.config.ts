import type { KnipConfig } from "knip";

const config: KnipConfig = {
  entry: ["src/routes/**/*.tsx", "server/**/*.ts", "scripts/*.ts"],
  project: ["src/**/*.{ts,tsx}", "server/**/*.ts", "scripts/*.ts"],
  ignoreBinaries: ["pass-cli", "ffmpeg"],
  ignoreDependencies: [
    "@tanstack/router-plugin",
    "@testing-library/dom",
    "@testing-library/react",
    "web-vitals"
  ]
};

export default config;
