// Builds the single, self-contained html (all CSS and JS inline) from src/.
//   npm run dev    → dev server on http://localhost:5173/
//   npm run build  → dist/index.html
import { defineConfig } from "vite";
import tailwindcss from "@tailwindcss/vite";
import { viteSingleFile } from "vite-plugin-singlefile";

// Oldest browsers that support both CSS light-dark(), which the theme tokens rely on,
// and Tailwind CSS v4 (which needs Firefox 128). Targeting them stops the build from
// rewriting light-dark() into a fallback.
const browsers = ["chrome123", "edge123", "firefox128", "safari17.5"];

export default defineConfig({
  root: "src",
  publicDir: false,
  base: "./",
  plugins: [tailwindcss(), viteSingleFile({ removeViteModuleLoader: true })],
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
