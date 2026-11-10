# Supplied template implementation audit

Updated: 2026-11-10. Source: the project owner's `Project Documents Templates` directory.
Generic examples remain intact for reuse. Their project-specific implementations live
at repository root and link to actual source, decisions and acceptance evidence.

## Coverage

| Source template | Project implementation | Adaptation |
| --- | --- | --- |
| ARCHITECTURE.md | [ARCHITECTURE](../../ARCHITECTURE.md) | Actual core/UI/command/SQLite boundaries, memberships, modules and future interfaces. |
| CHANGELOG.md | [CHANGELOG](../../CHANGELOG.md) | Factual Unreleased entries; no fabricated published release. |
| CODE_OF_CONDUCT.md | [CODE_OF_CONDUCT](../../CODE_OF_CONDUCT.md) | Respectful participation and owner-provided private contact. |
| CONTRIBUTING.md | [CONTRIBUTING](../../CONTRIBUTING.md) | Branch, review, coding, testing and separate tester workflow. |
| DECISIONS.md | [DECISIONS](../../DECISIONS.md) | Recorded owner choices and delivered architecture. |
| FAQ.md | [FAQ](../../FAQ.md) | Real task/project questions and availability limits. |
| LICENSE.md | [LICENSE](../../LICENSE.md) | Owner-selected GPL-3.0-only, complete GNU GPL v3 text, aligned first-party metadata. |
| README.md | [README](../../README.md) | Overview, features, source build, links and screenshot/release evidence status. |
| RELEASE_PROCESS.md | [RELEASE_PROCESS](../../RELEASE_PROCESS.md) | Candidate freeze, trial exit, exact evidence, owner approval and recovery. |
| ROADMAP.md | [ROADMAP](../../ROADMAP.md) | Delivered work, open acceptance and future candidates without effort-time targets. |
| SECURITY.md | [SECURITY](../../SECURITY.md) | Supported development scope, local data/backup facts and private reporting. |
| TESTING.md | [TESTING](../../TESTING.md) | Executable core/UI/native checks and honest acceptance limits. |
| TOC.md | [TOC](../../TOC.md) | Navigation across every template implementation and detailed evidence. |
| USER_GUIDE.md | [USER_GUIDE](../../USER_GUIDE.md) | Delivered workflows, source installation, real import availability and recovery. |
| help_outline.md | [Help framework](../../help_outline.md) | In-app onboarding, local articles, tours, context help, guided forms, sample, troubleshooting and action palette. |

## Additional planning templates

The `.specify/templates` files are reusable generators and intentionally retain tokens.
They are instantiated for the current delivery under
[specs/001-task-project-workspace](../../specs/001-task-project-workspace/spec.md):
specification, plan, research, data model, quick start, contracts, tasks and a reviewer-
owned checklist. The [project constitution](../../.specify/memory/constitution.md) now
contains actual working principles instead of generic tokens. No new feature branch
or formal ratification is falsely recorded.

The old combined PRD is preserved under `docs/product/archive`; the active
[product requirements](../product/product_requirements.md) and
[developer setup](dev_environment_setup.md) now describe the current runtime.
Historical execution reports remain historical and are not rewritten as new evidence.

## Owner decisions resolved in this task

- Implement applicable help features as well as documentation.
- Use GPL-3.0-only for project code; third-party components keep their licenses.
- Use `richardnoragon@mac.com` for private security/conduct reporting. No personal name,
  response-time commitment or independent reporting body is invented.

## Validation and maintenance

Run from repository root:

```sh
python3 scripts/docs/check_documents.py
```

To regenerate Markdown help articles after editing the runtime catalog:

```sh
python3 scripts/docs/check_documents.py --sync-help
```

The checker covers all supplied template destinations, active local links, generic
placeholder leakage, help article fields/relationships/parity and license metadata/text.
Reusable source templates and historical archives are intentionally outside placeholder
validation. Run the UI assistance/workspace suites and production build for runtime changes.

Native screenshots, separate tester screen-reader/physical keyboard sign-off and
clean installation-package acceptance remain delivery evidence tasks; template prose
cannot certify those outcomes. External AI help and irrelevant library/hash/NAS features
are not silently introduced by adapting the generic assistance framework.

## Validation recorded on 2026-11-10

- All 15 supplied templates have adapted project counterparts and active local links resolve.
- Fourteen local articles match the runtime catalog, including topic relationships and license text.
- Selected UI suites: 43 tests passed, including seven assistance tests for onboarding,
  demo isolation, local search/context help, saved-result guidance, tour highlighting,
  shortcuts/troubleshooting and automated help-dialog accessibility.
- TypeScript/Vite production build and existing bundle budgets passed.
- Docker portable-core suite: 14 tests passed; all five performance scenarios passed.
- Real binary restart and native UI project/membership/status write probes passed.
  The native probe now dismisses onboarding and searches/opens backup help before its
  completion marker, so assistance is exercised in the embedded WebView.

Separate human native accessibility, verified screenshots and clean installation-package
acceptance remain release evidence tasks. No external report, tag or release was sent.

The native stage checks completed successfully. The first tagged export hit a local
Docker missing-parent-snapshot error after those checks; a subsequent
`docker build --output type=cacheonly -f docker/Dockerfile .` completed successfully.
The CI verification gate now avoids an unnecessary image-store import. A fresh tagged
image/package is not claimed as a published artifact by this documentation task.
