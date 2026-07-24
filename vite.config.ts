import path from "path";
import fs from "fs";
import { defineConfig, loadEnv, lazyPlugins } from "vite-plus";
import react from "@vitejs/plugin-react";

const localDbPlugin = () => {
  const dbPath = path.resolve(__dirname, "history_db.json");
  return {
    name: "local-db-plugin",
    configureServer(server: any) {
      server.middlewares.use((req: any, res: any, next: any) => {
        if (req.url?.startsWith("/api/history")) {
          if (!fs.existsSync(dbPath)) {
            fs.writeFileSync(dbPath, JSON.stringify({}));
          }

          if (req.method === "GET") {
            const data = fs.readFileSync(dbPath, "utf-8");
            res.setHeader("Content-Type", "application/json");
            res.end(data);
            return;
          }

          if (req.method === "POST") {
            let body = "";
            req.on("data", (chunk: any) => {
              body += chunk.toString();
            });
            req.on("end", () => {
              try {
                const newItem = JSON.parse(body);
                const fileData = JSON.parse(fs.readFileSync(dbPath, "utf-8"));
                const profileId = newItem.profileId;

                if (!fileData[profileId]) fileData[profileId] = [];
                // Only add if not already present
                if (!fileData[profileId].find((i: any) => i.id === newItem.id)) {
                  fileData[profileId].push(newItem);
                }
                fs.writeFileSync(dbPath, JSON.stringify(fileData, null, 2));
                res.statusCode = 200;
                res.end(JSON.stringify({ success: true }));
              } catch (e) {
                res.statusCode = 500;
                res.end("Error processing data");
              }
            });
            return;
          }

          if (req.method === "DELETE") {
            const url = new URL(req.url, `http://${req.headers.host}`);
            const profileId = url.searchParams.get("profileId");
            const itemId = url.searchParams.get("itemId");
            if (profileId) {
              const fileData = JSON.parse(fs.readFileSync(dbPath, "utf-8"));
              if (itemId) {
                // Delete single item
                if (fileData[profileId]) {
                  fileData[profileId] = fileData[profileId].filter((i: any) => i.id !== itemId);
                }
              } else {
                // Clear all for this profile
                fileData[profileId] = [];
              }
              fs.writeFileSync(dbPath, JSON.stringify(fileData, null, 2));
            }
            res.statusCode = 200;
            res.end(JSON.stringify({ success: true }));
            return;
          }
        }
        next();
      });
    },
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
