import uuid
from datetime import UTC, datetime, timedelta

import pytest
from sqlalchemy import select

from app.models import Review, ReviewReport, User
from app.seed import ADMIN_ID, CARLOS_ID, seed_all


def _student_id(number: int) -> uuid.UUID:
    return uuid.UUID(int=0x1000 + number)


def _reviews(db) -> list[Review]:
    return list(db.scalars(select(Review).order_by(Review.id)).all())


def _add_report(
    db,
    review: Review,
    reporter_number: int,
    *,
    reason: str = "Conteúdo inadequado",
    created_at: datetime | None = None,
    resolved_at: datetime | None = None,
) -> ReviewReport:
    report = ReviewReport(
        review_id=review.id,
        reporter_id=_student_id(reporter_number),
        reason=reason,
        created_at=created_at,
        resolved_at=resolved_at,
    )
    db.add(report)
    db.flush()
    return report


@pytest.fixture(autouse=True)
def _seed(db):
    seed_all(db)
    db.commit()


@pytest.fixture
def admin(db, login_as) -> User:
    user = db.get(User, ADMIN_ID)
    assert user is not None
    login_as(user)
    return user


def test_admin_reports_require_authentication(client):
    response_get = client.get("/admin/denuncias")
    response_patch = client.patch("/admin/denuncias/1", json={"action": "manter"})

    for response in (response_get, response_patch):
        assert response.status_code == 401
        assert response.json() == {"detail": "Autenticação necessária."}


def test_admin_reports_reject_non_admin_roles(client, login_as, instrutor):
    login_as(instrutor)

    response_get = client.get("/admin/denuncias")
    response_patch = client.patch("/admin/denuncias/1", json={"action": "ocultar"})

    for response in (response_get, response_patch):
        assert response.status_code == 403
        assert response.json() == {
            "detail": "Apenas administradores podem acessar este recurso."
        }


def test_list_returns_only_unresolved_reports_for_visible_reviews(client, db, admin):
    visible, other_visible, hidden = _reviews(db)[:3]
    now = datetime.now(UTC)
    older = _add_report(
        db,
        visible,
        10,
        reason="Comentário ofensivo",
        created_at=now - timedelta(hours=2),
    )
    newer = _add_report(
        db,
        visible,
        11,
        reason="Informação falsa",
        created_at=now - timedelta(hours=1),
    )
    _add_report(
        db,
        other_visible,
        12,
        reason="Já analisada",
        resolved_at=now,
    )
    hidden.hidden = True
    _add_report(db, hidden, 13, reason="Não deve aparecer")
    db.commit()

    response = client.get("/admin/denuncias")

    assert response.status_code == 200
    items = response.json()
    assert [item["id"] for item in items] == [older.id, newer.id]
    first = items[0]
    assert first["reason"] == "Comentário ofensivo"
    assert first["created_at"] is not None
    assert first["review"] == {
        "id": visible.id,
        "rating": visible.rating,
        "comment": visible.comment,
        "author": {
            "id": str(visible.student_id),
            "display_name": db.get(User, visible.student_id).display_name,
        },
        "instructor": {
            "id": str(CARLOS_ID),
            "display_name": "Carlos Mendes",
        },
    }
    assert first["reporter"] == {
        "id": str(_student_id(10)),
        "display_name": db.get(User, _student_id(10)).display_name,
    }


def test_keep_resolves_only_selected_report_and_keeps_review_visible(client, db, admin):
    review = _reviews(db)[0]
    selected = _add_report(db, review, 10, reason="Analisar esta denúncia")
    other = _add_report(db, review, 11, reason="Ainda pendente")
    db.commit()

    response = client.patch(
        f"/admin/denuncias/{selected.id}",
        json={"action": "manter"},
    )

    assert response.status_code == 200
    assert response.json() == {
        "report_id": selected.id,
        "review_id": review.id,
        "action": "manter",
        "hidden": False,
        "resolved_reports": 1,
    }
    db.expire_all()
    assert db.get(ReviewReport, selected.id).resolved_at is not None
    assert db.get(ReviewReport, other.id).resolved_at is None
    assert db.get(Review, review.id).hidden is False

    remaining = client.get("/admin/denuncias")
    assert [item["id"] for item in remaining.json()] == [other.id]


def test_hide_resolves_all_active_reports_and_hides_review_atomically(client, db, admin):
    review = _reviews(db)[0]
    first = _add_report(db, review, 10, reason="Primeira denúncia")
    second = _add_report(db, review, 11, reason="Segunda denúncia")
    resolved_before = datetime(2026, 1, 1, tzinfo=UTC)
    already_resolved = _add_report(
        db,
        review,
        12,
        reason="Denúncia anterior",
        resolved_at=resolved_before,
    )
    old_updated_at = datetime(2025, 12, 1, tzinfo=UTC)
    review.updated_at = old_updated_at
    db.commit()

    response = client.patch(
        f"/admin/denuncias/{first.id}",
        json={"action": "ocultar"},
    )

    assert response.status_code == 200
    assert response.json() == {
        "report_id": first.id,
        "review_id": review.id,
        "action": "ocultar",
        "hidden": True,
        "resolved_reports": 2,
    }
    db.expire_all()
    moderated_review = db.get(Review, review.id)
    assert moderated_review is not None
    assert moderated_review.hidden is True
    assert moderated_review.updated_at > old_updated_at
    first_after = db.get(ReviewReport, first.id)
    second_after = db.get(ReviewReport, second.id)
    assert first_after.resolved_at is not None
    assert first_after.resolved_at == second_after.resolved_at
    assert db.get(ReviewReport, already_resolved.id).resolved_at == resolved_before
    assert client.get("/admin/denuncias").json() == []

    public_reviews = client.get(f"/instrutores/{CARLOS_ID}").json()["reviews"]
    assert public_reviews["count"] == 22
    assert review.id not in {item["id"] for item in public_reviews["items"]}


def test_moderation_returns_404_for_missing_report(client, admin):
    response = client.patch("/admin/denuncias/999999", json={"action": "manter"})

    assert response.status_code == 404
    assert response.json() == {"detail": "Denúncia não encontrada ou já resolvida."}


def test_moderation_returns_404_for_already_resolved_report(client, db, admin):
    review = _reviews(db)[0]
    report = _add_report(
        db,
        review,
        10,
        resolved_at=datetime.now(UTC),
    )
    db.commit()

    response = client.patch(
        f"/admin/denuncias/{report.id}",
        json={"action": "ocultar"},
    )

    assert response.status_code == 404
    assert response.json() == {"detail": "Denúncia não encontrada ou já resolvida."}
    db.expire_all()
    assert db.get(Review, review.id).hidden is False


@pytest.mark.parametrize("action", ["manter", "ocultar"])
def test_moderation_returns_409_when_review_is_already_hidden(
    client, db, admin, action
):
    review = _reviews(db)[0]
    review.hidden = True
    report = _add_report(db, review, 10)
    db.commit()

    response = client.patch(
        f"/admin/denuncias/{report.id}",
        json={"action": action},
    )

    assert response.status_code == 409
    assert response.json() == {"detail": "A avaliação já está oculta."}
    db.expire_all()
    assert db.get(ReviewReport, report.id).resolved_at is None
    assert db.get(Review, review.id) is not None


def test_moderation_rejects_unknown_action_without_changing_data(client, db, admin):
    review = _reviews(db)[0]
    report = _add_report(db, review, 10)
    db.commit()

    response = client.patch(
        f"/admin/denuncias/{report.id}",
        json={"action": "excluir"},
    )

    assert response.status_code == 422
    db.expire_all()
    assert db.get(ReviewReport, report.id).resolved_at is None
    assert db.get(Review, review.id).hidden is False
