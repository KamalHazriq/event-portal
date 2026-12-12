# Server error alerts

Every server error does two things (`src/instrumentation.ts`,
`src/modules/errors`):

1. It writes one line to the server log with severity `ERROR` and
   `"alert": "portal-server-error"`. Google Cloud Logging reads it.
2. It adds a short note to **Server errors** on the Secretariat Overview
   page: the time, the page and the message. Repeats of the same error within
   a minute are counted, not listed again. Nothing personal is kept: no
   cookies or headers, no query string, and long ids in the path are masked.

On the Overview, **Send a test error** throws one on purpose, so you can
check both the Overview card and the email below. **Clear the list** empties it.

## Email alert in Google Cloud (set up once, about 5 minutes)

1. Open the Google Cloud console for project `powersummit-7d255`, then
   **Logging → Logs Explorer**.
2. Paste this query and press **Run query**:

   ```
   jsonPayload.alert="portal-server-error"
   ```

   Press **Send a test error** on the Overview first if you want a line to
   appear.
3. Press **Actions → Create log alert**.
   - Name: `Portal server error`.
   - Keep the query from step 2.
   - Time between notifications: **5 minutes**, so a burst sends one email.
   - Notification channel: **Manage notification channels → Email → Add
     new**, enter the organisers' address, save, then pick it.
4. **Save**. Press **Send a test error** again: the email arrives within a
   few minutes.

The alert costs nothing at this volume. Turn it off after the event in
**Monitoring → Alerting**.
