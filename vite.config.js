// Builds the single, self-contained mabyte.html (all CSS and JS inline) from src/.
//   npm run dev    → dev server on http://localhost:5173/mabyte.html
//   npm run build  → dist/mabyte.html, the file users open from file://
import { defineConfig } from "vite";
import { viteSingleFile } from "vite-plugin-singlefile";

// Oldest browsers that support CSS light-dark(), which the theme tokens rely on.
// Targeting them stops the build from rewriting light-dark() into a fallback.
const browsers = ["chrome123", "edge123", "firefox120", "safari17.5"];

export default defineConfig({
  root: "src",
  publicDir: false,
  base: "./",
  plugins: [viteSingleFile({ removeViteModuleLoader: true })],
  server: { open: "/" },
  build: {
    target: browsers,
    cssTarget: browsers,
    outDir: "../dist",
    emptyOutDir: true,
    reportCompressedSize: false,
    rollupOptions: { input: "src/index.html" },
  },
});
