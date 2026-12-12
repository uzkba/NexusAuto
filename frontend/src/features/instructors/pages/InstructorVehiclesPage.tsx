import { useState } from "react";
import { Link, Navigate } from "react-router-dom";
import { ApiError } from "../../../lib/api";
import { useAuth } from "../../auth/session";
import { CategoryVehicleAlertBanner } from "../components/CategoryVehicleAlertBanner";
import { PageFrame } from "../components/PageFrame";
import { VehicleForm } from "../components/VehicleForm";
import type { InstructorVehicle, VehiclePayload, VehicleType } from "../types";
import {
    useCreateVehicle,
    useDeleteVehicle,
    useMyVehicles,
    useUpdateVehicle,
} from "../vehiclesApi";

function VehicleIcon({ type }: { type: InstructorVehicle["type"] }) {
    if (type === "moto") {
        return (
            <svg
                viewBox="0 0 24 24"
                className="size-6"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
            >
                <circle cx="5.3" cy="16.7" r="2.7" />
                <circle cx="18.7" cy="16.7" r="2.7" />
                <path d="M8 16.7h4.6l1.9-4.2H17" />
                <path d="M14.5 12.5 12.8 9h-3" />
                <path d="M5.3 16.7 8.6 10H6.5" />
                <path d="M14.5 6.5h2.2l2 6.9" />
            </svg>
        );
    }

    return (
        <svg
            viewBox="0 0 24 24"
            className="size-6"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
        >
            <path d="M5 11 6.6 7.2A2 2 0 0 1 8.5 6h7a2 2 0 0 1 1.9 1.2L19 11" />
            <path d="M4 11h16a1 1 0 0 1 1 1v4h-1.5M4 12v4h1.5" />
            <circle cx="7.5" cy="16.5" r="2" />
            <circle cx="16.5" cy="16.5" r="2" />
            <path d="M9.5 16.5h5" />
        </svg>
    );
}

function actionErrorMessage(error: unknown, fallback: string): string {
    if (error instanceof ApiError) return error.message;
    return fallback;
}

export default function InstructorVehiclesPage() {
    const { user } = useAuth();
    const isInstructor = user?.role === "instrutor";

    const [editingVehicle, setEditingVehicle] =
        useState<InstructorVehicle | null>(null);
    const [presetType, setPresetType] = useState<VehicleType | undefined>(
        undefined,
    );
    const [presetToken, setPresetToken] = useState(0);
    const [confirmingDeleteId, setConfirmingDeleteId] = useState<number | null>(
        null,
    );
    const [feedback, setFeedback] = useState<string | null>(null);
    const [deleteError, setDeleteError] = useState<string | null>(null);

    const vehiclesQuery = useMyVehicles(isInstructor);
    const createMutation = useCreateVehicle(user?.id);
    const updateMutation = useUpdateVehicle(user?.id);
    const deleteMutation = useDeleteVehicle(user?.id);

    if (!user) {
        return <Navigate to="/login" replace />;
    }

    if (!isInstructor) {
        return (
            <PageFrame title="Meus veículos">
                <section className="mx-auto max-w-2xl rounded-3xl border border-line bg-white p-8 shadow-sm">
                    <p className="text-xs font-bold uppercase tracking-[0.18em] text-soft">
                        NEXUS AUTO · Área do instrutor
                    </p>
                    <h1 className="mt-3 text-3xl font-extrabold">
                        Acesso restrito
                    </h1>
                    <p className="mt-4 text-soft" role="alert">
                        Apenas instrutores podem gerenciar veículos.
                    </p>
                    <Link
                        to="/instrutores"
                        className="mt-6 inline-flex min-h-11 items-center rounded-xl bg-ink px-5 text-sm font-bold text-white transition hover:bg-dark"
                    >
                        Voltar para instrutores
                    </Link>
                </section>
            </PageFrame>
        );
    }

    const vehicles = vehiclesQuery.data?.items ?? [];
    const declaredCategories = vehiclesQuery.data?.declared_categories ?? [];
    const categoryAlerts = vehiclesQuery.data?.category_vehicle_alerts ?? [];
    const isSaving = createMutation.isPending || updateMutation.isPending;

    async function handleFormSubmit(payload: VehiclePayload) {
        setFeedback(null);
        setDeleteError(null);
        if (editingVehicle) {
            await updateMutation.mutateAsync({
                vehicleId: editingVehicle.id,
                payload,
            });
            return;
        }
        await createMutation.mutateAsync(payload);
    }

    function handleFormSuccess(mode: "create" | "edit") {
        if (mode === "edit") {
            setEditingVehicle(null);
            setFeedback("Veículo atualizado com sucesso.");
        } else {
            setPresetType(undefined);
            setFeedback("Veículo cadastrado com sucesso.");
        }
    }

    function handleQuickAddVehicle(type: VehicleType) {
        setEditingVehicle(null);
        setConfirmingDeleteId(null);
        setFeedback(null);
        setDeleteError(null);
        setPresetType(type);
        setPresetToken((current) => current + 1);
    }

    function handleStartEdit(vehicle: InstructorVehicle) {
        setEditingVehicle(vehicle);
        setPresetType(undefined);
        setConfirmingDeleteId(null);
        setFeedback(null);
        setDeleteError(null);
    }

    function handleCancelEdit() {
        setEditingVehicle(null);
        setFeedback(null);
    }

    async function handleConfirmDelete(vehicleId: number) {
        setFeedback(null);
        setDeleteError(null);
        try {
            await deleteMutation.mutateAsync(vehicleId);
            setConfirmingDeleteId(null);
            if (editingVehicle?.id === vehicleId) {
                setEditingVehicle(null);
            }
            setFeedback("Veículo removido com sucesso.");
        } catch (error) {
            setDeleteError(
                actionErrorMessage(
                    error,
                    "Não foi possível remover o veículo. Tente novamente.",
                ),
            );
        }
    }

    const hero = (
        <div className="mx-auto max-w-6xl px-5 pb-9 pt-6 md:px-8 md:pb-12 md:pt-9">
            <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
                <div>
                    <p className="text-xs font-bold uppercase tracking-[0.18em] text-accent">
                        Área do instrutor
                    </p>
                    <h1 className="mt-2 text-3xl font-extrabold tracking-tight md:text-4xl">
                        Meus veículos
                    </h1>
                    <p className="mt-2 max-w-2xl text-sm leading-relaxed text-white/70 md:text-[15px]">
                        Cadastre e mantenha atualizados os carros e motos
                        utilizados nas aulas práticas. Eles ficam visíveis
                        diretamente no seu perfil público.
                    </p>
                </div>
                <Link
                    to={`/instrutores/${user.id}`}
                    className="inline-flex min-h-11 shrink-0 items-center justify-center rounded-2xl border border-white/15 bg-white/10 px-4 text-sm font-bold text-white transition hover:bg-white/15"
                >
                    Ver meu perfil público
                </Link>
            </div>
        </div>
    );

    return (
        <PageFrame title="Meus veículos" hero={hero}>
            {declaredCategories.length > 0 && (
                <section
                    aria-label="Categorias declaradas no perfil"
                    className="mb-6 flex flex-wrap items-center gap-2.5 rounded-2xl border border-line bg-white px-5 py-3.5 shadow-sm"
                >
                    <span className="text-xs font-bold uppercase tracking-[0.14em] text-soft">
                        Categorias declaradas no perfil:
                    </span>
                    <div className="flex flex-wrap gap-2">
                        {declaredCategories.map((category) => (
                            <span
                                key={category}
                                className="rounded-full bg-ink px-3 py-1 text-xs font-bold text-accent"
                            >
                                Categoria {category}
                            </span>
                        ))}
                    </div>
                </section>
            )}

            {categoryAlerts.length > 0 && (
                <div className="mb-6">
                    <CategoryVehicleAlertBanner
                        alerts={categoryAlerts}
                        onQuickAddVehicle={handleQuickAddVehicle}
                    />
                </div>
            )}

            <div className="mb-6 space-y-3" aria-live="polite">
                {feedback && (
                    <p
                        role="status"
                        className="rounded-2xl border border-ok-border bg-ok-bg px-5 py-3.5 text-sm font-semibold text-ok"
                    >
                        {feedback}
                    </p>
                )}
                {deleteError && (
                    <div
                        role="alert"
                        className="rounded-2xl border border-danger-border bg-danger-bg px-5 py-3.5 text-sm font-semibold text-danger"
                    >
                        {deleteError}
                    </div>
                )}
            </div>

            <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,430px)_minmax(0,1fr)]">
                <section
                    aria-label="Formulário de veículo"
                    className="rounded-[28px] border border-line bg-white p-6 shadow-sm sm:p-7"
                >
                    <VehicleForm
                        key={
                            editingVehicle
                                ? `edit-${editingVehicle.id}`
                                : `create-${presetToken}`
                        }
                        editingVehicle={editingVehicle}
                        initialType={editingVehicle ? undefined : presetType}
                        autoFocusBrandModel={
                            !editingVehicle && presetToken > 0 && Boolean(presetType)
                        }
                        isSubmitting={isSaving}
                        onSubmit={handleFormSubmit}
                        onCancelEdit={handleCancelEdit}
                        onSuccess={handleFormSuccess}
                    />
                </section>

                <section
                    aria-label="Veículos cadastrados"
                    className="rounded-[28px] border border-line bg-white p-6 shadow-sm sm:p-7"
                >
                    <div className="mb-5 flex flex-wrap items-center justify-between gap-2">
                        <div>
                            <h2 className="text-lg font-extrabold tracking-tight text-ink">
                                Veículos cadastrados
                            </h2>
                            <p className="mt-0.5 text-xs text-soft">
                                Edite as informações ou remova veículos que não
                                utiliza mais.
                            </p>
                        </div>
                        {!vehiclesQuery.isPending && !vehiclesQuery.isError && (
                            <span className="rounded-full bg-chip px-3 py-1 text-xs font-bold text-ink">
                                {vehicles.length}{" "}
                                {vehicles.length === 1
                                    ? "veículo"
                                    : "veículos"}
                            </span>
                        )}
                    </div>

                    {vehiclesQuery.isPending && (
                        <div
                            role="status"
                            className="rounded-2xl border border-line bg-cream/60 px-5 py-10 text-center text-sm font-medium text-soft"
                        >
                            Carregando veículos...
                        </div>
                    )}

                    {vehiclesQuery.isError && (
                        <div
                            role="alert"
                            className="rounded-2xl border border-danger-border bg-danger-bg p-5 text-danger"
                        >
                            <p className="text-base font-bold text-ink">
                                Não foi possível carregar os veículos.
                            </p>
                            <p className="mt-1 text-sm">
                                {actionErrorMessage(
                                    vehiclesQuery.error,
                                    "Verifique sua conexão e tente novamente.",
                                )}
                            </p>
                            <button
                                type="button"
                                onClick={() => void vehiclesQuery.refetch()}
                                className="mt-4 inline-flex min-h-11 cursor-pointer items-center rounded-xl bg-ink px-5 text-sm font-bold text-white transition hover:bg-dark"
                            >
                                Tentar novamente
                            </button>
                        </div>
                    )}

                    {!vehiclesQuery.isPending &&
                        !vehiclesQuery.isError &&
                        vehicles.length === 0 && (
                            <div className="rounded-2xl border border-dashed border-sand bg-cream/40 px-6 py-10 text-center">
                                <p className="text-base font-bold text-ink">
                                    Nenhum veículo cadastrado ainda.
                                </p>
                                <p className="mt-1.5 text-sm text-soft">
                                    Use o formulário ao lado para adicionar seu
                                    primeiro carro ou moto.
                                </p>
                            </div>
                        )}

                    {vehicles.length > 0 && (
                        <ul
                            className="space-y-3"
                            aria-label="Lista de veículos"
                            aria-busy={deleteMutation.isPending}
                        >
                            {vehicles.map((vehicle) => {
                                const isEditingThis =
                                    editingVehicle?.id === vehicle.id;
                                const isConfirmingDelete =
                                    confirmingDeleteId === vehicle.id;
                                const isDeletingThis =
                                    deleteMutation.isPending &&
                                    deleteMutation.variables === vehicle.id;

                                return (
                                    <li
                                        key={vehicle.id}
                                        className={`rounded-[22px] border p-4 transition ${
                                            isEditingThis
                                                ? "border-ink bg-cream"
                                                : "border-line bg-cream/60"
                                        }`}
                                    >
                                        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                                            <div className="flex min-w-0 items-center gap-3.5">
                                                <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-white text-ink ring-1 ring-line">
                                                    <VehicleIcon
                                                        type={vehicle.type}
                                                    />
                                                </span>
                                                <div className="min-w-0">
                                                    <div className="flex flex-wrap items-center gap-2">
                                                        <span className="text-xs font-bold uppercase tracking-[0.12em] text-soft">
                                                            {vehicle.type ===
                                                            "moto"
                                                                ? "Moto"
                                                                : "Carro"}
                                                        </span>
                                                        <span
                                                            aria-label={`Categoria ${vehicle.category}`}
                                                            className="rounded-full bg-ink px-2.5 py-0.5 text-[11px] font-bold text-accent"
                                                        >
                                                            Categoria{" "}
                                                            {vehicle.category}
                                                        </span>
                                                    </div>
                                                    <p className="mt-0.5 truncate text-[15px] font-extrabold text-ink">
                                                        {vehicle.brand_model}
                                                    </p>
                                                    <p className="mt-0.5 text-[13px] text-soft">
                                                        {vehicle.year} ·{" "}
                                                        {vehicle.transmission ===
                                                        "manual"
                                                            ? "Manual"
                                                            : "Automático"}{" "}
                                                        ·{" "}
                                                        {vehicle.dual_control
                                                            ? "Duplo comando: Sim"
                                                            : "Duplo comando: Não"}
                                                    </p>
                                                </div>
                                            </div>

                                            {!isConfirmingDelete && (
                                                <div className="flex shrink-0 items-center gap-2">
                                                    <button
                                                        type="button"
                                                        aria-label={`Editar ${vehicle.brand_model}`}
                                                        disabled={
                                                            deleteMutation.isPending
                                                        }
                                                        onClick={() =>
                                                            handleStartEdit(
                                                                vehicle,
                                                            )
                                                        }
                                                        className="inline-flex min-h-10 cursor-pointer items-center rounded-xl border border-sand bg-white px-4 text-xs font-bold text-ink transition hover:bg-chip disabled:cursor-not-allowed disabled:opacity-50"
                                                    >
                                                        Editar
                                                    </button>
                                                    <button
                                                        type="button"
                                                        aria-label={`Remover ${vehicle.brand_model}`}
                                                        disabled={
                                                            deleteMutation.isPending
                                                        }
                                                        onClick={() => {
                                                            setConfirmingDeleteId(
                                                                vehicle.id,
                                                            );
                                                            setDeleteError(null);
                                                        }}
                                                        className="inline-flex min-h-10 cursor-pointer items-center rounded-xl border border-danger-border bg-danger-bg px-4 text-xs font-bold text-danger transition hover:brightness-95 disabled:cursor-not-allowed disabled:opacity-50"
                                                    >
                                                        Remover
                                                    </button>
                                                </div>
                                            )}
                                        </div>

                                        {isConfirmingDelete && (
                                            <div
                                                role="group"
                                                aria-label={`Confirmar remoção de ${vehicle.brand_model}`}
                                                className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-danger-border bg-danger-bg/70 px-4 py-3"
                                            >
                                                <p className="text-xs font-semibold text-danger">
                                                    Deseja realmente remover{" "}
                                                    <span className="font-extrabold">
                                                        {vehicle.brand_model}
                                                    </span>
                                                    ?
                                                </p>
                                                <div className="flex items-center gap-2">
                                                    <button
                                                        type="button"
                                                        disabled={
                                                            deleteMutation.isPending
                                                        }
                                                        onClick={() =>
                                                            void handleConfirmDelete(
                                                                vehicle.id,
                                                            )
                                                        }
                                                        className="inline-flex min-h-9 cursor-pointer items-center rounded-xl bg-danger px-3.5 text-xs font-bold text-white transition hover:bg-danger/90 disabled:cursor-not-allowed disabled:opacity-60"
                                                    >
                                                        {isDeletingThis
                                                            ? "Removendo..."
                                                            : "Confirmar remoção"}
                                                    </button>
                                                    <button
                                                        type="button"
                                                        disabled={
                                                            deleteMutation.isPending
                                                        }
                                                        onClick={() =>
                                                            setConfirmingDeleteId(
                                                                null,
                                                            )
                                                        }
                                                        className="inline-flex min-h-9 cursor-pointer items-center rounded-xl border border-sand bg-white px-3.5 text-xs font-bold text-ink transition hover:bg-cream disabled:cursor-not-allowed disabled:opacity-60"
                                                    >
                                                        Cancelar
                                                    </button>
                                                </div>
                                            </div>
                                        )}
                                    </li>
                                );
                            })}
                        </ul>
                    )}
                </section>
            </div>
        </PageFrame>
    );
}
