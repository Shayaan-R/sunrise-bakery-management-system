# End-to-end tests (Playwright, Python)

Run against a seeded database with the app running on http://localhost:3000:

```bash
pip install playwright && playwright install chromium
npm run db:seed          # reset sample data
python tests/e2e/tests.py    # 42 functional test cases → test_results.json
python tests/e2e/smoke.py    # opens every page for every role
```

The tests also check the database directly with the `mysql` command-line client
(user/password `sbms`/`sbms`, database `sbms`). Edit the `sql()` helper if yours differ.
