"""
Unified Stripe Integration Service
Handles checkout sessions, webhooks, and order management for all customer segments.
Supports tiers: free, contractor_pro, ic_project, ic_annual, sponsor
"""

import os
import logging
import stripe
from typing import Dict, Any, Optional
from pydantic import BaseModel

logger = logging.getLogger(__name__)

# Configure Stripe
stripe.api_key = os.getenv("STRIPE_SECRET_KEY")
STRIPE_WEBHOOK_SECRET = os.getenv("STRIPE_WEBHOOK_SECRET")

# Tier pricing configuration
TIER_PRICING = {
    "free": {
        "name": "Contractor Free",
        "amount_cents": 0,
        "mode": None,
        "price_id": None,
    },
    "partner": {
        "name": "Estimator / Permit Runner",
        "description": "Full Bid Risk Receipt, unlocked punch list, and Saved Jobs — $79/month",
        "amount_cents": 7900,
        "mode": "subscription",
        "interval": "month",
        "price_id": os.getenv("STRIPE_PRICE_PARTNER"),
    },
    "partner_once": {
        "name": "Estimator / Permit Runner — 1 month",
        "description": "One month of Estimator / Permit Runner. Pay once. No auto-renew. $79",
        "amount_cents": 7900,
        "mode": "payment",
        "access_tier": "partner",
        "access_days": 31,
        "billing": "once",
        "price_id": os.getenv("STRIPE_PRICE_PARTNER_ONCE"),
    },
    "contractor_pro": {
        "name": "Contractor Pro",
        "description": "City Pack, fee CSV, and bid packet on top of Estimator — $149/month",
        "amount_cents": 14900,
        "mode": "subscription",
        "interval": "month",
        "price_id": os.getenv("STRIPE_PRICE_CONTRACTOR_PRO"),
    },
    "contractor_pro_once": {
        "name": "Contractor Pro — 1 month",
        "description": "One month of Contractor Pro. Pay once. No auto-renew. $149",
        "amount_cents": 14900,
        "mode": "payment",
        "access_tier": "contractor_pro",
        "access_days": 31,
        "billing": "once",
        "price_id": os.getenv("STRIPE_PRICE_CONTRACTOR_PRO_ONCE"),
    },
    "ic_project": {
        "name": "IC Diligence Bundle",
        "description": "One site: decision memo, boardroom PDF, counsel Word, and Excel — $1,500",
        "amount_cents": 150000,
        "mode": "payment",
        "price_id": os.getenv("STRIPE_PRICE_IC_PROJECT"),
    },
    "ic_annual": {
        "name": "IC Annual",
        "description": "Same Diligence Bundle ZIP for more capital sites on this email — $15,000/year",
        "amount_cents": 1500000,
        "mode": "subscription",
        "interval": "year",
        "price_id": os.getenv("STRIPE_PRICE_IC_ANNUAL"),
    },
    "sponsor": {
        "name": "Sponsor",
        "description": "Monthly sponsorship — $1,500/month",
        "amount_cents": 150000,
        "mode": "subscription",
        "interval": "month",
        "price_id": os.getenv("STRIPE_PRICE_SPONSOR"),
    },
}


class CheckoutRequest(BaseModel):
    """Request to create checkout session"""
    user_id: str
    tier: str
    success_url: str
    cancel_url: str


class OrderResponse(BaseModel):
    """Order representation"""
    id: str
    user_id: str
    stripe_session_id: Optional[str]
    stripe_payment_intent_id: Optional[str]
    amount: int
    currency: str
    status: str  # pending, completed, failed
    tier: str
    created_at: str
    updated_at: str


def is_stripe_configured() -> bool:
    """Check if Stripe is properly configured"""
    return bool(stripe.api_key and STRIPE_WEBHOOK_SECRET)


def _meta_trim(value: Optional[str], limit: int = 450) -> str:
    """Stripe metadata values max 500 chars."""
    return (value or "").strip()[:limit]


def _find_or_create_stripe_customer(email_clean: str, name: Optional[str] = None) -> Optional[str]:
    """
    Reuse Stripe Customer by email so returning buyers see saved cards
    and can pay with one click (no re-typing card data).
    """
    if not email_clean or "@" not in email_clean:
        return None
    try:
        existing = stripe.Customer.list(email=email_clean, limit=1)
        if existing.data:
            cust = existing.data[0]
            # Keep name fresh when provided
            if name and not getattr(cust, "name", None):
                try:
                    stripe.Customer.modify(cust.id, name=name.strip())
                except Exception:
                    pass
            return str(cust.id)
        created = stripe.Customer.create(
            email=email_clean,
            name=(name or "").strip() or None,
            metadata={"regguard_email": email_clean},
        )
        return str(created.id)
    except Exception as e:
        logger.warning("Stripe customer lookup/create failed for %s: %s", email_clean, e)
        return None


async def create_checkout_session(
    user_id: str,
    tier: str,
    success_url: str = "https://localhost:5173/checkout/success",
    cancel_url: str = "https://localhost:5173/checkout/cancel",
    email: Optional[str] = None,
    name: Optional[str] = None,
    trial_id: Optional[str] = None,
    referral_code: Optional[str] = None,
    site_address: Optional[str] = None,
    site_city: Optional[str] = None,
    site_state: Optional[str] = None,
    site_zip: Optional[str] = None,
    site_project_type: Optional[str] = None,
) -> Dict[str, Any]:
    """
    Create a Stripe Checkout Session for the specified tier.

    Uses mode from tier config (`payment` vs `subscription`).
    Without price_id: one-time uses price_data; subscriptions use recurring price_data.
    Optional site_* fields bind the researched address into session metadata so
    IC auto-run survives cross-device / cleared sessionStorage (premortem F1/F10).

    Returning customers: attaches Stripe Customer so Checkout shows saved cards
    (payment button without re-entering card details).
    """
    if not is_stripe_configured():
        raise ValueError("Stripe is not configured. Set STRIPE_SECRET_KEY and STRIPE_WEBHOOK_SECRET.")

    if tier not in TIER_PRICING:
        raise ValueError(f"Invalid tier: {tier}")

    if tier == "free":
        return {
            "checkout_url": None,
            "session_id": None,
            "message": "Free tier - no payment required",
        }

    try:
        tier_config = TIER_PRICING[tier]
        mode = tier_config.get("mode") or "subscription"
        # Dashboard Price objects have drifted. One live Contractor Pro Price
        # still told buyers "unlimited site diligence lookups." Checkout copy
        # comes from TIER_PRICING so the line they read matches the product.
        price_id = None
        amount_cents = tier_config["amount_cents"]
        credit_applied_usd = 0.0
        email_clean = (email or "").strip().lower()
        if email_clean and not price_id:
            try:
                from account_credits import consume_credit, get_balance_usd

                bal = get_balance_usd(email_clean)
                if bal > 0:
                    # Apply at most the line amount minus $1 floor
                    max_apply = max(0.0, (amount_cents - 100) / 100.0)
                    apply = min(bal, max_apply)
                    if apply >= 1:
                        credit_applied_usd = consume_credit(
                            email_clean, apply, reason=f"checkout:{tier}"
                        )
                        amount_cents = max(100, amount_cents - int(round(credit_applied_usd * 100)))
            except Exception as e:
                logger.warning("account credit apply failed: %s", e)

        # SaaS sold to businesses. Tax sits on top of the page price.
        product_data = {
            "name": tier_config["name"],
            "description": tier_config.get("description") or tier_config["name"],
            "tax_code": "txcd_10103001",
        }
        if price_id:
            line_items = [{"price": price_id, "quantity": 1}]
        elif mode == "subscription":
            # Works without Dashboard Price ID (Partner / fallback)
            line_items = [
                {
                    "price_data": {
                        "currency": "usd",
                        "unit_amount": amount_cents,
                        "tax_behavior": "exclusive",
                        "recurring": {
                            "interval": tier_config.get("interval") or "month",
                        },
                        "product_data": product_data,
                    },
                    "quantity": 1,
                }
            ]
        else:
            line_items = [
                {
                    "price_data": {
                        "currency": "usd",
                        "unit_amount": amount_cents,
                        "tax_behavior": "exclusive",
                        "product_data": product_data,
                    },
                    "quantity": 1,
                }
            ]
            mode = "payment"

        access_tier = str(tier_config.get("access_tier") or tier)
        billing = str(
            tier_config.get("billing")
            or ("once" if tier in ("partner_once", "contractor_pro_once") else ("one_time" if mode == "payment" else "subscription"))
        )
        metadata = {
            "user_id": user_id,
            "tier": access_tier,
            "checkout_tier": tier,
            "billing": billing,
        }
        if tier_config.get("access_days"):
            metadata["access_days"] = str(int(tier_config["access_days"]))
        if credit_applied_usd:
            metadata["credit_applied_usd"] = str(credit_applied_usd)
        if email_clean:
            metadata["email"] = email_clean
        if name:
            metadata["name"] = name.strip()
        if trial_id:
            metadata["trial_id"] = trial_id
        if referral_code:
            metadata["referral_code"] = str(referral_code).strip().lower()[:64]

        sa = _meta_trim(site_address)
        sc = _meta_trim(site_city, 120)
        ss = _meta_trim(site_state, 32)
        sz = _meta_trim(site_zip, 16)
        spt = _meta_trim(site_project_type, 64)
        if sa:
            metadata["site_address"] = sa
        if sc:
            metadata["site_city"] = sc
        if ss:
            metadata["site_state"] = ss
        if sz:
            metadata["site_zip"] = sz
        if spt:
            metadata["site_project_type"] = spt
        if sa and sc and ss and sz:
            metadata["site_label"] = _meta_trim(f"{sa}, {sc}, {ss} {sz}")

        billing_meta = {
            key: metadata[key]
            for key in ("tier", "checkout_tier", "billing", "access_days", "email", "user_id")
            if metadata.get(key)
        }

        # success_url may already include ?unlock=&email= — never append a second "?"
        sep = "&" if "?" in (success_url or "") else "?"
        success_with_session = f"{success_url}{sep}session_id={{CHECKOUT_SESSION_ID}}"

        create_kwargs: Dict[str, Any] = {
            "payment_method_types": ["card"],
            "mode": mode,
            "line_items": line_items,
            "success_url": success_with_session,
            "cancel_url": cancel_url,
            "metadata": metadata,
            # Present USD. Adaptive pricing was quoting lira to non-US browsers.
            "adaptive_pricing": {"enabled": False},
            # Stripe Tax needs the billing address. The company tax ID is optional.
            "billing_address_collection": "required",
            "automatic_tax": {"enabled": True},
            "tax_id_collection": {"enabled": True},
        }
        # Every paid plan gets a numbered Stripe invoice.
        # Subscriptions (Estimator, Contractor Pro, IC Annual, Sponsor) are
        # invoiced by Billing on the first charge and each renewal.
        # The one-time IC Diligence Bundle is a payment, so it needs
        # invoice_creation or Stripe only sends a receipt.
        product_name = tier_config["name"]
        if mode == "subscription":
            create_kwargs["subscription_data"] = {
                "description": product_name,
                "metadata": billing_meta,
            }
        else:
            create_kwargs["invoice_creation"] = {
                "enabled": True,
                "invoice_data": {
                    "description": product_name,
                    "metadata": billing_meta,
                },
            }
            if billing_meta:
                create_kwargs["payment_intent_data"] = {
                    "metadata": billing_meta,
                    "description": product_name,
                }

        customer_id = _find_or_create_stripe_customer(email_clean, name) if email_clean else None
        if customer_id:
            create_kwargs["customer"] = customer_id
            # Checkout writes the address and name the buyer confirms onto this customer.
            create_kwargs["customer_update"] = {"address": "auto", "name": "auto"}
            # Returning buyers: show saved cards; first-time: offer to save for next run
            create_kwargs["saved_payment_method_options"] = {
                "payment_method_save": "enabled",
            }
        elif email_clean:
            create_kwargs["customer_email"] = email_clean

        try:
            session = stripe.checkout.Session.create(**create_kwargs)
        except stripe.error.InvalidRequestError as e:
            # Older Stripe accounts may reject saved cards, or tax until a
            # registration is active. Keep the charge path working.
            logger.warning("Checkout create failed (%s); retrying a plainer session", e)
            message = str(e).lower()
            create_kwargs.pop("adaptive_pricing", None)
            create_kwargs.pop("saved_payment_method_options", None)
            create_kwargs.pop("payment_method_collection", None)
            if "tax" in message or "customer_update" in message:
                create_kwargs.pop("automatic_tax", None)
                create_kwargs.pop("tax_id_collection", None)
                create_kwargs.pop("customer_update", None)
            session = stripe.checkout.Session.create(**create_kwargs)

        logger.info(
            f"✅ Checkout session created: {session.id} for user {user_id} "
            f"tier={tier} mode={mode} customer={customer_id or 'email'}"
        )

        return {
            "checkout_url": session.url,
            "session_id": session.id,
            "customer_id": customer_id,
            "has_saved_customer": bool(customer_id),
        }

    except stripe.error.StripeError as e:
        logger.error(f"❌ Stripe error creating checkout: {e}")
        raise ValueError(f"Failed to create checkout session: {str(e)}") from e
    except Exception as e:
        logger.error(f"❌ Unexpected error creating checkout: {e}")
        raise ValueError(f"Unexpected error: {str(e)}") from e


async def get_order(order_id: str) -> Optional[Dict[str, Any]]:
    """Retrieve an order from the database."""
    logger.info(f"📋 Retrieving order: {order_id}")
    return None


async def get_user_orders(user_id: str, limit: int = 10) -> list:
    """Retrieve all orders for a user."""
    logger.info(f"📋 Retrieving orders for user: {user_id}")
    return []


async def handle_webhook(event: Dict[str, Any]) -> Dict[str, Any]:
    """Handle Stripe webhook events."""
    event_type = event.get("type")
    data = event.get("data", {}).get("object", {})

    logger.info(f"🔔 Processing webhook: {event_type}")

    try:
        if event_type == "checkout.session.completed":
            return await handle_checkout_session_completed(data)
        elif event_type == "invoice.payment_succeeded":
            return await handle_invoice_payment_succeeded(data)
        elif event_type == "invoice.payment_failed":
            return await handle_invoice_payment_failed(data)
        elif event_type == "customer.subscription.deleted":
            return await handle_subscription_deleted(data)
        elif event_type == "customer.subscription.updated":
            return await handle_subscription_updated(data)
        elif event_type == "charge.refunded":
            return await handle_charge_refunded(data)
        else:
            logger.info(f"ℹ️ Unhandled event type: {event_type}")
            return {"status": "unhandled"}
    except Exception as e:
        logger.error(f"❌ Error handling webhook: {e}")
        raise


async def handle_checkout_session_completed(session_data: Dict[str, Any]) -> Dict[str, Any]:
    session_id = session_data.get("id")
    metadata = session_data.get("metadata", {})
    user_id = metadata.get("user_id")
    tier = metadata.get("tier")

    logger.info(f"✅ Checkout session completed: {session_id} for user {user_id}")

    return {
        "status": "success",
        "session_id": session_id,
        "user_id": user_id,
        "tier": tier,
    }


async def handle_invoice_payment_succeeded(invoice_data: Dict[str, Any]) -> Dict[str, Any]:
    invoice_id = invoice_data.get("id")
    from billing_lifecycle import apply_stripe_event

    apply_stripe_event({"type": "invoice.payment_succeeded", "data": {"object": invoice_data}})
    logger.info(f"💰 Invoice payment succeeded: {invoice_id}")
    return {"status": "success", "invoice_id": invoice_id}


async def handle_invoice_payment_failed(invoice_data: Dict[str, Any]) -> Dict[str, Any]:
    invoice_id = invoice_data.get("id")
    from billing_lifecycle import apply_stripe_event

    apply_stripe_event({"type": "invoice.payment_failed", "data": {"object": invoice_data}})
    logger.warning(f"⚠️ Invoice payment failed: {invoice_id}")
    return {"status": "failed", "invoice_id": invoice_id}


async def handle_subscription_deleted(subscription_data: Dict[str, Any]) -> Dict[str, Any]:
    subscription_id = subscription_data.get("id")
    from billing_lifecycle import apply_stripe_event

    apply_stripe_event(
        {"type": "customer.subscription.deleted", "data": {"object": subscription_data}}
    )
    logger.info(f"🔄 Subscription deleted: {subscription_id}")
    return {"status": "deleted", "subscription_id": subscription_id}


async def handle_subscription_updated(subscription_data: Dict[str, Any]) -> Dict[str, Any]:
    from billing_lifecycle import apply_stripe_event

    result = apply_stripe_event(
        {"type": "customer.subscription.updated", "data": {"object": subscription_data}}
    )
    return {"status": str(result.get("status") or "acknowledged"), "subscription_id": subscription_data.get("id")}


async def handle_charge_refunded(charge_data: Dict[str, Any]) -> Dict[str, Any]:
    from billing_lifecycle import apply_stripe_event

    result = apply_stripe_event({"type": "charge.refunded", "data": {"object": charge_data}})
    return {"status": str(result.get("status") or "acknowledged"), "charge_id": charge_data.get("id")}


def verify_webhook_signature(payload: bytes, signature: str) -> bool:
    """Verify Stripe webhook signature. Empty signature fails when the secret is set."""
    if not STRIPE_WEBHOOK_SECRET:
        logger.warning("⚠️ STRIPE_WEBHOOK_SECRET not set, skipping verification")
        return True
    if not (signature or "").strip():
        logger.warning("⚠️ Webhook signature missing")
        return False

    try:
        stripe.Webhook.construct_event(payload, signature, STRIPE_WEBHOOK_SECRET)
        return True
    except ValueError:
        logger.warning("⚠️ Invalid webhook signature format")
        return False
    except stripe.error.SignatureVerificationError:
        logger.warning("⚠️ Webhook signature verification failed")
        return False
    except Exception as e:
        logger.error(f"❌ Error verifying webhook signature: {e}")
        return False
