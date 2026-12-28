import { readFileSync } from "node:fs";
import { defineConfig, type Plugin } from "vite";

/**
 * Puts the Home Screen icon inside the page. iOS asks for the icon file without
 * the sign-in cookie, so Cloudflare Access answers with its login page, and the
 * shortcut gets a grey letter instead of the icon.
 */
const inlineTouchIcon: Plugin = {
  name: "inline-touch-icon",
  transformIndexHtml(html) {
    const file = "/apple-touch-icon.png";
    if (!html.includes(`href="${file}"`))
      throw new Error(`index.html has no link to ${file}`);
    const icon = readFileSync(`public${file}`, "base64");
    return html.replace(
      `href="${file}"`,
      `href="data:image/png;base64,${icon}"`,
    );
  },
};

export default defineConfig({
  plugins: [inlineTouchIcon],
  server: {
    host: "127.0.0.1",
    port: 5173,
    strictPort: true,
    watch: { ignored: ["**/public/audio/**"] },
  },
  build: { target: "es2022" },
});
