import path from "node:path";

import { storybookTest } from "@storybook/addon-vitest/vitest-plugin";
import { playwright } from "@vitest/browser-playwright";
import { defineConfig, mergeConfig } from "vitest/config";

import storybookViteConfig from "./src/storybook/vite.config.ts";

export default defineConfig({
  test: {
    projects: [
      mergeConfig(
        storybookViteConfig,
        defineConfig({
          plugins: [
            storybookTest({
              configDir: path.join(import.meta.dirname, "src/storybook")
            })
          ],
          test: {
            name: "storybook",
            dir: path.join(import.meta.dirname, "src"),
            browser: {
              enabled: true,
              headless: true,
              provider: playwright(),
              instances: [{ browser: "chromium" }]
            }
          }
        })
      ),
      mergeConfig(
        storybookViteConfig,
        defineConfig({
          test: {
            name: "unit",
            dir: path.join(import.meta.dirname, "src"),
            include: ["**/*.test.ts"],
            exclude: ["**/*.browser.test.ts"],
            environment: "node"
          }
        })
      ),
      mergeConfig(
        storybookViteConfig,
        defineConfig({
          test: {
            name: "dom",
            dir: path.join(import.meta.dirname, "src"),
            include: ["**/*.browser.test.ts"],
            browser: {
              enabled: true,
              headless: true,
              provider: playwright({
                // Lets the audio tests start playback without a user gesture
                launchOptions: {
                  args: ["--autoplay-policy=no-user-gesture-required"]
                }
              }),
              instances: [
                { browser: "chromium", viewport: { width: 1000, height: 800 } }
              ]
            }
          }
        })
      )
    ]
  }
});
