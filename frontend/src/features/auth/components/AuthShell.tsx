import type { ReactNode } from "react";
import type { Role } from "../api";
import { CONTENT } from "./authContent";
import { BrandPanel } from "./BrandPanel";
import { CheckIcon } from "./CheckIcon";
import { Logo } from "./Logo";

interface Props {
    role: Role;
    title?: string;
    children: ReactNode;
}

function MobileHeader() {
    return (
        <header className="asphalt relative overflow-hidden lg:hidden">
            <div className="relative mx-auto max-w-md px-5 pb-16 pt-6">
                <Logo />
            </div>
            <div aria-hidden className="road relative h-2" />
        </header>
    );
}

export function AuthShell({ role, title = "Criar conta", children }: Props) {
    const { benefits } = CONTENT[role];

    return (
        <div className="min-h-screen bg-cream text-ink lg:grid lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
            <BrandPanel role={role} />

            <div className="flex min-h-screen flex-col lg:min-h-0">
                <MobileHeader />

                <main className="flex flex-1 justify-center px-5 pb-12 lg:items-center lg:py-12">
                    <h1 className="sr-only lg:hidden">{title}</h1>

                    <div className="rise relative -mt-9 w-full max-w-md lg:mt-0 lg:max-w-115">
                        {children}

                        <ul className="mt-6 flex flex-wrap justify-center gap-2 lg:hidden">
                            {benefits.map((b) => (
                                <li
                                    key={b.short}
                                    className="flex items-center gap-1.5 rounded-full border border-line bg-white px-3 py-1.5 text-xs font-bold text-ink/80"
                                >
                                    <CheckIcon className="h-3.5 w-3.5 text-ok" />
                                    {b.short}
                                </li>
                            ))}
                        </ul>
                    </div>
                </main>
            </div>
        </div>
    );
}
