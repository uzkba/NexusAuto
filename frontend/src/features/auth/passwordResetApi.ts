import { BASE_URL } from "../../lib/api";

export interface PasswordResetMessage {
    message: string;
}

const FIELD_NAMES = new Set(["email", "password"]);

export class PasswordResetError extends Error {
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

async function post(
    path: string,
    payload: object,
): Promise<PasswordResetMessage> {
    let response: Response;
    try {
        response = await fetch(`${BASE_URL}${path}`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload),
        });
    } catch {
        throw new PasswordResetError(
            "Não foi possível conectar ao servidor. Tente novamente.",
        );
    }

    const data = await response.json().catch(() => ({}));
    if (response.ok) return data as PasswordResetMessage;

    const fieldErrors: Record<string, string> = {};
    if (response.status === 422) {
        if (Array.isArray(data?.errors)) {
            for (const item of data.errors) {
                if (
                    FIELD_NAMES.has(item.field) &&
                    !fieldErrors[item.field]
                ) {
                    fieldErrors[item.field] = item.message;
                }
            }
        } else if (Array.isArray(data?.detail)) {
            for (const item of data.detail) {
                const field = item.loc?.[item.loc.length - 1];
                if (FIELD_NAMES.has(field) && !fieldErrors[field]) {
                    fieldErrors[field] = String(item.msg).replace(
                        /^Value error, /,
                        "",
                    );
                }
            }
        }
    }

    const hasFieldErrors = Object.keys(fieldErrors).length > 0;
    const message = hasFieldErrors
        ? "Revise os campos destacados."
        : data?.detail?.message ||
          "Algo deu errado. Tente novamente em instantes.";
    throw new PasswordResetError(message, data?.detail?.code, fieldErrors);
}

export function requestPasswordReset(email: string) {
    return post("/auth/forgot-password", { email });
}

export function resetPassword(token: string, password: string) {
    return post("/auth/reset-password", { token, password });
}
