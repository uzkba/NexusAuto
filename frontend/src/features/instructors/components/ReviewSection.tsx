import { useMutation } from "@tanstack/react-query";
import { useState } from "react";
import { ApiError } from "../../../lib/api";
import {
    denunciarAvaliacao,
    useCreateAvaliacao,
    useMinhaAvaliacao,
    useUpdateAvaliacao,
} from "../reviews";
import type { ReviewItem, ReviewPayload } from "../types";
import { formatDate } from "../format";
import { ReviewForm } from "./ReviewForm";
import { StarRatingDisplay } from "./StarRatingInput";

export interface ReviewSectionProps {
    instructorId: string;
    reviews?: ReviewItem[];
    enabled?: boolean;
}

export function ReviewSection(props: ReviewSectionProps) {
    return <ReviewSectionContent key={props.instructorId} {...props} />;
}

function ReviewSectionContent({
    instructorId,
    reviews = [],
    enabled = true,
}: ReviewSectionProps) {
    const [isEditing, setIsEditing] = useState(false);
    const [feedback, setFeedback] = useState<string | null>(null);
    const [reportingId, setReportingId] = useState<number | null>(null);
    const [reportReason, setReportReason] = useState("");
    const [reportedFeedback, setReportedFeedback] = useState<Record<number, string>>({});
    const [reportError, setReportError] = useState<string | null>(null);
    const reportMutation = useMutation({
        mutationFn: ({ id, reason }: { id: number; reason: string }) =>
            denunciarAvaliacao(instructorId, id, reason),
    });

    function openReportForm(id: number) {
        setReportingId(id);
        setReportReason("");
        setReportError(null);
    }

    function closeReportForm() {
        setReportingId(null);
        setReportReason("");
        setReportError(null);
    }

    function renderReviews() {
        if (reviews.length === 0) {
            return <p className="text-sm text-muted">Ainda não há comentários.</p>;
        }
        return (
            <ul className="space-y-4">
                {reviews.map((item) => (
                    <li key={item.id} className="rounded-2xl bg-cream p-5 ring-1 ring-line">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                            <strong className="text-ink">{item.author_name}</strong>
                            <span className="text-xs text-muted">{formatDate(item.created_at)}</span>
                        </div>
                        <div className="mt-2"><StarRatingDisplay rating={item.rating} /></div>
                        {item.comment && <p className="mt-3 whitespace-pre-line text-[15px] leading-relaxed text-ink">{item.comment}</p>}
                        {reportingId === item.id ? (
                            <form className="mt-4 space-y-3" onSubmit={async (event) => {
                                event.preventDefault();
                                setReportError(null);
                                try {
                                    await reportMutation.mutateAsync({ id: item.id, reason: reportReason });
                                    setReportedFeedback((old) => ({ ...old, [item.id]: "Denúncia enviada para moderação." }));
                                    closeReportForm();
                                } catch (error) {
                                    setReportError(error instanceof Error ? error.message : "Não foi possível enviar a denúncia.");
                                }
                            }}>
                                {reportError && <p role="alert" className="text-sm font-medium text-red-700">{reportError}</p>}
                                <label className="block text-sm font-medium text-ink" htmlFor={`report-reason-${item.id}`}>Conte o motivo da denúncia</label>
                                <textarea id={`report-reason-${item.id}`} required maxLength={500} value={reportReason} onChange={(event) => setReportReason(event.target.value)} className="w-full rounded-xl border border-line bg-white p-3 text-sm text-ink" rows={3} />
                                <div className="flex gap-2">
                                    <button type="submit" disabled={reportMutation.isPending} className="rounded-xl bg-ink px-4 py-2 text-sm font-bold text-white disabled:opacity-50">Enviar denúncia</button>
                                    <button type="button" onClick={closeReportForm} className="rounded-xl bg-chip px-4 py-2 text-sm font-semibold text-ink">Cancelar</button>
                                </div>
                            </form>
                        ) : reportedFeedback[item.id] ? (
                            <p role="status" className="mt-3 text-sm font-medium text-ok">{reportedFeedback[item.id]}</p>
                        ) : (
                            <button type="button" onClick={() => openReportForm(item.id)} className="mt-4 text-sm font-semibold text-muted underline underline-offset-2">Denunciar avaliação</button>
                        )}
                    </li>
                ))}
            </ul>
        );
    }

    const statusQuery = useMinhaAvaliacao(instructorId, enabled);
    const createMutation = useCreateAvaliacao(instructorId);
    const updateMutation = useUpdateAvaliacao(instructorId);

    if (statusQuery.isPending) {
        return (
            <div className="space-y-6">
            <section aria-label="Avaliações dos alunos" className="space-y-3">
                <h3 className="text-lg font-bold text-ink">Avaliações dos alunos</h3>
                {renderReviews()}
            </section>
            <div
                aria-busy="true"
                aria-label="Carregando avaliação"
                className="animate-pulse space-y-3"
            >
                <div className="h-10 w-56 rounded-2xl bg-chip" />
                <div className="h-24 w-full rounded-2xl bg-chip" />
                <div className="h-11 w-40 rounded-2xl bg-chip" />
            </div></div>
        );
    }

    if (statusQuery.isError) {
        const err = statusQuery.error;
        if (err instanceof ApiError && err.status === 401) {
            return (
                <div className="space-y-6">
                <section aria-label="Avaliações dos alunos" className="space-y-3"><h3 className="text-lg font-bold text-ink">Avaliações dos alunos</h3>{renderReviews()}</section>
                <div className="rounded-2xl bg-chip p-5 text-[15px] font-medium text-ink">
                    Entre como aluno para avaliar este instrutor.
                </div>
                </div>
            );
        }
        if (err instanceof ApiError && err.status === 403) {
            return (
                <div className="space-y-6">
                <section aria-label="Avaliações dos alunos" className="space-y-3"><h3 className="text-lg font-bold text-ink">Avaliações dos alunos</h3>{renderReviews()}</section>
                <div className="rounded-2xl bg-chip p-5 text-[15px] font-medium text-ink">
                    Apenas alunos podem avaliar instrutores.
                </div>
                </div>
            );
        }
        return (
            <div className="space-y-6">
            <section aria-label="Avaliações dos alunos" className="space-y-3"><h3 className="text-lg font-bold text-ink">Avaliações dos alunos</h3>{renderReviews()}</section>
            <div role="alert" className="rounded-2xl bg-chip p-5">
                <p className="text-[15px] font-semibold text-ink">
                    Não foi possível carregar sua avaliação.
                </p>
                <p className="mt-1 text-sm text-soft">
                    Verifique sua conexão e tente novamente.
                </p>
                <button
                    type="button"
                    onClick={() => statusQuery.refetch()}
                    className="mt-4 cursor-pointer rounded-2xl bg-ink px-5 py-2.5 text-sm font-bold text-white transition hover:bg-dark"
                >
                    Tentar novamente
                </button>
            </div>
            </div>
        );
    }

    const status = statusQuery.data;
    if (!status) {
        return <section aria-label="Avaliações dos alunos" className="space-y-3"><h3 className="text-lg font-bold text-ink">Avaliações dos alunos</h3>{renderReviews()}</section>;
    }

    if (!status.can_review) {
        return (
            <div className="space-y-6">
            <section aria-label="Avaliações dos alunos" className="space-y-3"><h3 className="text-lg font-bold text-ink">Avaliações dos alunos</h3>{renderReviews()}</section>
            <div className="rounded-2xl border border-warn-border bg-warn-bg p-5 text-[15px] font-medium text-warn">
                Para avaliar este instrutor, primeiro entre em contato com ele
                pelo WhatsApp.
            </div>
            </div>
        );
    }

    async function handleCreate(payload: ReviewPayload) {
        await createMutation.mutateAsync(payload);
        setFeedback("Avaliação enviada com sucesso!");
        setIsEditing(false);
    }

    async function handleUpdate(payload: ReviewPayload) {
        await updateMutation.mutateAsync(payload);
        setFeedback("Avaliação atualizada com sucesso!");
        setIsEditing(false);
    }

    const review = status.review;

    if (!review) {
        return (
            <div className="space-y-6">
            <section aria-label="Avaliações dos alunos" className="space-y-3"><h3 className="text-lg font-bold text-ink">Avaliações dos alunos</h3>{renderReviews()}</section>
            <ReviewForm
                mode="create"
                isSubmitting={createMutation.isPending}
                onSubmit={handleCreate}
            />
            </div>
        );
    }

    if (isEditing) {
        return (
            <div className="space-y-6">
            <section aria-label="Avaliações dos alunos" className="space-y-3"><h3 className="text-lg font-bold text-ink">Avaliações dos alunos</h3>{renderReviews()}</section>
            <ReviewForm
                key={review.updated_at}
                mode="edit"
                initialValues={{
                    rating: review.rating,
                    comment: review.comment,
                }}
                isSubmitting={updateMutation.isPending}
                onSubmit={handleUpdate}
                onCancel={() => setIsEditing(false)}
            />
            </div>
        );
    }

    const createdLabel = formatDate(review.created_at);
    const updatedLabel =
        review.updated_at && review.updated_at !== review.created_at
            ? formatDate(review.updated_at)
            : null;

    return (
        <div className="space-y-6">
            <section aria-label="Avaliações dos alunos" className="space-y-3"><h3 className="text-lg font-bold text-ink">Avaliações dos alunos</h3>{renderReviews()}</section>
            {feedback && (
                <div
                    role="status"
                    className="rounded-2xl border border-ok-border bg-ok-bg px-4 py-3 text-sm font-semibold text-ok"
                >
                    {feedback}
                </div>
            )}

            <div className="rounded-2xl bg-cream p-5 ring-1 ring-line">
                <div className="flex flex-wrap items-center justify-between gap-3">
                    <StarRatingDisplay rating={review.rating} />
                    <span className="text-xs font-medium text-muted">
                        Avaliado em {createdLabel}
                        {updatedLabel ? ` · Editado em ${updatedLabel}` : ""}
                    </span>
                </div>

                {review.comment ? (
                    <p className="mt-3 whitespace-pre-line text-[15px] leading-relaxed text-ink">
                        {review.comment}
                    </p>
                ) : (
                    <p className="mt-3 text-sm italic text-muted">
                        Sem comentário adicionado.
                    </p>
                )}

                <div className="mt-4">
                    <button
                        type="button"
                        onClick={() => {
                            setFeedback(null);
                            setIsEditing(true);
                        }}
                        className="cursor-pointer rounded-2xl bg-chip px-5 py-2.5 text-sm font-semibold text-ink transition hover:bg-sand"
                    >
                        Editar avaliação
                    </button>
                </div>
            </div>
        </div>
    );
}
