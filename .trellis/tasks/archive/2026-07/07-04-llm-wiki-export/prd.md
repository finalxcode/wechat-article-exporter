# LLM Wiki Export

## Goal

Make the existing `Obsidian Wiki` export clearly usable as an `LLM Wiki` learning package for downloaded WeChat articles. Users should be able to export articles into a Markdown knowledge base that preserves source material and gives LLM Wiki enough structure to summarize, extract key ideas, generate review questions, and support ongoing learning from public-account authors.

## Requirements

- Preserve the existing export entry and export type: `obsidian` / `Obsidian Wiki`.
- Do not add in-app LLM generation, model settings, API keys, server-side queues, or token/cost handling in this task.
- Keep the current vault layout: `sources/wechat/...`, `references/wechat/...`, `entities/...`, `index.md`, `manifest.json`, and `log.md`.
- Keep raw article source fidelity by continuing to write source Markdown, source HTML, metadata, and comments.
- Make reference Markdown documents more useful for LLM Wiki learning workflows by adding stable sections for summary, core ideas, concept notes, action items, review questions, related topics, open questions, and source links.
- Add frontmatter fields that let downstream tools track learning and summarization state, including pending summary state and unread learning state.
- Keep existing metadata fields for source URL, account, author, publish date, read/like/share/comment counts, fakeid, and aid.
- Improve account/entity pages and index copy so the generated vault reads as a learning workspace, not only a raw import dump.
- Preserve existing successful HTML, Markdown, Word, PDF, Excel, and JSON export behavior.
- Preserve unrelated dirty worktree changes.

## Acceptance Criteria

- [ ] Exporting one article with `Obsidian Wiki` writes non-empty source Markdown, source HTML, metadata JSON, comments JSON, reference Markdown, entity page, index, manifest, and log.
- [ ] Reference Markdown contains sections for `摘要`, `核心观点`, `概念解释`, `行动建议`, `复习问题`, `相关主题`, `Open Questions`, and `Sources`.
- [ ] Reference frontmatter includes `summary_status: pending`, `learning_status: unread`, `lifecycle: draft`, `tier`, and confidence metadata while keeping existing source metadata.
- [ ] Source frontmatter identifies raw-source pages and does not pretend summaries have already been generated.
- [ ] Entity pages list exported articles and include learning-oriented sections suitable for an account/author homepage.
- [ ] `index.md` groups references and entities with LLM Wiki oriented wording.
- [ ] No new LLM provider configuration or network calls are introduced.
- [ ] `yarn build` passes.

## Notes

- Confirmed repository state: `utils/download/Exporter.ts` already implements `obsidian` export and labels it `Obsidian / LLM Wiki`.
- The user chose the MVP boundary where LLM Wiki generates summaries after import; this app prepares structured material and prompts/placeholders.
