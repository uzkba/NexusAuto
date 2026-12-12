from pathlib import Path
from unittest.mock import Mock

import sqlalchemy as sa
from alembic.config import Config
from alembic.script import ScriptDirectory
from sqlalchemy.dialects.postgresql import CITEXT


def test_existing_migration_creates_users_schema(monkeypatch):
    backend_dir = Path(__file__).resolve().parents[1]
    scripts = ScriptDirectory.from_config(Config(str(backend_dir / "alembic.ini")))
    script = scripts.get_revision("fe90ac92ce13")
    assert script is not None

    migration = script.module
    tables = {}

    def capture_table(name, *args, **kwargs):
        table = sa.Table(name, sa.MetaData(), *args, **kwargs)
        tables[name] = table
        return table

    operations = Mock()
    operations.create_table.side_effect = capture_table
    monkeypatch.setattr(migration, "op", operations)
    migration.upgrade()

    users = tables["users"]
    required = {"email", "password_hash", "display_name", "role", "created_at"}
    assert required.issubset(users.c.keys())
    assert all(not users.c[name].nullable for name in required)
    assert isinstance(users.c.email.type, CITEXT)
    assert users.c.created_at.server_default is not None

    assert any(
        isinstance(constraint, sa.UniqueConstraint)
        and tuple(constraint.columns.keys()) == ("email",)
        for constraint in users.constraints
    )
    role_check = next(
        constraint for constraint in users.constraints if constraint.name == "ck_users_role"
    )
    assert str(role_check.sqltext) == "role IN ('aluno','instrutor','admin')"
