# GIMT.Store

Educational e-commerce for India: books, e-books, stationery, exam preparation, STEM kits, bulk orders for schools, and an admin panel.

| Part | Technology | Folder |
|---|---|---|
| Storefront and admin panel | Next.js, React, TypeScript, Tailwind | `frontend/` |
| API | Core PHP 8.2+, no framework, no Composer | `backend/` |
| Database | MySQL 8 or MariaDB 10.11 | `backend/database/schema.sql` |
| Payments | Cashfree | keys in `backend/.env` |
| Search | MySQL full text, or Meilisearch | `SEARCH_DRIVER` in `backend/.env` |

- [Run it on your computer](docs/SETUP.md)
- [Put it on a server, and what to change before launch](docs/DEPLOYMENT.md)
- [Put it on Hostinger](docs/HOSTINGER.md)
- For developers: [architecture](docs/SPEC.md), [API](docs/API.md), [backend](docs/BACKEND.md), [frontend](docs/FRONTEND.md), [integrations](docs/INTEGRATIONS.md)
