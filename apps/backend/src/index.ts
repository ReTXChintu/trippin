import "@/lib/load-env";
import { readFileSync } from "node:fs";
import http from "node:http";
import https from "node:https";
import { createApp } from "@/app";
import { startSuiteOutboxWorker } from "@/modules/suite/services/suite-outbox.service";

const PORT = Number(process.env.PORT);
if (!Number.isInteger(PORT) || PORT <= 0) {
  throw new Error("PORT is not set — add it to the .env file at the repo root.");
}

const app = createApp();

// HTTPS straight from Node when a certificate is configured (e.g. Let's Encrypt for the duckdns
// hostname); otherwise plain HTTP, for local runs or behind a TLS-terminating reverse proxy.
const certPath = process.env.SSL_CERT_PATH?.trim();
const keyPath = process.env.SSL_KEY_PATH?.trim();
const readCertificate = () => ({ cert: readFileSync(certPath!), key: readFileSync(keyPath!) });
const secure = certPath && keyPath ? https.createServer(readCertificate(), app) : null;
const server = secure ?? http.createServer(app);
if (secure) {
  // A renewed certificate is picked up within half a day, without a restart.
  setInterval(() => {
    try {
      secure.setSecureContext(readCertificate());
    } catch (err) {
      console.error("Couldn't reload the certificate:", err instanceof Error ? err.message : err);
    }
  }, 12 * 60 * 60_000).unref();
}

server.listen(PORT, () => {
  console.log(`Backend listening on ${certPath && keyPath ? "https" : "http"}://localhost:${PORT}`);
  // Delivers queued SpendLog / InFrame events (single process: PM2 runs one backend instance).
  startSuiteOutboxWorker();
});

// As a container's first process, Node gets no default handling of these: without it a stop waits
// out its whole grace period and ends in a kill.
for (const signal of ["SIGTERM", "SIGINT"] as const) {
  process.once(signal, () => {
    server.close(() => process.exit(0));
    server.closeIdleConnections();
    setTimeout(() => process.exit(0), 10_000).unref();
  });
}
