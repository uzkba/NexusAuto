export const BASE_URL = import.meta.env.VITE_API_URL ?? "http://localhost:8000";

let accessToken: string | null = null;

export function setAccessToken(token: string | null) {
    accessToken = token;
}

export class ApiError extends Error {
    status: number;

    constructor(status: number, message: string) {
        super(message);
        this.status = status;
    }
}

export async function apiFetch(
    path: string,
    init: RequestInit = {},
): Promise<Response> {
    const headers = new Headers(init.headers);
    if (!headers.has("Accept")) headers.set("Accept", "application/json");
    if (accessToken) headers.set("Authorization", `Bearer ${accessToken}`);

    return fetch(`${BASE_URL}${path}`, {
        ...init,
        headers,
        credentials: init.credentials ?? "include",
    });
}

export async function apiGet<T>(
    path: string,
    signal?: AbortSignal,
): Promise<T> {
    const res = await apiFetch(path, { signal });
    if (!res.ok) throw new ApiError(res.status, `Erro ${res.status}`);
    return (await res.json()) as T;
}
