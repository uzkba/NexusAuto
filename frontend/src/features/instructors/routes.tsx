import type { RouteObject } from "react-router-dom";
import InstructorProfilePage from "./pages/InstructorProfilePage";
import { InstructorSearchPage } from "./pages/InstructorSearchPage";
import InstructorVehiclesPage from "./pages/InstructorVehiclesPage";

export const instructorsRoutes: RouteObject[] = [
    { path: "/instrutores", element: <InstructorSearchPage /> },
    { path: "/instrutores/:id", element: <InstructorProfilePage /> },
    { path: "/instrutor/veiculos", element: <InstructorVehiclesPage /> },
];