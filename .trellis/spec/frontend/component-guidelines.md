# Component Guidelines

> How components are built in this project.

---

## Overview

<!--
Document your project's component conventions here.

Questions to answer:
- What component patterns do you use?
- How are props defined?
- How do you handle composition?
- What accessibility standards apply?
-->

(To be filled by the team)

---

## Component Structure

<!-- Standard structure of a component file -->

(To be filled by the team)

## Dashboard Navigation

Dashboard sidebar entries in `components/dashboard/NavMenus.vue` should be grouped by user job, not by implementation or business-model terminology.

Current section convention:

- `云端知识库`: hosted monitoring, archive, and LLM Wiki export.
- `本地下载`: existing official-account and manual/local download tools.
- `管理`: operator/admin tools and settings.

Use outcome labels for visible menu items. For example, prefer `监控账号`, `文章归档`, and `LLM Wiki 导出` over `SaaS 监控`, `SaaS 归档`, and `SaaS 导出`.

When multiple items in a section share the same release state, place the badge on the section header instead of repeating it on every item. The hosted cloud section uses a single `Beta` badge. Item-level badges are still appropriate for exceptional access labels such as `Admin`.

---

## Props Conventions

<!-- How props should be defined and typed -->

(To be filled by the team)

---

## Styling Patterns

<!-- How styles are applied (CSS modules, styled-components, Tailwind, etc.) -->

(To be filled by the team)

---

## Accessibility

<!-- A11y requirements and patterns -->

(To be filled by the team)

---

## Common Mistakes

<!-- Component-related mistakes your team has made -->

(To be filled by the team)
