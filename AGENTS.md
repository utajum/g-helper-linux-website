# AGENTS.md

## Website shows the current state

Docs pages and the landing page describe the app as it is now: what each
feature does and how to use it, in the present tense. Treat each page as a
snapshot of the current app.

- Changed feature: rewrite the text to the new behaviour.
- Removed feature: delete its text.
- Fixed bug: describe the working behaviour, or leave the page as it is.

Release history lives in the app CHANGELOG.md, which the landing page
changelog modal renders.

## Clean up at the end

When the work is done, remove what you made for it: temporary files,
temporary git worktrees (for example an app checkout for
`G_HELPER_LOCAL_SOURCE`), and the snapshot cache in `.cache/`. Keep what
an open PR still uses.
