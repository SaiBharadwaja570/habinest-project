import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import path from "path";
import tailwindcss from '@tailwindcss/vite'

export default defineConfig({
  base: "/",
  server: {proxy: {"/api": "http://127.0.0.1:8121", "/v1": "http://127.0.0.1:8132"}},
  plugins: [react(), tailwindcss(), {
    name: "require-visit-session",
    configureServer(server) {
      server.middlewares.use("/api/visits/book", async (req, res, next) => {
        if (req.method !== "POST") return next()
        try {
          const auth = await fetch("http://127.0.0.1:8121/api/user/", {
            headers: { cookie: req.headers.cookie || "" }
          })
          await auth.body?.cancel()
          if (auth.ok) return next()
          res.writeHead(auth.status).end()
        } catch { res.writeHead(503).end() }
      })
    }
  }],
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
});




