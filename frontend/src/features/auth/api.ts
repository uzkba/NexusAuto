import { BASE_URL } from "../../lib/api";

export type Role = "aluno" | "instrutor";
export type AuthRole = Role | "admin";

export interface RegisterPayload {
    name: string;
    email: string;
    password: string;
    role: Role;
    accepted_terms: boolean;
}

export interface LoginPayload {
    email: string;
    password: string;
}

export interface AuthUser {
    id: string;
    name: string;
    email: string;
    role: AuthRole;
}

export interface AuthSession {
    access_token: string;
    token_type: "bearer";
    user: AuthUser;
}

export class AuthError extends Error {
    status?: number;

    constructor(message: string, status?: number) {
        super(message);
        this.status = status;
    }
}

export class RegisterError extends Error {
    code?: string;
    fieldErrors: Record<string, string>;

    constructor(
        message: string,
        code?: string,
        fieldErrors: Record<string, string> = {},
    ) {
        super(message);
        this.code = code;
        this.fieldErrors = fieldErrors;
    }
}

const FIELDS = new Set(["name", "email", "password", "role", "accepted_terms"]);

export async function registerUser(payload: RegisterPayload) {
    let res: Response;
    try {
        res = await fetch(`${BASE_URL}/auth/register`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload),
        });
    } catch {
        throw new RegisterError(
            "Não foi possível conectar ao servidor. Tente novamente.",
        );
    }

    if (res.ok) return res.json();

    const data = await res.json().catch(() => ({}));

    if (res.status === 409 && data?.detail?.code) {
        throw new RegisterError(data.detail.message, data.detail.code, {
            email: data.detail.message,
        });
    }

    if (res.status === 422 && Array.isArray(data?.detail)) {
        const fieldErrors: Record<string, string> = {};
        for (const item of data.detail) {
            const field = item.loc?.[item.loc.length - 1];
            if (FIELDS.has(field) && !fieldErrors[field]) {
                fieldErrors[field] = String(item.msg).replace(
                    /^Value error, /,
                    "",
                );
            }
        }
        throw new RegisterError(
            "Revise os campos destacados.",
            "validation",
            fieldErrors,
        );
    }

    throw new RegisterError("Algo deu errado. Tente novamente em instantes.");
}

async function authRequest(path: string, init: RequestInit): Promise<Response> {
    try {
        return await fetch(`${BASE_URL}${path}`, {
            ...init,
            credentials: "include",
        });
    } catch {
        throw new AuthError(
            "Não foi possível conectar ao servidor. Tente novamente.",
        );
    }
}

async function errorMessage(res: Response, fallback: string): Promise<string> {
    const data = await res.json().catch(() => ({}));
    if (typeof data?.detail === "string") return data.detail;
    if (typeof data?.detail?.message === "string") return data.detail.message;
    return fallback;
}

export async function loginUser(payload: LoginPayload): Promise<AuthSession> {
    const res = await authRequest("/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify(payload),
    });

    if (!res.ok) {
        const fallback =
            res.status === 401
                ? "E-mail ou senha inválidos."
                : "Não foi possível entrar. Tente novamente em instantes.";
        throw new AuthError(await errorMessage(res, fallback), res.status);
    }
    return (await res.json()) as AuthSession;
}

export async function logoutUser(): Promise<void> {
    const res = await authRequest("/auth/logout", { method: "POST" });
    if (!res.ok) {
        throw new AuthError(
            "Não foi possível encerrar a sessão no servidor.",
            res.status,
        );
    }
}
