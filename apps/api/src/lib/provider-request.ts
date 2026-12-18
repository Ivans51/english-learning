import { lookup } from "node:dns";
import { request as httpRequest, type IncomingMessage } from "node:http";
import { request as httpsRequest } from "node:https";
import { BlockList, isIP, type LookupFunction } from "node:net";
import { parseAiProviderBaseUrl } from "@english-learning/shared";
import { env } from "../config/env";

// Conservative public address policy based on the IANA special purpose
// registries. Exclude transition ranges that can embed non-public addresses.
const nonPublic = new BlockList();
for (const [address, prefix] of [
  ["0.0.0.0", 8],
  ["10.0.0.0", 8],
  ["100.64.0.0", 10],
  ["127.0.0.0", 8],
  ["169.254.0.0", 16],
  ["172.16.0.0", 12],
  ["192.0.0.0", 24],
  ["192.0.2.0", 24],
  ["192.88.99.0", 24],
  ["192.168.0.0", 16],
  ["198.18.0.0", 15],
  ["198.51.100.0", 24],
  ["203.0.113.0", 24],
  ["224.0.0.0", 3],
] as const) {
  nonPublic.addSubnet(address, prefix, "ipv4");
}

const globalIpv6 = new BlockList();
globalIpv6.addSubnet("2000::", 3, "ipv6");
nonPublic.addSubnet("2001::", 23, "ipv6");
nonPublic.addSubnet("2001:db8::", 32, "ipv6");
nonPublic.addSubnet("2002::", 16, "ipv6");
nonPublic.addSubnet("3fff::", 20, "ipv6");

function isPublic(address: string): boolean {
  const family = isIP(address);
  if (family === 4) return !nonPublic.check(address, "ipv4");
  return (
    family === 6 &&
    globalIpv6.check(address, "ipv6") &&
    !nonPublic.check(address, "ipv6")
  );
}

// The socket uses the addresses returned by this callback directly. The URL
// still supplies Host and TLS identity; there is no second DNS lookup.
const lookupPublic: LookupFunction = (host, options, callback) => {
  lookup(host, { ...options, all: true }, (error, answers) => {
    if (error) return callback(error, "", 0);
    const allowed = answers.filter(({ address }) => isPublic(address));
    const first = allowed[0];
    if (!first) {
      return callback(new Error("AI provider address is not allowed"), "", 0);
    }
    if (options.all) return callback(null, allowed);
    callback(null, first.address, first.family);
  });
};

// Allow room for structured lessons and provider metadata while bounding each call.
const PROVIDER_RESPONSE_MAX_BYTES = 1024 * 1024;
const PROVIDER_ERROR_PREVIEW_MAX_BYTES = 1200;
const PROVIDER_TIMEOUT_MS = 60_000;

function readBoundedBody(
  res: IncomingMessage,
  maxBytes: number,
  truncate = false,
): Promise<string> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let total = 0;
    let settled = false;

    const cleanup = () => {
      res.off("data", onData);
      res.off("end", onEnd);
      res.off("error", onError);
      res.off("aborted", onAborted);
      res.off("close", onClose);
    };
    const finish = () => {
      if (settled) return;
      settled = true;
      cleanup();
      resolve(Buffer.concat(chunks).toString("utf8"));
    };
    const fail = (error: Error) => {
      if (settled) return;
      settled = true;
      cleanup();
      res.destroy();
      reject(error);
    };
    const stopAtLimit = () => {
      settled = true;
      cleanup();
      // Do not wait for the upstream to acknowledge cancellation.
      res.destroy();
      resolve(Buffer.concat(chunks).toString("utf8"));
    };
    const onData = (chunk: Buffer | string) => {
      const buffer = typeof chunk === "string" ? Buffer.from(chunk) : chunk;
      const remaining = maxBytes - total;
      if (buffer.length > remaining) {
        if (!truncate) {
          fail(new Error("AI provider response too large"));
          return;
        }
        if (remaining > 0) chunks.push(buffer.subarray(0, remaining));
        stopAtLimit();
        return;
      }
      chunks.push(buffer);
      total += buffer.length;
      if (truncate && total >= maxBytes) stopAtLimit();
    };
    const onEnd = () => finish();
    const onError = (error: Error) => fail(error);
    const onAborted = () => fail(new Error("AI provider response aborted"));
    const onClose = () => {
      if (!settled && !res.complete) {
        fail(new Error("AI provider response aborted"));
      }
    };

    res.on("data", onData);
    res.once("end", onEnd);
    res.once("error", onError);
    res.once("aborted", onAborted);
    res.once("close", onClose);
  });
}

export async function postProviderCompletion(
  baseUrl: string,
  apiKey: string,
  body: string,
): Promise<{ status: number; text: string }> {
  const url = parseAiProviderBaseUrl(baseUrl);
  if (!url) throw new Error("Invalid AI provider base URL");

  const approvedPrivateOrigin =
    env.AI_PROVIDER_PRIVATE_ORIGINS?.split(",").some(
      (origin) => origin.trim() === url.origin,
    ) ?? false;

  // IP literals bypass socket DNS lookup and must be checked separately.
  const host = url.hostname.replace(/^\[|\]$/g, "");
  if (isIP(host) && !isPublic(host) && !approvedPrivateOrigin) {
    throw new Error("AI provider address is not allowed");
  }

  // Never send the API key over plaintext HTTP to a remote host. HTTP is only
  // allowed for explicitly approved local/private development origins.
  if (url.protocol === "http:" && !approvedPrivateOrigin) {
    throw new Error("AI provider base URL must use HTTPS");
  }

  url.pathname = `${url.pathname.replace(/\/+$/, "")}/chat/completions`;
  const request = url.protocol === "https:" ? httpsRequest : httpRequest;
  return new Promise((resolve, reject) => {
    const req = request(
      url,
      {
        // Use a fresh direct connection and never reuse the global agent.
        agent: false,
        lookup: lookupPublic,
        method: "POST",
        signal: AbortSignal.timeout(PROVIDER_TIMEOUT_MS),
        headers: {
          "Content-Type": "application/json",
          "Content-Length": Buffer.byteLength(body),
          Authorization: `Bearer ${apiKey}`,
        },
      },
      async (res) => {
        try {
          const status = res.statusCode ?? 0;
          // Native requests do not follow redirects. Error bodies only supply
          // a bounded diagnostic preview; success bodies are strictly capped.
          if (status < 200 || status >= 300) {
            const preview = await readBoundedBody(
              res,
              PROVIDER_ERROR_PREVIEW_MAX_BYTES,
              true,
            ).catch(() => "");
            resolve({ status, text: preview });
            return;
          }
          const text = await readBoundedBody(res, PROVIDER_RESPONSE_MAX_BYTES);
          resolve({ status, text });
        } catch (error) {
          reject(error);
        }
      },
    );
    req.on("error", reject);
    req.end(body);
  });
}
