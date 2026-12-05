import { defineConfig } from "vite";

const previewHost = process.env.PREVIEW_HOST;

export default defineConfig({
  // Relative asset paths, so the built site works on GitHub Pages
  // whether it is served from / or from /<repo>/.
  base: "./",
  server: {
    host: "0.0.0.0",
    port: 3000,
    strictPort: true,
    allowedHosts: previewHost ? [previewHost, "localhost", "127.0.0.1"] : undefined,
  },
});
