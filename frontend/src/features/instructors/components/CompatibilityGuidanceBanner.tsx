import { Link } from "react-router-dom";

type Props = {
    message: string;
    hasFilters: boolean;
    widenUf: string | null;
    onClearFilters: () => void;
    onWiden: () => void;
};

export function CompatibilityGuidanceBanner({
    message,
    hasFilters,
    widenUf,
    onClearFilters,
    onWiden,
}: Props) {
    return (
        <div
            role="status"
            className="mt-4 rounded-[24px] border border-warn-border bg-warn-bg p-4 text-ink sm:p-5"
        >
            <p className="text-sm font-extrabold text-warn">
                Nenhuma correspondência perfeita encontrada
            </p>
            <p className="mt-1 text-sm text-ink/85">{message}</p>

            <div className="mt-3 flex flex-wrap items-center gap-2">
                {hasFilters && (
                    <button
                        type="button"
                        onClick={onClearFilters}
                        className="min-h-10 rounded-xl bg-ink px-4 text-xs font-bold text-white"
                    >
                        Limpar filtros
                    </button>
                )}
                {widenUf && (
                    <button
                        type="button"
                        onClick={onWiden}
                        className="min-h-10 rounded-xl bg-white px-4 text-xs font-bold text-ink ring-1 ring-warn-border"
                    >
                        Ver todo o estado
                    </button>
                )}
                <Link
                    to="/aluno/perfil"
                    className="inline-flex min-h-10 items-center rounded-xl px-2 text-xs font-bold text-warn underline underline-offset-2"
                >
                    Atualizar preferências
                </Link>
            </div>
        </div>
    );
}
