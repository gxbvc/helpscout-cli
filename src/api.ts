import { APP_ID, APP_SECRET } from "./config.js";
import { readFileSync, writeFileSync } from "fs";
import { join } from "path";
import { homedir } from "os";

const BASE_URL = "https://api.helpscout.net/v2";
const TOKEN_FILE = join(homedir(), ".helpscout-token.json");

interface TokenCache {
  access_token: string;
  expires_at: number;
}

function loadCachedToken(): string | null {
  try {
    const data: TokenCache = JSON.parse(readFileSync(TOKEN_FILE, "utf-8"));
    if (data.access_token && data.expires_at > Date.now() + 60000) {
      return data.access_token;
    }
  } catch {}
  return null;
}

function saveCachedToken(token: string, expiresIn: number) {
  const data: TokenCache = {
    access_token: token,
    expires_at: Date.now() + expiresIn * 1000,
  };
  writeFileSync(TOKEN_FILE, JSON.stringify(data), { mode: 0o600 });
}

async function getToken(): Promise<string> {
  const cached = loadCachedToken();
  if (cached) return cached;

  const res = await fetch(`${BASE_URL}/oauth2/token`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "client_credentials",
      client_id: APP_ID!,
      client_secret: APP_SECRET!,
    }),
  });

  if (!res.ok) {
    throw new Error(`OAuth2 token error: ${res.status} ${await res.text()}`);
  }

  const data = await res.json();
  saveCachedToken(data.access_token, data.expires_in);
  return data.access_token;
}

export async function apiGet(path: string, params?: Record<string, string>): Promise<any> {
  const token = await getToken();
  const url = new URL(`${BASE_URL}${path}`);
  if (params) {
    for (const [k, v] of Object.entries(params)) {
      if (v !== undefined && v !== "") url.searchParams.set(k, v);
    }
  }
  const res = await fetch(url.toString(), {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) {
    const body = await res.text();
    throw new Error(`API ${res.status}: ${body}`);
  }
  // Some endpoints return 204 with no body
  if (res.status === 204) return {};
  return res.json();
}

export async function apiPost(path: string, body?: any): Promise<any> {
  const token = await getToken();
  const res = await fetch(`${BASE_URL}${path}`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`API ${res.status}: ${text}`);
  }
  if (res.status === 201 || res.status === 204) return {};
  const text = await res.text();
  return text ? JSON.parse(text) : {};
}

export async function apiPut(path: string, body?: any): Promise<any> {
  const token = await getToken();
  const res = await fetch(`${BASE_URL}${path}`, {
    method: "PUT",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`API ${res.status}: ${text}`);
  }
  return {};
}

export async function apiPatch(path: string, body?: any): Promise<any> {
  const token = await getToken();
  const res = await fetch(`${BASE_URL}${path}`, {
    method: "PATCH",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`API ${res.status}: ${text}`);
  }
  return {};
}

export async function apiDelete(path: string): Promise<any> {
  const token = await getToken();
  const res = await fetch(`${BASE_URL}${path}`, {
    method: "DELETE",
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`API ${res.status}: ${text}`);
  }
  return {};
}

// Strip HTML tags for CLI-friendly output
export function stripHtml(html: string): string {
  return html
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/p>/gi, "\n")
    .replace(/<\/div>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}
