// The client the apps copy in to use the admin panel's connectors. One file, no
// dependencies, Node 20 or newer. It reads CONNECT_URL and CONNECT_TOKEN, which
// the panel writes into the app's env file.
//
//   import { connect } from "./connect.js";
//   const connector = connect();
//   await connector.mail.send({ to: "a@b.c", subject: "Hi", text: "Hello" }, { user: userId });
//   const { text } = await connector.ai.generate({ messages: [{ role: "user", content: "Hi" }] });
//
// The app never learns which provider served it, and doesn't need to.

export class ConnectorError extends Error {
  constructor(
    message: string,
    /** The HTTP status, or 0 when the panel couldn't be reached. */
    readonly status: number,
    /** unauthorized, forbidden, limit, user_limit, bad_request, refused, no_provider, providers_failed, cancelled, unreachable... */
    readonly code: string,
    /** Seconds to wait, when the panel said so. */
    readonly retryAfter?: number,
  ) {
    super(message);
    this.name = "ConnectorError";
  }
}

// --- Mail ------------------------------------------------------------------------

export interface MailMessage {
  to: string | string[];
  cc?: string | string[];
  bcc?: string | string[];
  subject: string;
  text?: string;
  html?: string;
  replyTo?: string;
  /** The name people see, e.g. "Trippin". The address is the panel's. */
  fromName?: string;
  attachments?: { filename: string; contentType?: string; base64: string }[];
}

// --- AI --------------------------------------------------------------------------

export type AiPart = { type: "text"; text: string } | { type: "file"; mimeType: string; data: string; name?: string };
export interface AiToolCall {
  id: string;
  name: string;
  arguments: Record<string, unknown>;
  /** Send it back as it came (Gemini needs it). */
  signature?: string;
}
export type AiMessage =
  | { role: "system"; content: string }
  | { role: "user"; content: string | AiPart[] }
  | { role: "assistant"; content?: string; toolCalls?: AiToolCall[] }
  | { role: "tool"; toolCallId: string; name: string; content: string };

export interface AiRequest {
  /** fast (cheap, quick) or smart. The panel picks the model. Default fast. */
  tier?: "fast" | "smart";
  messages: AiMessage[];
  /** Tools the model may call. The app runs them and sends the results back as "tool" messages. */
  tools?: { name: string; description: string; parameters: Record<string, unknown> }[];
  /** Answer as JSON (to this JSON schema, if given): read it from `json`. */
  json?: true | { schema: Record<string, unknown> };
  /** Let the model search the web. Not together with tools. */
  webSearch?: boolean;
  maxTokens?: number;
  temperature?: number;
  /** The app's user's own key, for this call instead of the owner's. Not counted against the limits. */
  own?: { type: "gemini" | "openai" | "anthropic"; apiKey: string; model?: string };
}
export interface AiAnswer {
  text: string;
  json?: unknown;
  toolCalls: AiToolCall[];
  finish: "stop" | "tools" | "length" | "other";
  provider: string;
  model: string;
  usage: { input: number; output: number };
}
export interface TranscribeRequest {
  /** The recording, as base64. */
  audio: string;
  mimeType: string;
  language?: string;
  /** Names and words to expect. */
  prompt?: string;
  own?: { type: "gemini" | "openai"; apiKey: string; model?: string };
}

// --- Push and faces ---------------------------------------------------------------------

export interface PushMessage {
  /** Firebase tokens of the phones, 1 to 500. */
  tokens: string[];
  notification?: { title?: string; body?: string; image?: string };
  /** Strings only, as Firebase wants. */
  data?: Record<string, string>;
  android?: { priority?: "normal" | "high"; channelId?: string; collapseKey?: string; ttlSeconds?: number };
}
export interface PushResult {
  sent: number;
  failed: number;
  /** Tokens Firebase says are gone: forget them. */
  invalidTokens: string[];
  provider: string;
}
export interface Face {
  embedding: number[];
  score: number | null;
  box: number[] | null;
}

// --- Jobs ------------------------------------------------------------------------------

export type JobState = "draft" | "queued" | "running" | "done" | "failed" | "cancelled";
export interface Job {
  id: string;
  kind: string;
  input: unknown;
  state: JobState;
  files: { name: string; size: number }[];
  outputs: { name: string; size: number }[];
  progress: number;
  note: string | null;
  result: unknown;
  error: string | null;
  attempts: number;
  createdAt: string;
  updatedAt: string;
  finishedAt: string | null;
}
/** A file to send: bytes, a Blob, or a path on this machine. */
export type FileBody = Uint8Array | Blob | { path: string };

export interface CallOptions {
  /** The app's own user it is for: their own daily limit applies. Sent as is, kept only as a hash. */
  user?: string;
  /** The same key within a day gives the first answer again instead of doing it twice. */
  idempotencyKey?: string;
}

export interface ConnectOptions {
  url?: string;
  token?: string;
  /** Per try, for quick calls. AI and transcription get 3 minutes. Default 30 s. */
  timeoutMs?: number;
  /** Tries for a failure that may pass (the panel unreachable, a 502 or 503). Default 3. */
  tries?: number;
}

interface Request {
  method?: string;
  body?: unknown;
  /** Sent as is, not as JSON. */
  raw?: Blob | Uint8Array;
  call?: CallOptions;
  timeoutMs?: number;
  /** Only calls that can't do anything twice are retried without a key. */
  retry?: boolean;
}

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function blobOf(file: FileBody): Promise<Blob | Uint8Array> {
  if (file instanceof Uint8Array || file instanceof Blob) return file;
  const fs = await import("node:fs");
  return fs.openAsBlob(file.path);
}

export function connect(options: ConnectOptions = {}) {
  const url = (options.url ?? process.env.CONNECT_URL ?? "").replace(/\/+$/, "");
  const token = options.token ?? process.env.CONNECT_TOKEN ?? "";
  const timeoutMs = options.timeoutMs ?? 30_000;
  const tries = Math.max(1, options.tries ?? 3);

  async function send(path: string, r: Request = {}): Promise<Response> {
    if (!url || !token) throw new ConnectorError("CONNECT_URL and CONNECT_TOKEN aren't set", 0, "not_configured");
    const method = r.method ?? (r.body === undefined && !r.raw ? "GET" : "POST");
    // One key for every try, so a retry after a lost answer can't do it twice.
    const key = r.call?.idempotencyKey ?? (method === "POST" ? crypto.randomUUID() : undefined);
    for (let attempt = 1; ; attempt++) {
      let response: Response;
      try {
        response = await fetch(`${url}${path}`, {
          method,
          headers: {
            authorization: `Bearer ${token}`,
            ...(r.raw ? { "content-type": "application/octet-stream" } : r.body !== undefined ? { "content-type": "application/json" } : {}),
            ...(key ? { "idempotency-key": key } : {}),
            ...(r.call?.user ? { "x-connect-user": r.call.user } : {}),
          },
          body: (r.raw ?? (r.body !== undefined ? JSON.stringify(r.body) : undefined)) as RequestInit["body"],
          signal: AbortSignal.timeout(r.timeoutMs ?? timeoutMs),
        });
      } catch {
        if (r.retry !== false && attempt < tries) {
          await wait(500 * 2 ** attempt);
          continue;
        }
        throw new ConnectorError("The admin panel's connectors couldn't be reached", 0, "unreachable");
      }
      if (response.ok) return response;
      const answer = (await response.json().catch(() => ({}))) as { error?: string; code?: string };
      if ((response.status === 502 || response.status === 503) && r.retry !== false && attempt < tries) {
        await wait(1000 * 2 ** attempt);
        continue;
      }
      const after = Number(response.headers.get("retry-after"));
      throw new ConnectorError(answer.error ?? `The connectors answered ${response.status}`, response.status, answer.code ?? "error", Number.isFinite(after) && after > 0 ? after : undefined);
    }
  }
  const json = async <T>(path: string, r: Request = {}): Promise<T> => (await send(path, r)).json() as Promise<T>;
  const id = (s: string) => encodeURIComponent(s);
  /** Saves a download to a path, or gives the bytes. */
  async function download(path: string, to?: string): Promise<Uint8Array | void> {
    const response = await send(path, { timeoutMs: 30 * 60_000, retry: false });
    if (!to) return new Uint8Array(await response.arrayBuffer());
    const [fs, { Readable }, { pipeline }] = await Promise.all([import("node:fs"), import("node:stream"), import("node:stream/promises")]);
    await pipeline(Readable.fromWeb(response.body as never), fs.createWriteStream(to));
  }
  const upload = async (path: string, file: FileBody) => json<{ name: string; size: number }>(path, { method: "PUT", raw: await blobOf(file), timeoutMs: 30 * 60_000, retry: false });

  const AI_MS = 180_000;
  return {
    mail: {
      /** Sends one mail. Resolves once a provider has taken it. */
      send: (message: MailMessage, call?: CallOptions) => json<{ id: string; provider: string; accepted: number; rejected: number }>("/mail/send", { body: message, call }),
    },
    ai: {
      /** One answer. If it asks for tools, run them and call again with the results added. */
      generate: (request: AiRequest, call?: CallOptions) => json<AiAnswer>("/ai/generate", { body: request, call, timeoutMs: AI_MS }),
      /** Speech to text. */
      transcribe: (request: TranscribeRequest, call?: CallOptions) => json<{ text: string; provider: string; model: string }>("/ai/transcribe", { body: request, call, timeoutMs: AI_MS }),
    },
    push: {
      /** Sends one notification to up to 500 phones. */
      send: (message: PushMessage, call?: CallOptions) => json<PushResult>("/push/send", { body: message, call }),
    },
    faces: {
      /** Every face in a photo, with its embedding. */
      extract: (photo: { image: string; mimeType: "image/jpeg" | "image/png" | "image/webp" }, call?: CallOptions) =>
        json<{ faces: Face[]; provider: string }>("/faces/extract", { body: photo, call, timeoutMs: AI_MS }),
    },
    /** Long work done by a worker (narrating a book): create, add files, start, then check back. */
    jobs: {
      create: (kind: string, input?: unknown, call?: CallOptions) => json<Job>("/jobs", { body: { kind, input }, call }),
      addFile: (jobId: string, name: string, file: FileBody) => upload(`/jobs/${id(jobId)}/files/${id(name)}`, file),
      start: (jobId: string) => json<Job>(`/jobs/${id(jobId)}/start`, { method: "POST", body: {} }),
      get: (jobId: string) => json<Job>(`/jobs/${id(jobId)}`),
      list: (state?: JobState) => json<Job[]>(`/jobs${state ? `?state=${state}` : ""}`),
      /** An output, saved to a path, or as bytes when no path is given. */
      output: (jobId: string, name: string, to?: string) => download(`/jobs/${id(jobId)}/outputs/${id(name)}`, to),
      cancel: (jobId: string) => json<{ ok: true }>(`/jobs/${id(jobId)}`, { method: "DELETE" }),
    },
    /** For a worker: a machine that takes jobs and does them. */
    work: {
      /** The next job of these kinds, or null after waiting up to waitSeconds (max 25). */
      next: async (kinds: string[], waitSeconds = 25): Promise<Job | null> => {
        const response = await send("/work/next", { body: { kinds, waitSeconds }, timeoutMs: (waitSeconds + 30) * 1000, retry: false });
        return response.status === 204 ? null : ((await response.json()) as Job);
      },
      input: (jobId: string, name: string, to?: string) => download(`/work/${id(jobId)}/files/${id(name)}`, to),
      /** Also keeps the job: report at least every 5 minutes, or it goes back to the queue. */
      progress: (jobId: string, progress?: number, note?: string) => json<{ ok: true }>(`/work/${id(jobId)}/progress`, { body: { progress, note } }),
      addOutput: (jobId: string, name: string, file: FileBody) => upload(`/work/${id(jobId)}/outputs/${id(name)}`, file),
      done: (jobId: string, result?: unknown) => json<{ ok: true }>(`/work/${id(jobId)}/done`, { body: { result } }),
      fail: (jobId: string, error: string, retry = true) => json<{ ok: true }>(`/work/${id(jobId)}/fail`, { body: { error, retry } }),
    },
  };
}

export type Connector = ReturnType<typeof connect>;

/**
 * A worker's loop: takes jobs of these kinds one at a time and runs `handle`.
 * What `handle` returns is the job's result; if it throws, the job fails (and
 * is tried again, up to three times). A cancelled job's next progress call
 * throws a ConnectorError with code "cancelled". Stops when `signal` aborts.
 */
export async function runWorker(connector: Connector, kinds: string[], handle: (job: Job) => Promise<unknown>, signal?: AbortSignal): Promise<void> {
  while (!signal?.aborted) {
    let job: Job | null;
    try {
      job = await connector.work.next(kinds);
    } catch (error) {
      if (error instanceof ConnectorError && (error.status === 401 || error.status === 403)) throw error;
      await wait(10_000);
      continue;
    }
    if (!job) continue;
    // Keeps the job while `handle` works, even if it never reports.
    const keep = setInterval(() => void connector.work.progress(job.id).catch(() => undefined), 60_000);
    try {
      const result = await handle(job);
      await connector.work.done(job.id, result);
    } catch (error) {
      if (!(error instanceof ConnectorError && error.code === "cancelled")) {
        await connector.work.fail(job.id, error instanceof Error ? error.message.slice(0, 2_000) || "It failed" : "It failed").catch(() => undefined);
      }
    } finally {
      clearInterval(keep);
    }
  }
}
