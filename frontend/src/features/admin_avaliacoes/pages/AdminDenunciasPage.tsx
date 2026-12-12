import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, Navigate } from "react-router-dom";
import { ApiError } from "../../../lib/api";
import { useAuth } from "../../auth/session";
import {
    listAdminReviewReports,
    moderateAdminReviewReport,
    type AdminReviewReport,
    type ModerationAction,
} from "../api";

const REPORTS_QUERY_KEY = ["admin", "denuncias"] as const;

function reportDate(value: string): string {
    return new Intl.DateTimeFormat("pt-BR", {
        dateStyle: "short",
        timeStyle: "short",
    }).format(new Date(value));
}

function actionErrorMessage(error: unknown): string {
    if (error instanceof ApiError) return error.message;
    return "Não foi possível concluir a ação. Tente novamente.";
}

export default function AdminDenunciasPage() {
    const { user } = useAuth();
    const queryClient = useQueryClient();
    const [feedback, setFeedback] = useState<string | null>(null);
    const isAdmin = user?.role === "admin";

    const reportsQuery = useQuery({
        queryKey: REPORTS_QUERY_KEY,
        queryFn: ({ signal }) => listAdminReviewReports(signal),
        enabled: isAdmin,
        retry: false,
    });

    const moderation = useMutation({
        mutationFn: ({
            reportId,
            action,
        }: {
            reportId: number;
            action: ModerationAction;
        }) => moderateAdminReviewReport(reportId, action),
        onMutate: () => setFeedback(null),
        onSuccess: (result) => {
            queryClient.setQueryData<AdminReviewReport[]>(
                REPORTS_QUERY_KEY,
                (current) =>
                    current?.filter((report) =>
                        result.action === "manter"
                            ? report.id !== result.report_id
                            : report.review.id !== result.review_id,
                    ) ?? [],
            );
            setFeedback(
                result.action === "manter"
                    ? "Denúncia resolvida e avaliação mantida."
                    : "Avaliação ocultada e denúncias ativas resolvidas.",
            );
        },
    });

    if (!user) {
        return <Navigate to="/login" replace />;
    }

    if (!isAdmin) {
        return (
            <main className="min-h-screen bg-cream px-4 py-10 text-ink sm:px-6">
                <section className="mx-auto max-w-2xl rounded-3xl border border-line bg-white p-8 shadow-sm">
                    <p className="text-xs font-bold uppercase tracking-[0.18em] text-soft">
                        NEXUS AUTO · Administração
                    </p>
                    <h1 className="mt-3 text-3xl font-extrabold">Acesso restrito</h1>
                    <p className="mt-4 text-soft" role="alert">
                        Apenas administradores podem moderar avaliações denunciadas.
                    </p>
                    <Link
                        to="/instrutores"
                        className="mt-6 inline-flex min-h-11 items-center rounded-xl bg-ink px-5 text-sm font-bold text-white"
                    >
                        Voltar para instrutores
                    </Link>
                </section>
            </main>
        );
    }

    const reports = reportsQuery.data ?? [];

    return (
        <main className="min-h-screen bg-cream px-4 py-8 text-ink sm:px-6 lg:px-8">
            <div className="mx-auto max-w-5xl">
                <header className="rounded-[28px] bg-asphalt px-6 py-8 text-white shadow-sm sm:px-8">
                    <p className="text-xs font-bold uppercase tracking-[0.2em] text-accent">
                        NEXUS AUTO · Moderação
                    </p>
                    <h1 className="mt-3 text-3xl font-extrabold tracking-tight sm:text-4xl">
                        Avaliações denunciadas
                    </h1>
                    <p className="mt-3 max-w-2xl text-sm leading-6 text-white/70 sm:text-base">
                        Analise as denúncias ativas. Manter conserva a avaliação pública;
                        ocultar retira a avaliação do perfil sem excluir seus dados.
                    </p>
                </header>

                <div className="mt-6" aria-live="polite">
                    {feedback && (
                        <p
                            role="status"
                            className="rounded-2xl border border-ok-border bg-ok-bg px-5 py-4 text-sm font-semibold text-ok"
                        >
                            {feedback}
                        </p>
                    )}
                    {moderation.isError && (
                        <div
                            role="alert"
                            className="mt-4 rounded-2xl border border-danger-border bg-danger-bg px-5 py-4 text-sm font-semibold text-danger"
                        >
                            {actionErrorMessage(moderation.error)}
                        </div>
                    )}
                </div>

                {reportsQuery.isPending && (
                    <div
                        role="status"
                        className="mt-6 rounded-3xl border border-line bg-white p-8 text-center text-soft"
                    >
                        Carregando denúncias...
                    </div>
                )}

                {reportsQuery.isError && (
                    <section
                        role="alert"
                        className="mt-6 rounded-3xl border border-danger-border bg-danger-bg p-6 text-danger"
                    >
                        <h2 className="text-lg font-bold text-ink">
                            Não foi possível carregar as denúncias.
                        </h2>
                        <p className="mt-2 text-sm">
                            {reportsQuery.error instanceof ApiError
                                ? reportsQuery.error.message
                                : "Verifique sua conexão e tente novamente."}
                        </p>
                        <button
                            type="button"
                            onClick={() => void reportsQuery.refetch()}
                            className="mt-4 min-h-11 rounded-xl bg-ink px-5 text-sm font-bold text-white"
                        >
                            Tentar novamente
                        </button>
                    </section>
                )}

                {!reportsQuery.isPending &&
                    !reportsQuery.isError &&
                    reports.length === 0 && (
                        <section className="mt-6 rounded-3xl border border-dashed border-sand bg-white/60 px-6 py-12 text-center">
                            <h2 className="text-xl font-bold">Nenhuma denúncia ativa</h2>
                            <p className="mt-2 text-sm text-soft">
                                Não há avaliações visíveis aguardando moderação.
                            </p>
                        </section>
                    )}

                {reports.length > 0 && (
                    <ul
                        className="mt-6 grid gap-5"
                        aria-label="Denúncias ativas"
                        aria-busy={moderation.isPending}
                    >
                        {reports.map((report) => {
                            const isCurrentReport =
                                moderation.isPending &&
                                moderation.variables?.reportId === report.id;
                            return (
                                <li key={report.id}>
                                    <article
                                        aria-labelledby={`report-${report.id}`}
                                        className="rounded-3xl border border-line bg-white p-5 shadow-sm sm:p-6"
                                    >
                                        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-line pb-4">
                                            <div>
                                                <p className="text-xs font-bold uppercase tracking-[0.16em] text-soft">
                                                    Denúncia #{report.id}
                                                </p>
                                                <h2
                                                    id={`report-${report.id}`}
                                                    className="mt-2 text-lg font-bold"
                                                >
                                                    {report.reason}
                                                </h2>
                                            </div>
                                            <time
                                                dateTime={report.created_at}
                                                className="text-xs font-medium text-soft"
                                            >
                                                {reportDate(report.created_at)}
                                            </time>
                                        </div>

                                        <div className="mt-5 grid gap-5 md:grid-cols-[minmax(0,1fr)_240px]">
                                            <div>
                                                <p className="text-sm font-bold">
                                                    Nota: {report.review.rating} de 5 estrelas
                                                </p>
                                                {report.review.comment ? (
                                                    <blockquote className="mt-3 rounded-2xl bg-cream px-4 py-3 text-sm leading-6 text-soft">
                                                        “{report.review.comment}”
                                                    </blockquote>
                                                ) : (
                                                    <p className="mt-3 text-sm italic text-soft">
                                                        Avaliação sem comentário.
                                                    </p>
                                                )}
                                            </div>
                                            <dl className="grid gap-3 text-sm">
                                                <div>
                                                    <dt className="text-xs font-bold uppercase tracking-wide text-soft">
                                                        Autor da avaliação
                                                    </dt>
                                                    <dd className="mt-1 font-semibold">
                                                        {report.review.author.display_name}
                                                    </dd>
                                                </div>
                                                <div>
                                                    <dt className="text-xs font-bold uppercase tracking-wide text-soft">
                                                        Instrutor avaliado
                                                    </dt>
                                                    <dd className="mt-1 font-semibold">
                                                        {report.review.instructor.display_name}
                                                    </dd>
                                                </div>
                                                <div>
                                                    <dt className="text-xs font-bold uppercase tracking-wide text-soft">
                                                        Denunciado por
                                                    </dt>
                                                    <dd className="mt-1 font-semibold">
                                                        {report.reporter.display_name}
                                                    </dd>
                                                </div>
                                            </dl>
                                        </div>

                                        <div className="mt-6 flex flex-col-reverse gap-3 border-t border-line pt-5 sm:flex-row sm:justify-end">
                                            <button
                                                type="button"
                                                aria-label={`Manter avaliação da denúncia ${report.id}`}
                                                disabled={moderation.isPending}
                                                onClick={() =>
                                                    moderation.mutate({
                                                        reportId: report.id,
                                                        action: "manter",
                                                    })
                                                }
                                                className="min-h-11 rounded-xl border border-ink px-5 text-sm font-bold text-ink hover:bg-chip disabled:cursor-not-allowed disabled:opacity-50"
                                            >
                                                {isCurrentReport &&
                                                moderation.variables?.action === "manter"
                                                    ? "Mantendo..."
                                                    : "Manter"}
                                            </button>
                                            <button
                                                type="button"
                                                aria-label={`Ocultar avaliação da denúncia ${report.id}`}
                                                disabled={moderation.isPending}
                                                onClick={() =>
                                                    moderation.mutate({
                                                        reportId: report.id,
                                                        action: "ocultar",
                                                    })
                                                }
                                                className="min-h-11 rounded-xl bg-danger px-5 text-sm font-bold text-white hover:bg-danger/90 disabled:cursor-not-allowed disabled:opacity-50"
                                            >
                                                {isCurrentReport &&
                                                moderation.variables?.action === "ocultar"
                                                    ? "Ocultando..."
                                                    : "Ocultar"}
                                            </button>
                                        </div>
                                    </article>
                                </li>
                            );
                        })}
                    </ul>
                )}
            </div>
        </main>
    );
}
