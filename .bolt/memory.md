# Project memory

## Product intent & audience

- Marketplace-style app with an admin panel at `/admin` for managing products, categories, tickets («Обращения»), users, and settings.
- Audience: admins/moderators who curate content, plus regular users who register and may gain access via approval.

## Brand personality & voice

- Russian-language UI; helper copy in Russian (e.g. «Панель управления», «Войти», «Пользователи»).

## Visual design & UX direction

- Admin panel: «Dashboard» screen with a «Войти» button; sidebar navigation with tabs: «Проверка» (product moderation), «Товары», «Категории», «Обращения», «Пользователи», «Настройки».
- Role-based visibility: «Пользователи» and «Настройки» tabs are admin-only.

## Decisions, constraints & rationale

- First registered account in the project automatically becomes admin and moderator (registration-time logic); no pre-seeded admin needed.
- Subsequent registrations get status «awaiting access»; admins approve them in the «Пользователи» section.
- Auth uses email/password plus nickname registration.
- Connected database was empty (no tables yet); migrations may need to be applied on demand if registration errors occur.

## Open questions & assumptions

- Whether the DB migrations have since been applied and registration works without errors.
- Whether there should be a documented way to reset/reassign admin if the first account is lost.