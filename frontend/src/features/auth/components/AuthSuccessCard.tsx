import { Link } from "react-router-dom";
import { CheckIcon } from "./CheckIcon";
import { cardCls, primaryBtnCls } from "./styles";

export function AuthSuccessCard({
    title,
    message,
    linkTo,
    linkLabel,
}: {
    title: string;
    message: string;
    linkTo: string;
    linkLabel: string;
}) {
    return (
        <section className={`${cardCls} text-center`} aria-live="polite">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-ok text-white">
                <CheckIcon className="h-7 w-7" />
            </div>
            <h2 className="mt-5 text-2xl font-extrabold tracking-tight">
                {title}
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-soft">{message}</p>
            <Link to={linkTo} className={`${primaryBtnCls} mt-6`}>
                {linkLabel}
            </Link>
        </section>
    );
}
