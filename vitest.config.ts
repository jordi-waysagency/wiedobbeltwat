import { defineConfig } from "vitest/config";

// Losse config zodat de Cloudflare-plugin niet meedraait in de bot-test (pure logica, geen netwerk).
export default defineConfig({
  test: {
    include: ["test/**/*.test.ts"],
    environment: "node",
    testTimeout: 120_000,
  },
});
