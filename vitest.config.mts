import react from "@vitejs/plugin-react";
import tsconfigPaths from "vite-tsconfig-paths";
import { defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [tsconfigPaths(), react()],
  test: {
    environment: "happy-dom",
    // Node 26 ships a global `localStorage` that is `undefined` without
    // `--localstorage-file`, and it shadows happy-dom's implementation.
    execArgv: ["--no-webstorage"],
  },
});
