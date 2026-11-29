let csrfToken: string | null = null;

async function getCsrfToken(): Promise<string> {
  if (!csrfToken) {
    const res = await fetch("/api/auth/csrf");
    const data = await res.json();
    csrfToken = data.csrfToken as string;
  }
  return csrfToken;
}

// 상태를 바꾸는 요청에만 CSRF 토큰을 붙인다.
// 403이면 토큰이 오래됐을 수 있으니(서버 재시작 등) 한 번만 새 토큰으로 다시 보낸다.
async function send(path: string, init: RequestInit, retry = true): Promise<Response> {
  const method = (init.method ?? "GET").toUpperCase();
  if (method === "GET" || method === "HEAD") {
    return fetch(path, init);
  }
  const headers = new Headers(init.headers);
  headers.set("X-CSRF-Token", await getCsrfToken());
  const res = await fetch(path, {...init, headers});
  if (res.status === 403 && retry) {
    csrfToken = null;
    return send(path, init, false);
  }
  return res;
}

export async function api<T = unknown>(path: string, method = "GET", body?: unknown): Promise<T> {
  const res = await send(path, {
    method,
    headers: body ? {"Content-Type": "application/json"} : undefined,
    body: body ? JSON.stringify(body) : undefined
  });
  // 로그인·로그아웃은 서버가 세션을 새로 만들어 이전 토큰이 사라진다.
  if (path === "/api/auth/login" || path === "/api/auth/logout") {
    csrfToken = null;
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.message ?? `요청 실패 (${res.status})`);
  }
  return data as T;
}

export async function uploadFile(postId: number, file: File): Promise<void> {
  const form = new FormData();
  form.append("postId", String(postId));
  form.append("file", file);
  const res = await send("/api/files/upload", {method: "POST", body: form});
  if (!res.ok) {
    throw new Error("파일 업로드 실패");
  }
}

export function downloadUrl(storedName: string): string {
  return `/api/files/download?name=${encodeURIComponent(storedName)}`;
}
