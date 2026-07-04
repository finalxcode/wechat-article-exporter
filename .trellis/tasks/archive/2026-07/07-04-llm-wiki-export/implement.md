# Implementation Plan

## Checklist

- Update `utils/download/Exporter.ts` reference-page template to include LLM Wiki learning sections and source backlinks.
- Add learning state fields to reference/source/entity frontmatter through existing `buildObsidianFrontmatter()` `extra` support.
- Add learning-oriented fields to manifest entries while preserving existing manifest keys.
- Update entity page generation to act as a公众号学习主页 with article list and study prompts.
- Update index generation to write a frontmatter-backed LLM Wiki index page.
- Run `yarn build`.
- Inspect `git diff` to ensure only intended implementation and Trellis task artifacts changed.

## Validation Commands

- `yarn build`
- `git diff -- utils/download/Exporter.ts .trellis/tasks/07-04-llm-wiki-export`

## Risky Files

- `utils/download/Exporter.ts`: central export implementation. Keep changes scoped to `obsidian` helpers and do not alter generic export queue behavior.

## Rollback Points

- Revert only the `obsidian` template/frontmatter/manifest changes if build or manual inspection shows unrelated export behavior changed.
