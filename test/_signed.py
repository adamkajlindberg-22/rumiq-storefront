"""A helper, not a test. Mitt hem, saving and the stylist need an account since 28 nov. Tests that are about
something else import this module: every browser context then starts signed in with a test account kept in the
browser (provider demo-local), once per tab, so a test can still sign out and stay out."""
from playwright.sync_api._generated import Browser

SIGNED = ("try { if (!sessionStorage.getItem('__signed') && !localStorage.getItem('rumiq-customer')) { sessionStorage.setItem('__signed', '1');"
          " localStorage.setItem('rumiq-customer', JSON.stringify({ email: 'test@example.com', name: 'Test', provider: 'demo-local', since: '2026-11-28T00:00:00Z' })); } } catch (e) {}")
_orig = Browser.new_context


def _new_context(self, *a, signed=True, **k):
    ctx = _orig(self, *a, **k)
    if signed:
        ctx.add_init_script(SIGNED)
    return ctx


Browser.new_context = _new_context
