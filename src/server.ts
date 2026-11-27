import { createApp } from "./api.js";

const port = Number(process.env.PORT || 3000);
if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error("PORT must be an integer between 1 and 65535");
const host = process.env.HOST || "127.0.0.1";
createApp().listen(port, host, () => {
  console.log(`Research Evidence Agent listening on http://${host}:${port}; local demo only, no authentication.`);
});
