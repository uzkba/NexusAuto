import { ApiError, apiFetch } from "../../lib/api";

export type ModerationAction = "manter" | "ocultar";

export interface AdminUser {
    id: string;
    display_name: string;
}

export interface AdminReview {
    id: number;
    rating: number;
    comment: string | null;
    author: AdminUser;
    instructor: AdminUser;
}

export interface AdminReviewReport {
    id: number;
    reason: string;
    created_at: string;
    review: AdminReview;
    reporter: AdminUser;
}

export interface AdminModerationResult {
    report_id: number;
    review_id: number;
    action: ModerationAction;
    hidden: boolean;
    resolved_reports: number;
}

async function parseAdminError(response: Response): Promise<ApiError> {
    const body = (await response.json().catch(() => null)) as {
        detail?: unknown;
    } | null;
    const message =
        typeof body?.detail === "string" && body.detail.trim().length > 0
            ? body.detail
            : `Erro ${response.status}`;
    return new ApiError(response.status, message);
}

export async function listAdminReviewReports(
    signal?: AbortSignal,
): Promise<AdminReviewReport[]> {
    const response = await apiFetch("/admin/denuncias", { signal });
    if (!response.ok) throw await parseAdminError(response);
    return (await response.json()) as AdminReviewReport[];
}

export async function moderateAdminReviewReport(
    reportId: number,
    action: ModerationAction,
): Promise<AdminModerationResult> {
    const response = await apiFetch(`/admin/denuncias/${reportId}`, {
        method: "PATCH",
        headers: {
            Accept: "application/json",
            "Content-Type": "application/json",
        },
        body: JSON.stringify({ action }),
    });
    if (!response.ok) throw await parseAdminError(response);
    return (await response.json()) as AdminModerationResult;
}
