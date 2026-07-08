# Dashboard Navigation Product Label Cleanup

## Goal

Make the dashboard sidebar reflect the user's actual jobs instead of internal SaaS terminology. The hosted SaaS workflow should read as a cloud knowledge-base workflow, while the existing local/manual download tools should remain available but visually separated.

This follows the product review conclusion from July 7, 2026: the current menu is functional, but it mixes hosted SaaS capabilities and local downloader tools in one flat list, and labels such as `SaaS 导出` / `文章下载` are easy to confuse.

## Requirements

- Replace internal `SaaS ...` labels with outcome-oriented user labels.
- Group navigation into clear sections:
  - `云端知识库` for hosted monitoring, archive, and LLM Wiki export.
  - `本地下载` for official-account management and local/manual article downloads.
  - `管理` for admin-only/operations entry points and settings.
- Move the `Beta` badge from each hosted SaaS item to the `云端知识库` section label.
- Rename `SaaS 用户` to `权限管理` and keep its `Admin` badge.
- Keep the `/dashboard/saas-users` page title and permission-state copy consistent with the `权限管理` label.
- Rename `文章下载` to `批量文章下载`.
- Preserve all existing routes and icons unless a label change requires a clearer icon.
- Preserve hidden routes (`公共代理`, `API`) as hidden and do not expose them in the sidebar.
- Keep the change scoped to dashboard navigation; do not change backend auth or route protection in this task.

## Acceptance Criteria

- [x] Sidebar shows grouped sections instead of a single flat visible list.
- [x] Hosted SaaS entries display as `监控账号`, `文章归档`, and `LLM Wiki 导出`.
- [x] The `云端知识库` section has one `Beta` badge; individual hosted entries no longer show `Beta`.
- [x] Admin entry displays as `权限管理` with an `Admin` badge.
- [x] The admin page title displays as `权限管理`.
- [x] Local downloader entry displays as `批量文章下载`.
- [x] Existing navigation links still point to the same dashboard routes.
- [x] Hidden `公共代理` and `API` entries remain hidden.
- [x] `yarn build` or a targeted frontend validation passes, or any inability to run it is documented.

## Notes

- Keep `prd.md` focused on requirements, constraints, and acceptance criteria.
- This is a lightweight frontend/product-label task, but it includes `implement.md` because the user explicitly requested a plan document and task breakdown before modification.
