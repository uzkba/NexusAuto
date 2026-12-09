import type { Role } from "../api";
import { CONTENT } from "./authContent";
import { CheckIcon } from "./CheckIcon";
import { Logo } from "./Logo";
import { ProfilePreview } from "./ProfilePreview";

export function BrandPanel({ role }: { role: Role }) {
    const c = CONTENT[role];

    return (
        <aside className="asphalt relative hidden overflow-hidden text-white lg:flex lg:flex-col lg:px-12 lg:py-10 xl:px-16">
            <div
                aria-hidden
                className="absolute inset-y-0 right-0 w-2 bg-[repeating-linear-gradient(180deg,var(--color-accent)_0_28px,transparent_28px_56px)]"
            />

            <div className="rise relative flex flex-1 flex-col justify-between gap-8">
                <Logo />

                <div className="mx-auto w-full max-w-lg">
                    <h1 className="text-4xl font-extrabold leading-[1.05] tracking-tight xl:text-[42px]">
                        {c.title.lead}
                        <br />
                        <span className="text-accent">{c.title.accent}</span>
                    </h1>
                    <p className="mt-4 text-base leading-relaxed text-white/75">
                        {c.subtitle}
                    </p>

                    <ul className="mt-7 space-y-2.5">
                        {c.benefits.map((b) => (
                            <li
                                key={b.title}
                                className="flex items-start gap-3.5 rounded-2xl bg-white/6 px-4 py-3.5 ring-1 ring-white/10"
                            >
                                <CheckIcon className="mt-0.5 h-5 w-5 shrink-0 text-accent" />
                                <div>
                                    <p className="text-[15px] font-bold leading-tight">
                                        {b.title}
                                    </p>
                                    <p className="mt-0.5 text-sm leading-snug text-white/70">
                                        {b.text}
                                    </p>
                                </div>
                            </li>
                        ))}
                    </ul>
                </div>

                <div className="mx-auto w-full max-w-md">
                    <ProfilePreview role={role} />
                </div>
            </div>
        </aside>
    );
}
