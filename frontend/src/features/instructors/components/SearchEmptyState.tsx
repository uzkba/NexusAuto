type Props = {
    placeLabel: string | null;
    hasFilters: boolean;
    widenUf: string | null;
    dimmed?: boolean;
    onClearFilters: () => void;
    onWiden: () => void;
};

export function SearchEmptyState({
    placeLabel,
    hasFilters,
    widenUf,
    dimmed,
    onClearFilters,
    onWiden,
}: Props) {
    const both = hasFilters && widenUf !== null;
    return (
        <div
            className={`mt-4 rounded-[28px] bg-chip p-8 text-center transition-opacity motion-reduce:transition-none ${
                dimmed ? "opacity-60" : ""
            }`}
        >
            <p className="text-lg font-bold">Nenhum instrutor encontrado</p>
            <p className="mx-auto mt-1 max-w-sm text-sm text-soft">
                {placeLabel
                    ? `Não há instrutores aprovados em ${placeLabel} com esses filtros.`
                    : "Nenhum perfil atende a todos os filtros escolhidos."}
            </p>

            {(hasFilters || widenUf) && (
                <ul
                    className={`mx-auto mt-6 grid max-w-xl gap-3 text-left ${
                        both ? "sm:grid-cols-2" : ""
                    }`}
                >
                    {hasFilters && (
                        <li className="rounded-2xl bg-white p-4">
                            <p className="font-bold">Ampliar filtros</p>
                            <p className="mt-1 text-sm text-soft">
                                Remova categoria, veículo, terreno ou horário
                                para ver mais instrutores.
                            </p>
                            <button
                                type="button"
                                onClick={onClearFilters}
                                className="mt-3 min-h-11 rounded-2xl bg-ink px-5 text-sm font-bold text-white"
                            >
                                Limpar filtros
                            </button>
                        </li>
                    )}
                    {widenUf && (
                        <li className="rounded-2xl bg-white p-4">
                            <p className="font-bold">
                                Buscar em outras cidades
                            </p>
                            <p className="mt-1 text-sm text-soft">
                                Veja instrutores de todo o estado ({widenUf}).
                            </p>
                            <button
                                type="button"
                                onClick={onWiden}
                                className="mt-3 min-h-11 rounded-2xl bg-ink px-5 text-sm font-bold text-white"
                            >
                                Ver todo o estado
                            </button>
                        </li>
                    )}
                </ul>
            )}
        </div>
    );
}
