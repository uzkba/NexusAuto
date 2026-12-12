import { ApiError, apiFetch } from "../../lib/api";

export interface AdminAccreditation {
    id: number;
    instructor_id: string;
    instructor_name: string;
    accreditation_number: string;
    submitted_at: string;
    has_document: boolean;
}

export interface AccreditationDocument {
    url: string;
    expires_in: number;
}

export interface AccreditationDecisionPayload {
    decision: "aprovado" | "rejeitado";
    rejection_reason?: string;
}

export interface AccreditationDecision {
    id: number;
    instructor_id: string;
    status: "aprovado" | "rejeitado";
    rejection_reason: string | null;
    reviewed_by: string;
    reviewed_at: string;
}

interface ErrorBody {
    detail?: unknown;
    errors?: { message?: unknown }[];
}

async function parseError(response: Response): Promise<ApiError> {
    const body = (await response.json().catch(() => null)) as ErrorBody | null;
    const detail =
        typeof body?.detail === "string"
            ? body.detail
            : typeof body?.errors?.[0]?.message === "string"
              ? body.errors[0].message
              : `Erro ${response.status}`;
    return new ApiError(response.status, detail);
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
    const response = await apiFetch(path, init);
    if (!response.ok) throw await parseError(response);
    return (await response.json()) as T;
}

export function listPendingAccreditations(
    signal?: AbortSignal,
): Promise<AdminAccreditation[]> {
    return request("/admin/credenciamentos?status=pendente", { signal });
}

export function getAccreditationDocument(
    submissionId: number,
): Promise<AccreditationDocument> {
    return request(`/admin/credenciamentos/${submissionId}/documento`);
}

export function decideAccreditation(
    submissionId: number,
    payload: AccreditationDecisionPayload,
): Promise<AccreditationDecision> {
    return request(`/admin/credenciamentos/${submissionId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
    });
}
