import { Link } from "react-router-dom";

export function Logo() {
    return (
        <Link
            to="/"
            className="inline-block rounded-md text-[19px] font-extrabold tracking-tight text-white focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent/50"
        >
            NEXUS <span className="text-accent">AUTO</span>
        </Link>
    );
}
