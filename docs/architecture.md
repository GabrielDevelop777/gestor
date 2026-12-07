# Project structure

The frontend is organized around feature ownership and shared layers:

```text
src/
  app/                 Application shell, route state, and orchestration
  components/ui/       Shared buttons, badges, dialogs, and attachments
  domain/              Core entities, business rules, and field schemas
  features/
    analysis/          OCR/image analysis UI and service
    auth/              Sign-in, access recovery, and MFA
    records/           Record editing workflows
  services/            Persistence and PDF/Excel reporting
  styles/              Global application styles
  utils/               Shared formatting and error helpers
  main.tsx             Browser entry point
```

Keep domain rules independent from screens. Feature code may use shared UI and services, while the app shell coordinates features and owns cross-screen state. Put new operation workflows under `src/features/<feature>`; put reusable visual pieces under `src/components`.
