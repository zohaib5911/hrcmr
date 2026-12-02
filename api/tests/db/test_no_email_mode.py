"""OWN-1: with no e-mail service set up (no Resend key, no Mailpit), nothing pretends an e-mail was
sent. Sign-up signs the new admin straight in, e-mail-only steps say so openly, and an invitation
hands back its link for the inviter to pass on."""

from __future__ import annotations

import os
from collections.abc import AsyncIterator

import httpx
import pytest
from asgi_lifespan import LifespanManager
from redis.asyncio import Redis
from sqlalchemy import text
from sqlalchemy.pool import NullPool

from app.core.crypto import KeyRing, set_keyring
from app.main import create_app
from tests.db.support import DatabaseUnderTest, engine_for
from tests.db.test_auth_endpoints import PASSWORD, Mailbox, signup_body
from tests.support import TEST_REDIS_URL, build_settings, csrf_ready, step_up


async def paid(database: DatabaseUnderTest) -> None:
    """New companies start read-only on the free plan; inviting needs an active plan."""
    owner = engine_for(database.owner_url, poolclass=NullPool)
    async with owner.begin() as connection:
        await connection.execute(
            text("update companies set plan = 'premium_1y', subscription_status = 'active'")
        )
    await owner.dispose()


@pytest.fixture
async def client(database: DatabaseUnderTest) -> AsyncIterator[tuple[httpx.AsyncClient, Mailbox]]:
    set_keyring(KeyRing(keys={"k1": os.urandom(32)}, active_kid="k1", blind_key=os.urandom(32)))
    redis = Redis.from_url(TEST_REDIS_URL, decode_responses=True)
    await redis.flushdb()
    owner = engine_for(database.owner_url, poolclass=NullPool)
    async with owner.begin() as connection:
        await connection.execute(text("truncate users, companies cascade"))
    await owner.dispose()
    mail = Mailbox()
    settings = build_settings(
        database_url=database.app_url, redis_url=TEST_REDIS_URL, email_delivery=False
    )
    app = create_app(settings, mailer=mail)
    async with LifespanManager(app):
        transport = httpx.ASGITransport(app=app, raise_app_exceptions=False)
        async with httpx.AsyncClient(transport=transport, base_url="http://test") as http:
            csrf_ready(http, app)
            yield http, mail
    await redis.flushdb()
    await redis.aclose()
    set_keyring(None)


async def test_sign_up_signs_the_admin_straight_in_and_sends_nothing(
    client: tuple[httpx.AsyncClient, Mailbox],
) -> None:
    http, mail = client
    response = await http.post("/api/v1/auth/signup", json=signup_body())
    assert response.status_code == 200
    body = response.json()
    assert body["mfa_required"] is False
    assert body["me"]["user"]["email_verified"] is True
    assert mail.sent == []
    me = await http.get("/api/v1/auth/me")
    assert me.status_code == 200

    again = await http.post("/api/v1/auth/signup", json=signup_body())
    assert again.status_code == 409
    assert again.json()["error"]["code"] == "ACCOUNT_EXISTS"


async def test_email_only_steps_say_openly_that_email_is_off(
    client: tuple[httpx.AsyncClient, Mailbox],
) -> None:
    http, mail = client
    forgot = await http.post("/api/v1/auth/forgot-password", json={"email": "ada@example.com"})
    assert forgot.status_code == 503
    assert forgot.json()["error"]["code"] == "EMAIL_UNAVAILABLE"
    resend = await http.post("/api/v1/auth/resend-verification", json={"email": "ada@example.com"})
    assert resend.status_code == 503
    assert mail.sent == []


async def test_an_invitation_returns_its_link_instead_of_an_email(
    client: tuple[httpx.AsyncClient, Mailbox], database: DatabaseUnderTest
) -> None:
    http, mail = client
    assert (await http.post("/api/v1/auth/signup", json=signup_body())).status_code == 200
    await paid(database)
    await step_up(http)
    invited = await http.post(
        "/api/v1/users/invitations",
        json={
            "email": "grace@example.com",
            "first_name": "Grace",
            "last_name": "Hopper",
            "role": "employee",
        },
    )
    assert invited.status_code == 201, invited.text
    assert "/accept-invite?token=" in invited.json()["invite_link"]
    assert mail.sent == []
    assert PASSWORD  # the sign-up body above used the shared strong password


async def test_deleting_the_company_says_openly_that_the_code_cannot_be_sent(
    client: tuple[httpx.AsyncClient, Mailbox], database: DatabaseUnderTest
) -> None:
    http, mail = client
    assert (await http.post("/api/v1/auth/signup", json=signup_body())).status_code == 200
    await paid(database)
    await step_up(http)
    refused = await http.post("/api/v1/companies/me/deletion-request", json={})
    assert refused.status_code == 503
    assert refused.json()["error"]["code"] == "EMAIL_UNAVAILABLE"
    assert (await http.get("/api/v1/companies/me/deletion-request")).json() is None
    assert mail.sent == []
