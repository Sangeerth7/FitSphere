import base64
from decimal import Decimal
import hashlib
import hmac
import json
from typing import Optional
import urllib.error
import urllib.request

from django.conf import settings


class RazorpayGatewayError(Exception):
    pass


def is_razorpay_configured():
    return bool(
        getattr(settings, "RAZORPAY_KEY_ID", "")
        and getattr(settings, "RAZORPAY_KEY_SECRET", "")
    )


def create_razorpay_order(*, amount_inr: Decimal, receipt_tag: str, notes: Optional[dict] = None):
    """Create a real Razorpay Order via /v1/orders (amount in INR -> paise)."""
    if not is_razorpay_configured():
        raise RazorpayGatewayError("Razorpay API keys are not configured on the server.")

    amount_paise = int((Decimal(amount_inr) * Decimal("100")).quantize(Decimal("1")))
    if amount_paise < 100:
        raise RazorpayGatewayError("Minimum Razorpay payment is ₹1.00.")

    payload = json.dumps({
        "amount": amount_paise,
        "currency": "INR",
        "receipt": receipt_tag[:40],
        "notes": notes or {},
    }).encode("utf-8")

    creds = f"{settings.RAZORPAY_KEY_ID}:{settings.RAZORPAY_KEY_SECRET}".encode("utf-8")
    auth_header = base64.b64encode(creds).decode("ascii")

    req = urllib.request.Request(
        "https://api.razorpay.com/v1/orders",
        data=payload,
        headers={
            "Authorization": f"Basic {auth_header}",
            "Content-Type": "application/json",
            "Accept": "application/json",
        },
        method="POST",
    )

    try:
        with urllib.request.urlopen(req, timeout=15) as resp:
            return json.loads(resp.read().decode("utf-8"))
    except urllib.error.HTTPError as exc:
        raw = exc.read().decode("utf-8", errors="ignore")
        try:
            err_json = json.loads(raw)
            msg = err_json.get("error", {}).get("description") or raw
        except ValueError:
            msg = raw or str(exc)
        raise RazorpayGatewayError(f"Razorpay error: {msg}") from exc
    except urllib.error.URLError as exc:
        raise RazorpayGatewayError(f"Unable to reach Razorpay API: {exc.reason}") from exc


def verify_checkout_signature(*, order_id: str, payment_id: str, signature: str) -> bool:
    """Verify Razorpay Checkout HMAC-SHA256 signature."""
    secret = getattr(settings, "RAZORPAY_KEY_SECRET", "")
    if not secret or not order_id or not payment_id or not signature:
        return False
    message = f"{order_id}|{payment_id}".encode("utf-8")
    expected = hmac.new(secret.encode("utf-8"), message, hashlib.sha256).hexdigest()
    return hmac.compare_digest(expected, signature.strip())


def verify_webhook_signature(*, raw_body: bytes, signature_header: str) -> bool:
    """Verify Razorpay webhook HMAC-SHA256 signature header."""
    secret = getattr(settings, "RAZORPAY_WEBHOOK_SECRET", "")
    if not secret or not raw_body or not signature_header:
        return False
    expected = hmac.new(secret.encode("utf-8"), raw_body, hashlib.sha256).hexdigest()
    return hmac.compare_digest(expected, signature_header.strip())
