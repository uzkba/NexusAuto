import { BASE_URL } from "../../lib/api";

export type Role = "aluno" | "instrutor";

export interface RegisterPayload {
    name: string;
    email: string;
    password: string;
    role: Role;
    accepted_terms: boolean;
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
