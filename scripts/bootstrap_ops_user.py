#!/usr/bin/env python3
"""Verify Supabase schema readiness and provision an authorized PahaadSaathi user.

Usage:
  # Check if migrations and storage buckets are live:
  python3 scripts/bootstrap_ops_user.py --check

  # Create an email-confirmed user and assign role (citizen|responder|moderator|dispatcher|administrator):
  python3 scripts/bootstrap_ops_user.py \
    --email ops@pahaadsaathi.local \
    --password "StrongPassword123!" \
    --name "Control Room Dispatcher" \
    --role dispatcher
"""

from __future__ import annotations

import argparse
import json
import os
from pathlib import Path
import urllib.error
import urllib.request


def load_env_file(path: Path) -> None:
    if not path.exists():
        return
    for line in path.read_text().splitlines():
        line = line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        k, v = line.split("=", 1)
        os.environ.setdefault(k.strip(), v.strip())


def api_request(url: str, key: str, method: str = "GET", body: dict | None = None) -> tuple[int, dict | list | str]:
    headers = {
        "apikey": key,
        "Authorization": f"Bearer {key}",
        "Content-Type": "application/json",
    }
    data = json.dumps(body).encode("utf-8") if body is not None else None
    req = urllib.request.Request(url, data=data, headers=headers, method=method)
    try:
        with urllib.request.urlopen(req, timeout=15) as resp:
            raw = resp.read().decode("utf-8")
            return resp.status, json.loads(raw) if raw else {}
    except urllib.error.HTTPError as exc:
        raw = exc.read().decode("utf-8", errors="ignore")
        try:
            return exc.code, json.loads(raw)
        except Exception:
            return exc.code, raw


def main() -> None:
    repo_root = Path(__file__).resolve().parent.parent
    load_env_file(repo_root / "supabase" / ".env.local")

    parser = argparse.ArgumentParser(description="Bootstrap PahaadSaathi Supabase auth & ops roles")
    parser.add_argument("--check", action="store_true", help="Check live tables, buckets, and auth settings")
    parser.add_argument("--email")
    parser.add_argument("--password")
    parser.add_argument("--name", default="Operations Officer")
    parser.add_argument(
        "--role",
        default="citizen",
        choices=["citizen", "responder", "moderator", "dispatcher", "administrator"],
    )
    args = parser.parse_args()

    supa_url = os.environ.get("SUPABASE_URL", "").rstrip("/")
    secret_key = os.environ.get("SUPABASE_SERVICE_ROLE_KEY", "")
    if not supa_url or not secret_key:
        raise SystemExit("Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in supabase/.env.local")

    if args.check:
        code, spec = api_request(f"{supa_url}/rest/v1/", secret_key)
        tables = sorted(spec.get("definitions", {}).keys()) if isinstance(spec, dict) else []
        _, buckets = api_request(f"{supa_url}/storage/v1/bucket", secret_key)
        _, auth_cfg = api_request(f"{supa_url}/auth/v1/settings", secret_key)
        print("Tables:", tables)
        print("Buckets:", [b.get("id") for b in buckets] if isinstance(buckets, list) else buckets)
        print(
            "Auth Email Enabled:",
            auth_cfg.get("external", {}).get("email") if isinstance(auth_cfg, dict) else auth_cfg,
            "| Auto-confirm:",
            auth_cfg.get("mailer_autoconfirm") if isinstance(auth_cfg, dict) else None,
        )
        return

    if not args.email or not args.password:
        raise SystemExit("Provide --email and --password (or use --check)")

    # 1. Create confirmed auth user via Supabase Auth Admin API
    status, created = api_request(
        f"{supa_url}/auth/v1/admin/users",
        secret_key,
        method="POST",
        body={
            "email": args.email,
            "password": args.password,
            "email_confirm": True,
            "user_metadata": {"full_name": args.name},
        },
    )
    if status not in (200, 201):
        raise SystemExit(f"Failed to create auth user (HTTP {status}): {created}")

    user_id = created["id"]
    print(f"Created confirmed auth user: {user_id} ({args.email})")

    # 2. Update role in public.profiles (requires migrations to have been applied)
    p_status, p_resp = api_request(
        f"{supa_url}/rest/v1/profiles?id=eq.{user_id}",
        secret_key,
        method="PATCH",
        body={"role": args.role, "full_name": args.name},
    )
    if p_status not in (200, 204):
        print(
            f"Warning: could not update public.profiles (HTTP {p_status}): {p_resp}\n"
            "Make sure you have pushed supabase/migrations/001..005 first!"
        )
        return

    print(f"Assigned role '{args.role}' to {args.email} in public.profiles.")


if __name__ == "__main__":
    main()
