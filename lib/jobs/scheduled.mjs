// Only the scheduled workflow can request a fresh export. It never supplies
// listings, source URLs, credentials or a destination.
import { createRemoteJWKSet, jwtVerify } from "jose";
import { gzipSync, gunzipSync } from "node:zlib";
import { Buffer } from "node:buffer";
import { validateRows } from "./public-export.mjs";

const issuer = "https://token.actions.githubusercontent.com";
const github = createRemoteJWKSet(new URL(issuer + "/.well-known/jwks"));
const repository = "UrielJMendoza/TechInternshipMadeEasy-TIME-";
const ref = "refs/heads/claude/internship-tracker-app-05orfv";
const workflow = repository + "/.github/workflows/refresh-feed.yml@" + ref;

export async function allowRefresh(token, keys = github) {
  if (!token || token.length > 8192) return false;
  try {
    const { payload } = await jwtVerify(token, keys, {
      issuer, audience: "https://timley.dev/api/internal/refresh-feed", algorithms: ["RS256"],
      maxTokenAge: "5m", requiredClaims: ["exp", "iat"],
    });
    return payload.repository_id === "1294237086" && payload.repository_owner_id === "184673494"
      && payload.repository === repository && payload.ref === ref && payload.workflow_ref === workflow
      && (!payload.job_workflow_ref || payload.job_workflow_ref === workflow)
      && ["schedule", "workflow_dispatch"].includes(payload.event_name);
  } catch {
    return false;
  }
}

const ttl = 48 * 3600;
const pieceSize = 750_000;
const maxPieces = 24;
const head = "published";
const pieceKey = (version, index) => version + "/" + index;

async function digest(bytes) {
  return Buffer.from(await crypto.subtle.digest("SHA-256", bytes)).toString("hex");
}

// Publish the pointer last. Missing chunks, cache eviction or a failed write
// leave readers with their last verified copy or the deployment's bundle.
export async function publishExport(cache, snapshot, minimumRows) {
  validateRows(snapshot.rows, { minimumRows });
  const bytes = gzipSync(JSON.stringify(snapshot));
  const version = await digest(bytes);
  const encoded = bytes.toString("base64");
  const count = Math.ceil(encoded.length / pieceSize);
  if (count > maxPieces) throw new Error("oversize");
  await Promise.all(Array.from({ length: count }, async (_, i) => {
    const key = pieceKey(version, i);
    const part = encoded.slice(i * pieceSize, (i + 1) * pieceSize);
    await cache.set(key, part, { ttl, name: "Timley public jobs" });
    if (await cache.get(key) !== part) throw new Error("cache_write_failed");
  }));
  const current = await cache.get(head);
  if (current?.capturedAt >= snapshot.capturedAt) return;
  await cache.set(head, { version, capturedAt: snapshot.capturedAt, count }, { ttl: ttl - 60, name: "Timley latest export" });
  if ((await cache.get(head))?.version !== version) throw new Error("publish_failed");
}

export async function readExport(cache, newerThan, minimumRows) {
  const info = await cache.get(head);
  if (!info || !Number.isInteger(info.count) || info.count < 1 || info.count > maxPieces ||
      !/^[a-f0-9]{64}$/.test(info.version) || !(Date.parse(info.capturedAt) > Date.parse(newerThan)) ||
      Date.parse(info.capturedAt) > Date.now()) return null;
  const parts = await Promise.all(Array.from({ length: info.count }, (_, i) => cache.get(pieceKey(info.version, i))));
  if (!parts.every(part => typeof part === "string" && part.length <= pieceSize)) return null;
  const bytes = Buffer.from(parts.join(""), "base64");
  if (await digest(bytes) !== info.version) return null;
  const snapshot = JSON.parse(gunzipSync(bytes, { maxOutputLength: 40_000_000 }).toString());
  if (snapshot.capturedAt !== info.capturedAt) return null;
  validateRows(snapshot.rows, { minimumRows });
  return snapshot;
}
