import { defineConfig, loadEnv } from "vite";

export default defineConfig(({ command, mode, isPreview }) => {
  const env = command === "serve" && !isPreview ? loadEnv(mode, process.cwd(), "TELEGRAM_") : {};
  return {
    base: "./",
    define: {
      __TELEGRAM_DEV_API_ID__: JSON.stringify(env.TELEGRAM_API_ID ?? ""),
      __TELEGRAM_DEV_API_HASH__: JSON.stringify(env.TELEGRAM_API_HASH ?? ""),
    },
    optimizeDeps: { exclude: ["@mtcute/wasm"] },
    build: { rollupOptions: { input: { editor: "index.html", telegramCheck: "telegram-check.html" } } },
  };
});
