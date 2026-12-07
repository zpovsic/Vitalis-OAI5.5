import path from "path";
import fs from "fs";
import { defineConfig, loadEnv, lazyPlugins } from "vite-plus";
import react from "@vitejs/plugin-react";
import { createVitalisApiMiddleware } from "./server/database";

const localDbPlugin = () => {
  const attachLocalDbMiddleware = (server: any) => {
    server.middlewares.use(createVitalisApiMiddleware(__dirname));
  };

  return {
    name: "local-db-plugin",
    configureServer: attachLocalDbMiddleware,
    configurePreviewServer: attachLocalDbMiddleware,
  };
};

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, ".", "");
  const openAiApiKey =
    env.VITE_OPENAI_API_KEY || env.OPENAI_API_KEY || env.VITE_API_KEY || env.API_KEY;
  return {
    staged: {
      "*": "vp check --fix",
    },
    fmt: {},
    lint: {
      jsPlugins: [{ name: "vite-plus", specifier: "vite-plus/oxlint-plugin" }],
      rules: { "vite-plus/prefer-vite-plus-imports": "error" },
      options: { typeAware: true, typeCheck: true },
    },
    base: "./", // Use relative paths so Electron file:// works
    server: {
      host: true,
      strictPort: false,
      port: 3002,
    },
    plugins: lazyPlugins(() => [react(), localDbPlugin()]),
    define: {
      "process.env.API_KEY": JSON.stringify(openAiApiKey),
      "process.env.OPENAI_API_KEY": JSON.stringify(openAiApiKey),
      __APP_VERSION__: JSON.stringify(
        JSON.parse(fs.readFileSync(path.resolve(__dirname, "package.json"), "utf-8")).version,
      ),
    },
    resolve: {
      alias: {
        "@": path.resolve(__dirname, "."),
      },
    },
  };
});
