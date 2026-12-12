from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.core.config import settings
from app.core.errors import register_exception_handlers
from app.routers import (
    admin_avaliacoes,
    admin_credenciamentos,
    auth,
    avaliacoes,
    catalogo,
    contatos,
    health,
    instrutores_me,
    instrutores_publico,
    notifications,
    password_reset,
    students,
)

app = FastAPI(title="NEXUS AUTO API")

app.add_middleware(
    CORSMiddleware,
    allow_origins=[settings.frontend_origin],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

register_exception_handlers(app)

app.include_router(health.router)
app.include_router(admin_credenciamentos.router)
app.include_router(catalogo.router)
app.include_router(instrutores_me.router)
app.include_router(contatos.router)
app.include_router(instrutores_publico.router)
app.include_router(avaliacoes.router)
app.include_router(notifications.router)
app.include_router(students.router)
app.include_router(auth.router)
app.include_router(password_reset.router)
app.include_router(admin_avaliacoes.router)
