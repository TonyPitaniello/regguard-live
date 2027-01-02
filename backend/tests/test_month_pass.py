"""Pay-once 1-month Estimator and Contractor Pro seats."""

from datetime import datetime, timedelta, timezone


def _isolate(monkeypatch):
    monkeypatch.setattr("order_service._ORDERS_BY_EMAIL", {})
    monkeypatch.setattr("order_service._ORDERS_BY_SESSION", {})
    monkeypatch.setattr("order_service._supabase_rest", lambda *args, **kwargs: None)
    monkeypatch.setattr("order_service.recover_paid_checkouts_for_email", lambda _email: 0)


def test_once_checkout_is_payment_mode_and_maps_to_the_monthly_tier():
    from stripe_service import TIER_PRICING

    partner = TIER_PRICING["partner_once"]
    pro = TIER_PRICING["contractor_pro_once"]
    assert partner["mode"] == "payment"
    assert partner["amount_cents"] == 7900
    assert partner["access_tier"] == "partner"
    assert partner["billing"] == "once"
    assert pro["mode"] == "payment"
    assert pro["amount_cents"] == 14900
    assert pro["access_tier"] == "contractor_pro"
    assert TIER_PRICING["partner"]["mode"] == "subscription"
    assert TIER_PRICING["contractor_pro"]["mode"] == "subscription"


def test_month_pass_order_grants_access_then_expires(monkeypatch):
    _isolate(monkeypatch)
    from entitlement import has_paid_access, has_pro_research_access
    from order_service import remember_order

    now = datetime.now(timezone.utc)
    remember_order(
        {
            "order_id": "ord-once",
            "tier": "partner",
            "status": "completed",
            "email": "once@example.com",
            "stripe_session_id": "cs_test_once",
            "stripe_subscription_id": "",
            "amount": 7900,
            "billing": "once",
            "pdf_status": "once",
            "created_at": now.isoformat().replace("+00:00", "Z"),
            "expires_at": (now + timedelta(days=31)).isoformat().replace("+00:00", "Z"),
        }
    )
    assert has_paid_access("once@example.com") is True
    assert has_pro_research_access("once@example.com") is False

    remember_order(
        {
            "order_id": "ord-once-old",
            "tier": "contractor_pro",
            "status": "completed",
            "email": "expired@example.com",
            "stripe_session_id": "cs_test_once_old",
            "stripe_subscription_id": "",
            "amount": 14900,
            "billing": "once",
            "pdf_status": "once",
            "created_at": (now - timedelta(days=40)).isoformat().replace("+00:00", "Z"),
            "expires_at": (now - timedelta(days=9)).isoformat().replace("+00:00", "Z"),
        }
    )
    assert has_paid_access("expired@example.com") is False
    assert has_pro_research_access("expired@example.com") is False


def test_checkout_session_builds_a_month_pass_order():
    from order_service import build_order_from_checkout_session, order_grants_access

    order = build_order_from_checkout_session(
        {
            "id": "cs_test_build_once",
            "amount_subtotal": 7900,
            "amount_total": 7900,
            "currency": "usd",
            "customer_email": "builder@example.com",
            "metadata": {
                "tier": "partner",
                "checkout_tier": "partner_once",
                "billing": "once",
                "access_days": "31",
                "email": "builder@example.com",
            },
        }
    )
    assert order["tier"] == "partner"
    assert order["billing"] == "once"
    assert order["pdf_status"] == "once"
    assert order["stripe_subscription_id"] in (None, "")
    assert order_grants_access(order) is True


def test_ic_bundle_payment_does_not_become_a_month_pass():
    from order_service import build_order_from_checkout_session, is_month_pass

    order = build_order_from_checkout_session(
        {
            "id": "cs_test_ic",
            "amount_subtotal": 150000,
            "currency": "usd",
            "metadata": {
                "tier": "ic_project",
                "checkout_tier": "ic_project",
                "billing": "one_time",
                "email": "ic@example.com",
            },
        }
    )
    assert order["tier"] == "ic_project"
    assert is_month_pass(order) is False
    assert order["pdf_status"] == "preparing"
