# SaaS LLM Wiki Exports

## Goal

Implement on-demand LLM Wiki export jobs for hosted SaaS archives.

## Requirements

- Parent task: `07-04-saas-llm-wiki-mvp`.
- Depends on: `07-05-saas-foundation`, `07-05-saas-monitor-accounts`, `07-05-saas-daily-sync-worker`, and `07-05-saas-archive-search`.
- Add a separate SaaS exports route/section, expected as `/dashboard/exports`.
- Generate LLM Wiki packages on demand through `knowledge_exports` jobs.
- Daily sync must not automatically regenerate export packages.
- Reuse the existing Obsidian/LLM Wiki artifact contract:
  - source Markdown
  - source HTML
  - metadata JSON
  - comments JSON when available
  - reference note
  - account hub
  - root index
  - manifest
  - log
- Store generated zip files under local disk/volume `storage_key`, for example `.data/exports/{user_id}/{export_id}/llm-wiki.zip`.
- Store export job status, scope, article count, manifest, failure reason, started/finished timestamps, and storage key in MySQL.
- Enforce export quotas server-side.
- Preserve existing local `obsidian` export behavior.

## Acceptance Criteria

- [x] User can trigger an on-demand LLM Wiki export for hosted archived articles.
- [x] Export job status is visible in the SaaS exports area.
- [x] Generated zip is stored by `storage_key` and downloadable by the owning user.
- [x] Exported package includes source/reference/entity/index/manifest/log artifacts.
- [x] Daily sync completion does not automatically generate a zip.
- [x] Export quota is enforced server-side.
- [x] Existing local `obsidian` export still works.

## Notes

- This is the final child task for the minimum paid SaaS loop.
- Implemented as synchronous on-demand export generation behind authenticated SaaS APIs. Daily sync does not call the export service.
- The exported package includes source Markdown, source HTML, metadata JSON, comments JSON, reference notes, account hubs, root index, manifest, and log.
