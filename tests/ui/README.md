# Browser (UI) tests

These drive a real Chromium with Playwright. They need the app running (`npm run dev`) and Playwright installed once:

    npm i -D playwright && npx playwright install chromium

Run from the project root (set BASE if the app is not on port 3000):

    node tests/ui/crawl.cjs           # visits every page as guest / customer / staff at 390px and 1366px, fails on console errors, 5xx, error pages, sideways overflow
    node tests/ui/payment.cjs         # PK + UK customers: invalid card, expired, declined, insufficient funds, success, COD, bank transfer
    node tests/ui/new-customer.cjs    # brand-new Pakistan customer: register, add address, verify email in place, pay
    node tests/ui/new-customer-uk.cjs # same for a UK customer paying in GBP

Screenshots are written to tests/ui/shots/.
