"""
BasaltCredit Phase 3 Production Browser QA & Viewport Audit
Verifies /, /app, and /proof at 1440x900 (desktop) and 390x844 (mobile):
  - 0 console errors
  - 0 page errors
  - 0 hydration warnings
  - 0 horizontal overflow (scrollWidth <= innerWidth)
  - Live Chain 97 RPC read confirmed (BNB/USD price rendered on page)
Saves screenshots + qa-report.json into evidence/phase3/.
"""

import json
import os
import re
import sys
import time
from pathlib import Path
from playwright.sync_api import sync_playwright

BASE_URL = os.environ.get("QA_BASE_URL", "http://127.0.0.1:3107")
ROOT = Path(__file__).resolve().parent.parent
OUT_DIR = Path(os.environ.get("QA_OUT_DIR", str(ROOT / "evidence" / "phase4"))).resolve()
REPORT_NAME = os.environ.get("QA_REPORT_NAME", "prod-qa.json")
OUT_DIR.mkdir(parents=True, exist_ok=True)

ROUTES = [
    ("home", "/"),
    ("app", "/app"),
    ("proof", "/proof"),
]

VIEWPORTS = [
    ("desktop", {"width": 1440, "height": 900}),
    ("mobile", {"width": 390, "height": 844}),
]


def main():
    report = {
        "baseUrl": BASE_URL,
        "timestampUtc": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
        "checks": [],
        "allPassed": True,
    }

    with sync_playwright() as p:
        try:
            browser = p.chromium.launch(headless=True, channel="chrome")
        except Exception:
            browser = p.chromium.launch(headless=True)
        # Allow Windows Chromium network service to settle after cold launch
        time.sleep(2.5)

        for vp_name, vp in VIEWPORTS:
            context = browser.new_context(viewport=vp)
            for route_name, route_path in ROUTES:
                page = context.new_page()
                console_errors = []
                page_errors = []
                hydration_warnings = []

                def on_console(msg):
                    txt = msg.text or ""
                    if msg.type == "error":
                        console_errors.append(txt)
                    if "hydrat" in txt.lower():
                        hydration_warnings.append(txt)

                page.on("console", on_console)
                page.on("pageerror", lambda err: page_errors.append(str(err)))

                url = f"{BASE_URL}{route_path}"
                resp = None
                for attempt in range(4):
                    console_errors.clear()
                    page_errors.clear()
                    hydration_warnings.clear()
                    try:
                        resp = page.goto(url, wait_until="domcontentloaded", timeout=45_000)
                        try:
                            page.wait_for_load_state("networkidle", timeout=15_000)
                        except Exception:
                            pass
                        break
                    except Exception:
                        if attempt == 3:
                            raise
                        time.sleep(2.0)
                status = resp.status if resp else 0

                # Wait up to 12s for live Chain 97 BNB/USD price to render
                live_price = None
                for _ in range(12):
                    body_text = page.inner_text("body")
                    m = re.search(r"BNB\s*\$([0-9]+\.[0-9]{2})|\$([0-9]{3}\.[0-9]{2})", body_text)
                    if m:
                        live_price = m.group(1) or m.group(2)
                        break
                    time.sleep(1)

                # Small settle delay for NumberFlow / layout
                time.sleep(1.0)

                dims = page.evaluate(
                    "() => ({ scrollWidth: document.documentElement.scrollWidth, innerWidth: window.innerWidth, scrollHeight: document.documentElement.scrollHeight })"
                )
                overflow = dims["scrollWidth"] > dims["innerWidth"]

                shot_name = f"{vp_name}-{route_name}.png"
                page.screenshot(path=str(OUT_DIR / shot_name), full_page=False)

                # On /proof desktop, also test clicking "Probe Underlying Collateral (ACL Denied)" & verify zero backticks
                interactive_note = None
                body_final = page.inner_text("body")
                has_backtick_bug = "`zama.decrypted_transfers`" in body_final
                if route_name == "proof" and vp_name == "desktop":
                    btn = page.get_by_role("button", name="Probe Underlying Collateral (ACL Denied)")
                    if btn.is_visible():
                        btn.click()
                        time.sleep(2.5)
                        if "ACL DENIED" in page.inner_text("body"):
                            interactive_note = "Verified live Chain 97 ACL DENIED probe on /proof (zero backticks)"
                elif route_name == "app" and vp_name == "desktop":
                    if "BNB Testnet Faucet" in body_final and "Gasless (0 tBNB)" in body_final:
                        interactive_note = "Verified tBNB Faucet banner & gasless EIP-712 KMS helper on /app"

                passed = (
                    status == 200
                    and len(console_errors) == 0
                    and len(page_errors) == 0
                    and len(hydration_warnings) == 0
                    and not overflow
                    and not has_backtick_bug
                    and live_price is not None
                )
                if not passed:
                    report["allPassed"] = False

                entry = {
                    "route": route_path,
                    "viewport": vp_name,
                    "width": vp["width"],
                    "height": vp["height"],
                    "httpStatus": status,
                    "scrollWidth": dims["scrollWidth"],
                    "innerWidth": dims["innerWidth"],
                    "horizontalOverflow": overflow,
                    "liveBnbUsdPrice": live_price,
                    "consoleErrors": console_errors,
                    "pageErrors": page_errors,
                    "hydrationWarnings": hydration_warnings,
                    "interactiveNote": interactive_note,
                    "screenshot": f"{OUT_DIR.relative_to(ROOT).as_posix()}/{shot_name}",
                    "passed": passed,
                }
                report["checks"].append(entry)
                print(
                    f"[{vp_name:7s}] {route_path:6s} | status={status} | overflow={overflow} ({dims['scrollWidth']}/{dims['innerWidth']}) | BNB=${live_price} | consoleErr={len(console_errors)} | pageErr={len(page_errors)} | PASS={passed}"
                )
                page.close()
            context.close()
        browser.close()

    (OUT_DIR / REPORT_NAME).write_text(json.dumps(report, indent=2) + "\n", encoding="utf-8")
    print(f"\nSaved QA report to {OUT_DIR / REPORT_NAME} | allPassed={report['allPassed']}")
    sys.exit(0 if report["allPassed"] else 1)


if __name__ == "__main__":
    main()
