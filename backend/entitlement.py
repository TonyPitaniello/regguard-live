"""Paid-tier entitlement checks for deeper research routing."""

from __future__ import annotations

import logging
from typing import Any, Dict, Optional, Set

logger = logging.getLogger(__name__)

PAID_TIERS: Set[str] = {
    "partner",
    "contractor_pro",
    "ic_project",
    "ic_annual",
    "ic_consultant",
    "sponsor",
}

# Research depth / paid_local_confirm — Estimator ($79) deliberately excluded.
# $149 buys deep scout + the City Pack desk on ordinary lookups.
# IC Project and IC Annual buy the counsel ZIP for a bound site. Generate IC
# still runs full scout for that site. They do not grant the $149 lookup plan.
PRO_RESEARCH_TIERS: Set[str] = {
    "contractor_pro",
    "sponsor",
}


def _normalize_email(email: Optional[str]) -> str:
    return (email or "").strip().lower()


def _order_tiers_for_email(email_l: str) -> list[str]:
    tiers: list[str] = []
    try:
        from order_service import list_orders_for_email

        from order_service import order_grants_access

        for order in list_orders_for_email(email_l):
            tier = (order.get("tier") or "").strip().lower()
            if tier in PAID_TIERS and order_grants_access(order):
                if tier not in tiers:
                    tiers.append(tier)
    except Exception as e:
        logger.warning("order tier list failed for %s: %s", email_l, e)
    return tiers


def _stripe_paid_for_email(email_l: str) -> bool:
    """Fallback: active Stripe subscription or recent paid Checkout for this email."""
    import os

    key = (os.getenv("STRIPE_SECRET_KEY") or "").strip()
    if not key:
        return False
    try:
        import stripe

        stripe.api_key = key
        customers = stripe.Customer.list(email=email_l, limit=5)
        for cust in customers.data:
            subs = stripe.Subscription.list(customer=cust.id, status="all", limit=10)
            for sub in subs.data:
                # past_due is a denied renewal. Access ends until Stripe is paid again.
                if getattr(sub, "status", "") in ("active", "trialing"):
                    return True
            sessions = stripe.checkout.Session.list(customer=cust.id, limit=10)
            for sess in sessions.data:
                # Subscription seats come from the subscription status above.
                if getattr(sess, "mode", "") == "subscription":
                    continue
                if getattr(sess, "payment_status", "") != "paid":
                    continue
                if _checkout_charge_refunded(sess):
                    continue
                if _month_pass_session_expired(sess):
                    continue
                return True
    except Exception as e:
        logger.warning("Stripe entitlement fallback failed for %s: %s", email_l, e)
    return False


def _month_pass_session_expired(session: Any) -> bool:
    """Pay-once 1-month Estimator / Pro seats end after 31 days."""
    import time

    metadata = getattr(session, "metadata", None) or {}
    if not isinstance(metadata, dict):
        try:
            metadata = dict(metadata)
        except Exception:
            metadata = {}
    checkout_tier = str(metadata.get("checkout_tier") or metadata.get("tier") or "").strip().lower()
    billing = str(metadata.get("billing") or "").strip().lower()
    month_pass = billing == "once" or checkout_tier in ("partner_once", "contractor_pro_once")
    if not month_pass:
        return False
    created = int(getattr(session, "created", 0) or 0)
    if created <= 0:
        return False
    try:
        days = int(metadata.get("access_days") or 31)
    except Exception:
        days = 31
    return time.time() >= created + (days * 86400)


def _checkout_charge_refunded(session: Any) -> bool:
    """True when the one-time Checkout charge was fully refunded."""
    try:
        import stripe
    except ImportError:
        return False
    payment_intent = getattr(session, "payment_intent", None)
    if not payment_intent:
        return False
    try:
        if isinstance(payment_intent, str):
            payment_intent = stripe.PaymentIntent.retrieve(payment_intent)
        charge = getattr(payment_intent, "latest_charge", None)
        if isinstance(charge, str):
            charge = stripe.Charge.retrieve(charge)
        if charge is None:
            return False
        if getattr(charge, "refunded", False):
            return True
        amount = int(getattr(charge, "amount", 0) or 0)
        refunded = int(getattr(charge, "amount_refunded", 0) or 0)
        return amount > 0 and refunded >= amount
    except Exception as e:
        logger.warning("Refund check failed: %s", e)
        return False


def has_paid_access(email: Optional[str]) -> bool:
    """True if this email has any paid habit tier (Estimator / Pro / IC)."""
    email_l = _normalize_email(email)
    if not email_l or "@" not in email_l:
        return False
    if _order_tiers_for_email(email_l):
        return True
    # A recorded order that no longer grants access must not be revived by an
    # old paid Checkout session. Stripe is the fallback only when no order exists.
    try:
        from order_service import list_orders_for_email

        if list_orders_for_email(email_l):
            return False
    except Exception as e:
        logger.warning("order list failed for %s: %s", email_l, e)
    if _stripe_paid_for_email(email_l):
        return True
    return False


def has_pro_research_access(email: Optional[str]) -> bool:
    """
    True for Contractor Pro and Sponsor — not Estimator, and not an IC order alone.

    An IC Diligence Bundle or IC Annual email gets full scout only when this run
    is Generate IC for a bound site. Daily City Pack lookups stay on Contractor Pro.
    """
    email_l = _normalize_email(email)
    if not email_l or "@" not in email_l:
        return False
    for tier in _order_tiers_for_email(email_l):
        if tier in PRO_RESEARCH_TIERS:
            return True
    return False


def has_partner_habit_access(email: Optional[str]) -> bool:
    """Estimator / Permit Runner or higher — habit unlocks without Pro research."""
    return has_paid_access(email)


def has_ic_access(email: Optional[str]) -> bool:
    """True when this email has an IC Diligence Bundle or IC Annual order."""
    email_l = _normalize_email(email)
    if not email_l or "@" not in email_l:
        return False
    from ic_project_fulfillment import is_ic_tier

    return any(is_ic_tier(tier) for tier in _order_tiers_for_email(email_l))


def resolve_run_access(
    email: Optional[str],
    research_mode: Optional[str] = None,
    generate_ic_report: bool = False,
) -> Dict[str, bool]:
    """
    Client mode selects a path. It cannot grant a tier this email has not paid for.

    Free mode still downgrades a paid email (explicit free preview).
    Partner mode keeps Estimator only when has_paid_access is already true.
    Pro / IC flags do not promote an unpaid email into paid local confirm or Universal Scout.
    """
    habit_paid = has_paid_access(email)
    pro_research = has_pro_research_access(email)
    ic_access = has_ic_access(email)
    mode = (research_mode or "").strip().lower()
    force_free = mode in ("free", "preview", "instant")
    force_partner = mode in ("partner", "estimator")
    force_pro = mode in ("pro", "contractor_pro", "deep")
    want_ic = bool(generate_ic_report) or mode == "ic"

    if force_free and not want_ic:
        habit_paid = False
        pro_research = False
    elif force_partner and not want_ic:
        # Paid Pro email can still ask for the Estimator habit view.
        pro_research = False
    elif force_pro or want_ic:
        if want_ic and ic_access:
            pro_research = True
            habit_paid = True
        elif not pro_research:
            # Unpaid, or Estimator asking for Pro — do not invent Pro depth.
            pro_research = False

    force_scout = bool(want_ic and ic_access and pro_research)
    return {
        "habit_paid": habit_paid,
        "pro_research": pro_research,
        "force_scout": force_scout,
    }


def analysis_is_ic_depth(analysis: Optional[Dict[str, Any]]) -> bool:
    """True only for a completed IC Project run — not free Instant Preview."""
    if not isinstance(analysis, dict):
        return False
    if analysis.get("preview") is True:
        return False
    if analysis.get("research_incomplete") is True:
        return False
    if analysis.get("depth_claim_honest") is False:
        return False
    honesty = analysis.get("honesty") if isinstance(analysis.get("honesty"), dict) else {}
    source = str(honesty.get("source") or "").strip().lower()
    if source in ("instant", "preview", "client_instant"):
        return False
    depth_tier = str(analysis.get("depth_tier") or "").strip().lower()
    research_depth = str(analysis.get("research_depth") or "").strip().lower()
    return depth_tier == "ic_full" or research_depth in ("ic", "ic_full")


def analysis_is_pro_desk_depth(analysis: Optional[Dict[str, Any]]) -> bool:
    """
    True when THIS run earned the Contractor Pro desk (City Pack / CSV / bid packet).
    Free FinOps and Estimator habit runs must never unlock desk PDFs.
    """
    if not isinstance(analysis, dict):
        return False
    depth = str(analysis.get("research_depth") or "").strip().lower()
    tier = str(analysis.get("depth_tier") or "").strip().lower()
    access = str(analysis.get("access_tier") or "").strip().lower()
    if depth in ("free", "instant", "preview") or tier in ("free", "instant", "preview"):
        return False
    if depth in ("partner", "estimator") or tier in ("partner", "estimator"):
        return False
    if access in ("free", "partner", "estimator"):
        # Stamp wins when depth missing/ambiguous — never invent Pro desk on Free/Estimator
        if depth in ("",) and tier in ("",):
            return False
        if depth in ("free", "instant", "preview", "partner", "estimator"):
            return False
    if depth in ("pro", "pro_partial", "pro_light", "pro_local", "ic", "ic_full") or depth.startswith(
        "pro_"
    ):
        return True
    if tier in ("pro_light", "pro_local", "pro_partial", "ic_full") or tier.startswith("pro_"):
        return True
    if access in ("contractor_pro", "pro", "ic", "ic_project", "ic_consultant", "ic_annual", "sponsor"):
        # Only if depth isn't explicitly free/partner (handled above)
        return depth not in ("free", "instant", "preview", "partner", "estimator", "")
    return False


def assert_pro_desk_access(analysis: Optional[Dict[str, Any]], *, artifact: str = "City Pack") -> None:
    """Hard paywall: Full City Pack / fee CSV / bid packet require Pro-depth (or IC) results."""
    from fastapi import HTTPException

    if analysis_is_pro_desk_depth(analysis):
        return
    depth = ""
    if isinstance(analysis, dict):
        depth = str(analysis.get("research_depth") or analysis.get("depth_tier") or "free").strip().lower()
    if depth in ("partner", "estimator"):
        raise HTTPException(
            status_code=403,
            detail=(
                f"{artifact} is on the Contractor Pro bid desk ($149/mo). "
                "Estimator ($79) includes the forwardable Receipt and unlocked punch — "
                "upgrade to Pro for Full City Pack PDF, fee/punch CSV, and bid packet."
            ),
        )
    raise HTTPException(
        status_code=403,
        detail=(
            f"{artifact} is not included on Free Lookups. "
            "Start Estimator / Permit Runner ($79/mo) for the Receipt habit, or "
            "Contractor Pro ($149/mo) for Full City Pack PDF, CSV, and bid packet."
        ),
    )


def assert_ic_artifact_access(email: Optional[str], analysis: Optional[Dict[str, Any]]) -> Dict[str, Any]:
    """
    Hard paywall for IC Diligence Bundle / boardroom / DOCX / evidence exports.

    Requires:
      1) This analysis is IC-depth (not free Instant Preview)
      2) Email has IC Project access for THIS site ($1,500 per site)
    """
    from fastapi import HTTPException

    from ic_project_fulfillment import evaluate_ic_site_access

    email_l = _normalize_email(email)
    if not email_l or "@" not in email_l:
        raise HTTPException(
            status_code=403,
            detail="IC Diligence Bundle requires the purchase email on the request.",
        )
    if not analysis_is_ic_depth(analysis):
        raise HTTPException(
            status_code=403,
            detail=(
                "IC Diligence Bundle requires a completed bundle run for this site. "
                "Free Instant Preview cannot download the $1,500 counsel ZIP — "
                "confirm the pin, purchase the bundle if needed, and re-run with Generate IC Report."
            ),
        )

    pi = analysis.get("project_info") if isinstance(analysis, dict) else None
    pi = pi if isinstance(pi, dict) else {}
    access = evaluate_ic_site_access(
        email_l,
        address=str(pi.get("address") or ""),
        city=str(pi.get("city") or ""),
        state=str(pi.get("state") or ""),
        zip_code=str(pi.get("zip") or ""),
    )
    if not access.get("allowed"):
        raise HTTPException(
            status_code=403,
            detail=str(
                access.get("message")
                or (
                    "The IC Diligence Bundle is $1,500 per site. This email has no unused credit for this address."
                )
            ),
        )
    return access


def access_summary(
    email: Optional[str],
    *,
    address: str = "",
    city: str = "",
    state: str = "",
    zip_code: str = "",
) -> Dict[str, Any]:
    email_l = _normalize_email(email)
    paid = has_paid_access(email_l)
    deep_research = has_pro_research_access(email_l)
    tiers: list[str] = []
    ic_report_pending = False
    has_ic = False
    has_ic_pdfs = False
    ic_site: Dict[str, Any] = {
        "allowed": False,
        "mode": "need_purchase",
        "order_id": None,
        "bound_site": "",
        "site_fingerprint": "",
        "message": "The IC Diligence Bundle is $1,500 per site.",
    }
    if email_l:
        try:
            from order_service import list_orders_for_email
            from ic_project_fulfillment import (
                evaluate_ic_site_access,
                is_ic_tier,
                pdfs_are_ready,
            )

            for order in list_orders_for_email(email_l):
                tier = (order.get("tier") or "").strip().lower()
                if tier in PAID_TIERS and tier not in tiers:
                    tiers.append(tier)
                if is_ic_tier(tier):
                    has_ic = True
                    if pdfs_are_ready(order.get("pdfs")):
                        has_ic_pdfs = True
            # Pending only when IC purchased and PDFs not ready yet
            ic_report_pending = has_ic and not has_ic_pdfs
            if address or city or zip_code:
                ic_site = evaluate_ic_site_access(
                    email_l,
                    address=address,
                    city=city,
                    state=state,
                    zip_code=zip_code,
                )
            elif has_ic:
                # No site in query — report generic pending / bound status only
                ic_site = evaluate_ic_site_access(email_l)
        except Exception:
            pass
    return {
        "email": email_l,
        "paid": paid,
        "deep_research": deep_research,
        "habit_access": paid,
        "pro_research": deep_research,
        "tiers": tiers,
        "primary_tier": tiers[0] if tiers else ("free" if email_l else "anonymous"),
        "ic_report_pending": ic_report_pending,
        "ic_pdfs_ready": has_ic_pdfs,
        "ic_site": ic_site,
    }
