import { useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, Navigate } from "react-router-dom";
import { useAuth } from "../../auth/session";
import { ApiError } from "../../../lib/api";
import {
    decideAccreditation,
    getAccreditationDocument,
    listPendingAccreditations,
    type AdminAccreditation,
} from "../api";

const PENDING_QUERY_KEY = ["admin", "credenciamentos", "pendente"] as const;

interface DecisionVariables {
    id: number;
    instructorName: string;
    decision: "aprovado" | "rejeitado";
    rejectionReason?: string;
}

function formatSubmittedAt(value: string): string {
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return value;
    return new Intl.DateTimeFormat("pt-BR", {
        dateStyle: "short",
        timeStyle: "short",
    }).format(date);
}

function actionErrorMessage(error: unknown, fallback: string): string {
    return error instanceof ApiError ? error.message : fallback;
}

function AdminCredenciamentosContent() {
    const queryClient = useQueryClient();
    const [rejectingId, setRejectingId] = useState<number | null>(null);
    const [reason, setReason] = useState("");
    const [reasonError, setReasonError] = useState<string | null>(null);
    const [documentId, setDocumentId] = useState<number | null>(null);
    const [feedback, setFeedback] = useState<string | null>(null);
    const [actionError, setActionError] = useState<string | null>(null);

    const { data, isPending, isError, refetch } = useQuery({
        queryKey: PENDING_QUERY_KEY,
        queryFn: ({ signal }) => listPendingAccreditations(signal),
    });

    const decision = useMutation({
        mutationFn: (variables: DecisionVariables) =>
            decideAccreditation(variables.id, {
                decision: variables.decision,
                rejection_reason: variables.rejectionReason,
            }),
        onSuccess: (result, variables) => {
            queryClient.setQueryData<AdminAccreditation[]>(
                PENDING_QUERY_KEY,
                (current) =>
                    (current ?? []).filter((item) => item.id !== result.id),
            );
            setRejectingId(null);
            setReason("");
            setReasonError(null);
            setActionError(null);
            setFeedback(
                `Credenciamento de ${variables.instructorName} ${
                    result.status === "aprovado" ? "aprovado" : "rejeitado"
                } com sucesso.`,
            );
        },
        onError: (error) => {
            setFeedback(null);
            setActionError(
                actionErrorMessage(
                    error,
                    "Não foi possível registrar a decisão. Tente novamente.",
                ),
            );
        },
    });

    async function openDocument(item: AdminAccreditation) {
        setDocumentId(item.id);
        setFeedback(null);
        setActionError(null);
        try {
            const document = await getAccreditationDocument(item.id);
            window.open(document.url, "_blank", "noopener,noreferrer");
        } catch (error) {
            setActionError(
                actionErrorMessage(
                    error,
                    "Não foi possível abrir o documento. Tente novamente.",
                ),
            );
        } finally {
            setDocumentId(null);
        }
    }

    function requestDecision(
        item: AdminAccreditation,
        decisionValue: "aprovado" | "rejeitado",
        rejectionReason?: string,
    ) {
        const actionLabel = decisionValue === "aprovado" ? "aprovação" : "rejeição";
        if (
            !window.confirm(
                `Confirmar ${actionLabel} do credenciamento de ${item.instructor_name}?`,
            )
        ) {
            return;
        }
        setFeedback(null);
        setActionError(null);
        decision.mutate({
            id: item.id,
            instructorName: item.instructor_name,
            decision: decisionValue,
            rejectionReason,
        });
    }

    function submitRejection(
        event: FormEvent<HTMLFormElement>,
        item: AdminAccreditation,
    ) {
        event.preventDefault();
        const normalizedReason = reason.trim();
        if (!normalizedReason) {
            setReasonError("Informe o motivo da rejeição.");
            return;
        }
        setReasonError(null);
        requestDecision(item, "rejeitado", normalizedReason);
    }

    return (
        <div className="flex min-h-dvh flex-col bg-cream">
            <header className="bg-dark text-white">
                <div className="mx-auto flex max-w-6xl items-center justify-between px-5 py-4 md:px-8">
                    <span className="text-lg font-extrabold tracking-tight">
                        NEXUS <span className="text-accent">AUTO</span>
                    </span>
                    <span className="text-sm font-medium text-white/60">
                        Administração
                    </span>
                </div>
                <div aria-hidden="true" className="road h-1.5" />
            </header>

            <main className="mx-auto w-full max-w-6xl flex-1 px-5 py-8 md:px-8 md:py-10">
                <div className="mb-7">
                    <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-soft">
                        Análise de comprovantes
                    </p>
                    <h1 className="mt-2 text-3xl font-extrabold tracking-tight md:text-4xl">
                        Credenciamentos pendentes
                    </h1>
                    <p className="mt-3 max-w-2xl text-sm leading-6 text-soft">
                        Confira o documento antes de aprovar ou rejeitar. A decisão
                        registra o administrador e a data e hora da análise.
                    </p>
                </div>

                {feedback && (
                    <div
                        role="status"
                        className="mb-5 rounded-2xl border border-ok-border bg-ok-bg px-5 py-4 text-sm font-semibold text-ok"
                    >
                        {feedback}
                    </div>
                )}
                {actionError && (
                    <div
                        role="alert"
                        className="mb-5 rounded-2xl border border-danger-border bg-danger-bg px-5 py-4 text-sm font-semibold text-danger"
                    >
                        {actionError}
                    </div>
                )}

                {isPending && (
                    <div
                        role="status"
                        className="rounded-[28px] border border-line bg-white p-8 text-center text-sm text-soft"
                    >
                        Carregando credenciamentos...
                    </div>
                )}

                {isError && (
                    <div
                        role="alert"
                        className="rounded-[28px] border border-warn-border bg-warn-bg p-6"
                    >
                        <p className="font-bold">
                            Não foi possível carregar os credenciamentos.
                        </p>
                        <button
                            type="button"
                            onClick={() => refetch()}
                            className="mt-4 min-h-11 rounded-2xl bg-ink px-5 text-sm font-bold text-white"
                        >
                            Tentar novamente
                        </button>
                    </div>
                )}

                {data && !isError && data.length === 0 && (
                    <div className="rounded-[28px] border border-dashed border-sand bg-white/60 p-10 text-center">
                        <h2 className="text-lg font-bold">
                            Nenhum credenciamento pendente
                        </h2>
                        <p className="mt-2 text-sm text-soft">
                            Novos comprovantes enviados aparecerão aqui.
                        </p>
                    </div>
                )}

                {data && data.length > 0 && (
                    <ul
                        aria-label="Credenciamentos pendentes"
                        className="grid gap-4"
                    >
                        {data.map((item) => {
                            const deciding =
                                decision.isPending &&
                                decision.variables?.id === item.id;
                            const opening = documentId === item.id;
                            return (
                                <li key={item.id}>
                                    <article
                                        aria-labelledby={`credenciamento-${item.id}`}
                                        className="rounded-[28px] border border-line bg-white p-5 shadow-sm md:p-6"
                                    >
                                        <div className="flex flex-wrap items-start justify-between gap-3">
                                            <div>
                                                <span className="inline-flex rounded-full border border-warn-border bg-warn-bg px-3 py-1 text-xs font-bold text-warn">
                                                    Pendente
                                                </span>
                                                <h2
                                                    id={`credenciamento-${item.id}`}
                                                    className="mt-3 text-xl font-extrabold"
                                                >
                                                    {item.instructor_name}
                                                </h2>
                                            </div>
                                            <span className="text-xs font-medium text-muted">
                                                Cadastro #{item.id}
                                            </span>
                                        </div>

                                        <dl className="mt-5 grid gap-4 text-sm sm:grid-cols-2">
                                            <div>
                                                <dt className="font-semibold text-soft">
                                                    Número de credenciamento
                                                </dt>
                                                <dd className="mt-1 font-bold">
                                                    {item.accreditation_number}
                                                </dd>
                                            </div>
                                            <div>
                                                <dt className="font-semibold text-soft">
                                                    Enviado em
                                                </dt>
                                                <dd className="mt-1 font-bold">
                                                    {formatSubmittedAt(
                                                        item.submitted_at,
                                                    )}
                                                </dd>
                                            </div>
                                        </dl>

                                        <p className="mt-4 text-sm text-soft">
                                            {item.has_document
                                                ? "Documento disponível para análise."
                                                : "Documento ainda não enviado."}
                                        </p>

                                        <div className="mt-5 flex flex-wrap gap-2">
                                            <button
                                                type="button"
                                                disabled={
                                                    !item.has_document ||
                                                    opening ||
                                                    decision.isPending
                                                }
                                                onClick={() => openDocument(item)}
                                                className="min-h-11 rounded-2xl border border-sand bg-white px-4 text-sm font-bold hover:bg-chip disabled:cursor-not-allowed disabled:opacity-50"
                                            >
                                                {opening
                                                    ? "Abrindo documento..."
                                                    : "Visualizar / baixar documento"}
                                            </button>
                                            <button
                                                type="button"
                                                disabled={decision.isPending}
                                                onClick={() =>
                                                    requestDecision(item, "aprovado")
                                                }
                                                className="min-h-11 rounded-2xl bg-ok px-4 text-sm font-bold text-white disabled:cursor-not-allowed disabled:opacity-50"
                                            >
                                                {deciding &&
                                                decision.variables?.decision ===
                                                    "aprovado"
                                                    ? "Aprovando..."
                                                    : "Aprovar"}
                                            </button>
                                            <button
                                                type="button"
                                                disabled={decision.isPending}
                                                onClick={() => {
                                                    setRejectingId(item.id);
                                                    setReason("");
                                                    setReasonError(null);
                                                    setFeedback(null);
                                                    setActionError(null);
                                                }}
                                                className="min-h-11 rounded-2xl bg-danger px-4 text-sm font-bold text-white disabled:cursor-not-allowed disabled:opacity-50"
                                            >
                                                Rejeitar
                                            </button>
                                        </div>

                                        {rejectingId === item.id && (
                                            <form
                                                onSubmit={(event) =>
                                                    submitRejection(event, item)
                                                }
                                                className="mt-5 rounded-2xl border border-danger-border bg-danger-bg p-4"
                                            >
                                                <label
                                                    htmlFor={`motivo-${item.id}`}
                                                    className="block text-sm font-bold text-ink"
                                                >
                                                    Motivo da rejeição{" "}
                                                    <span className="text-danger">*</span>
                                                </label>
                                                <textarea
                                                    id={`motivo-${item.id}`}
                                                    value={reason}
                                                    required
                                                    disabled={decision.isPending}
                                                    aria-invalid={
                                                        Boolean(reasonError) || undefined
                                                    }
                                                    aria-describedby={
                                                        reasonError
                                                            ? `motivo-${item.id}-erro`
                                                            : undefined
                                                    }
                                                    onChange={(event) => {
                                                        setReason(event.target.value);
                                                        setReasonError(null);
                                                    }}
                                                    rows={3}
                                                    className="mt-2 w-full resize-y rounded-xl border border-danger-border bg-white px-3 py-2 text-sm text-ink outline-none focus:ring-2 focus:ring-danger/30"
                                                    placeholder="Explique o que precisa ser corrigido no comprovante."
                                                />
                                                {reasonError && (
                                                    <p
                                                        id={`motivo-${item.id}-erro`}
                                                        role="alert"
                                                        className="mt-2 text-sm font-semibold text-danger"
                                                    >
                                                        {reasonError}
                                                    </p>
                                                )}
                                                <div className="mt-3 flex flex-wrap justify-end gap-2">
                                                    <button
                                                        type="button"
                                                        disabled={decision.isPending}
                                                        onClick={() => {
                                                            setRejectingId(null);
                                                            setReason("");
                                                            setReasonError(null);
                                                        }}
                                                        className="min-h-10 rounded-xl px-4 text-sm font-bold text-soft hover:bg-white"
                                                    >
                                                        Cancelar
                                                    </button>
                                                    <button
                                                        type="submit"
                                                        disabled={decision.isPending}
                                                        className="min-h-10 rounded-xl bg-danger px-4 text-sm font-bold text-white disabled:opacity-50"
                                                    >
                                                        {deciding &&
                                                        decision.variables
                                                            ?.decision ===
                                                            "rejeitado"
                                                            ? "Rejeitando..."
                                                            : "Confirmar rejeição"}
                                                    </button>
                                                </div>
                                            </form>
                                        )}
                                    </article>
                                </li>
                            );
                        })}
                    </ul>
                )}
            </main>
        </div>
    );
}

export default function AdminCredenciamentosPage() {
    const { user } = useAuth();

    if (!user) return <Navigate to="/login" replace />;

    if (user.role !== "admin") {
        return (
            <main className="mx-auto max-w-2xl px-5 py-16 text-center">
                <h1 className="text-2xl font-extrabold">Acesso restrito</h1>
                <p role="alert" className="mt-3 text-soft">
                    Esta página está disponível somente para administradores.
                </p>
                <Link
                    to="/instrutores"
                    className="mt-6 inline-flex min-h-11 items-center rounded-2xl bg-ink px-5 text-sm font-bold text-white"
                >
                    Voltar para instrutores
                </Link>
            </main>
        );
    }

    return <AdminCredenciamentosContent />;
}
