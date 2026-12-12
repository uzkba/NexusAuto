from pathlib import Path
from unittest.mock import Mock

import sqlalchemy as sa
from alembic.config import Config
from alembic.script import ScriptDirectory

from app.models import ContactLog


def _assert_contact_log_columns(table: sa.Table) -> None:
    required = {"student_id", "instructor_id", "created_at"}
    assert required.issubset(table.c.keys())
    assert all(not table.c[name].nullable for name in required)
    assert isinstance(table.c.student_id.type, sa.Uuid)
    assert isinstance(table.c.instructor_id.type, sa.Uuid)
    assert isinstance(table.c.created_at.type, sa.DateTime)
    assert table.c.created_at.type.timezone is True
    assert table.c.created_at.server_default is not None
    assert {fk.target_fullname for fk in table.c.student_id.foreign_keys} == {
        "students.user_id"
    }
    assert {fk.target_fullname for fk in table.c.instructor_id.foreign_keys} == {
        "instructors.user_id"
    }


def test_existing_contact_log_model_has_required_fields():
    _assert_contact_log_columns(ContactLog.__table__)


def test_existing_contact_log_migration_has_required_fields(monkeypatch):
    backend_dir = Path(__file__).resolve().parents[1]
    scripts = ScriptDirectory.from_config(Config(str(backend_dir / "alembic.ini")))
    script = scripts.get_revision("9c4e7f2a1b3d")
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

    _assert_contact_log_columns(tables["contact_logs"])
