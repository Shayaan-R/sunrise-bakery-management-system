# End-to-end tests (Playwright, Python)

The tests drive a real browser against the running app and then check the database directly.

```bash
pip install playwright && playwright install chromium
npm run db:seed                      # start from the sample data
npm run build && npm start           # in another terminal
python tests/e2e/tests.py            # 47 test cases → tests/e2e/test_results.json
python tests/e2e/smoke.py            # opens every page for every role
python tests/e2e/screenshots.py shots/   # screenshots of every screen
```

The database checks use the `mysql` command-line client with user `sbms`, password `sbms` and database `sbms`. Change the `sql()` helper at the top of `tests.py` if yours are different.

Run `npm run db:seed` again after the tests, because they change the sample data.
