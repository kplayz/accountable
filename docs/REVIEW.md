# Review policy

Every change is reviewed against this policy before it merges. The reviewer reports its findings and doesn't change any code.

## Passes

Make a separate pass over every change for each of these:

- **Bugs:** the code does what it's meant to, including when something goes wrong.
- **Security:** no secrets or personal data are exposed, and nobody can do what they shouldn't.
- **Matches the spec and plan.md:** the change does what the spec, `docs/spec.md` and the area files in `docs/specs/`, and its own `docs/changes/<branch name>/plan.md` say, with nothing missing and nothing extra. It also brings `docs/spec.md` and every area file it affects up to date in the same change, so the spec still describes the product once it merges.
- **Described by the spec:** flag any code that neither `docs/spec.md` nor an area file in `docs/specs/` describes. Either the spec is missing something, or the code shouldn't be there.
- **Follows STANDARDS.md:** the change's code and tests follow the coding standards in `docs/STANDARDS.md`.

## Important

An Important finding must be fixed before the change merges. A finding is Important if the change breaks behavior that should work, leaks data or breaks a rule in AGENTS.md.

## Nits

A nit is a small point, such as style or naming, that doesn't block the merge. Report at most five per review.
