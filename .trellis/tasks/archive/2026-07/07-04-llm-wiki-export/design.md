# Design

## Boundaries

- `utils/download/Exporter.ts` owns this change. It already generates the Obsidian / LLM Wiki directory, reference pages, entity pages, manifest, and log.
- Do not change IndexedDB schema, public API endpoints, downloader behavior, or export selection UI in this task.
- Do not add direct LLM calls. Generated Markdown should be ready for downstream LLM Wiki processing.

## Approach

- Keep the existing `exportObsidianWikiFiles()` flow: parse cached HTML, render clean HTML, localize resources, write source files, write reference files, then write entity/index/manifest/log.
- Extend `buildObsidianFrontmatter()` usage with additional `extra` fields for source, reference, entity, and index learning state.
- Replace the reference body template with a learning-oriented structure:
  - digest-based initial summary placeholder
  - core ideas, concept notes, action items, review questions, related topics, open questions
  - source links back to raw article and source HTML/metadata/comments
- Improve `writeObsidianEntities()` body so account pages act as author learning hubs rather than plain article lists.
- Improve `writeObsidianIndex()` title/sections and add a frontmatter block for the root index.
- Keep manifest JSON shape compatible while adding optional learning status fields to each article entry.

## Compatibility

- File paths remain compatible with the current layout.
- Existing `manifest.json` consumers can keep reading previous keys; new keys are additive.
- Existing exports that are not `obsidian` are not touched.
- Existing dirty worktree changes in `.gitignore` and `components/dashboard/NavMenus.vue` are unrelated and must be preserved.

## Trade-offs

- The app will not generate actual summaries in v1, so users still need LLM Wiki or another LLM workflow after export.
- The generated placeholders are intentionally explicit so downstream tools can fill them deterministically without hidden app-side state.
