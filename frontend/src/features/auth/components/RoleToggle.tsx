import type { Role } from "../api";

const OPTIONS: { value: Role; label: string }[] = [
    { value: "aluno", label: "Sou aluno" },
    { value: "instrutor", label: "Sou instrutor" },
];

interface Props {
    value: Role;
    onChange: (role: Role) => void;
}

export function RoleToggle({ value, onChange }: Props) {
    return (
        <fieldset className="min-w-0">
            <legend className="sr-only">Tipo de conta</legend>
            <div className="grid grid-cols-2 gap-1 rounded-full bg-chip p-1">
                {OPTIONS.map((o) => (
                    <label key={o.value} className="relative cursor-pointer">
                        <input
                            type="radio"
                            name="role"
                            value={o.value}
                            checked={value === o.value}
                            onChange={() => onChange(o.value)}
                            className="peer sr-only"
                        />
                        <span className="block rounded-full px-4 py-3 text-center text-sm font-bold text-soft transition peer-checked:bg-dark peer-checked:text-white peer-checked:shadow-md peer-focus-visible:ring-4 peer-focus-visible:ring-accent/50">
                            {o.label}
                        </span>
                    </label>
                ))}
            </div>
        </fieldset>
    );
}
