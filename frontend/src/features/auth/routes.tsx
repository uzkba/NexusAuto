import type { RouteObject } from "react-router-dom";
import ForgotPasswordPage from "./pages/ForgotPasswordPage";
import RegisterPage from "./pages/RegisterPage";
import ResetPasswordPage from "./pages/ResetPasswordPage";

export const authRoutes: RouteObject[] = [
    { path: "/cadastro", element: <RegisterPage /> },
    { path: "/recuperar-senha", element: <ForgotPasswordPage /> },
    { path: "/redefinir-senha", element: <ResetPasswordPage /> },
];