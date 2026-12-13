# Third-Party Licenses

This document lists all third-party dependencies used in AmblyPlay 2.0 with their licenses.

## Frontend Dependencies

### Runtime Dependencies

| Package | Version | License | Repository |
|---------|---------|---------|------------|
| @mediapipe/tasks-vision | latest | Apache-2.0 | https://github.com/google-ai-edge/mediapipe |
| i18next | ^23.16.0 | MIT | https://github.com/i18next/i18next |
| lucide-react | latest | ISC | https://github.com/lucide-icons/lucide |
| phaser | ^3.90.0 | MIT | https://github.com/photonstorm/phaser |
| react | latest | MIT | https://github.com/facebook/react |
| react-dom | latest | MIT | https://github.com/facebook/react |
| react-i18next | ^15.0.0 | MIT | https://github.com/i18next/react-i18next |
| recharts | ^2.12.0 | MIT | https://github.com/recharts/recharts |
| webgazer | ^3.0.0 | MIT | https://github.com/brownhci/WebGazer |
| zustand | ^4.5.0 | MIT | https://github.com/pmndrs/zustand |

### Development Dependencies

| Package | Version | License | Repository |
|---------|---------|---------|------------|
| @axe-core/playwright | ^4.14.1 | MPL-2.0 | https://github.com/dequelabs/axe-core |
| @eslint/js | latest | MIT | https://github.com/eslint/eslint |
| @playwright/test | latest | Apache-2.0 | https://github.com/microsoft/playwright |
| @types/node | latest | MIT | https://github.com/DefinitelyTyped/DefinitelyTyped |
| @types/react | latest | MIT | https://github.com/DefinitelyTyped/DefinitelyTyped |
| @types/react-dom | latest | MIT | https://github.com/DefinitelyTyped/DefinitelyTyped |
| @vitejs/plugin-react | latest | MIT | https://github.com/vitejs/vite-plugin-react |
| eslint | latest | MIT | https://github.com/eslint/eslint |
| eslint-plugin-react-hooks | latest | MIT | https://github.com/eslint/eslint-plugin-react-hooks |
| globals | latest | MIT | https://github.com/sindresorhus/globals |
| prettier | latest | MIT | https://github.com/prettier/prettier |
| typescript | latest | Apache-2.0 | https://github.com/microsoft/TypeScript |
| typescript-eslint | latest | MIT | https://github.com/typescript-eslint/typescript-eslint |
| vite | latest | MIT | https://github.com/vitejs/vite |
| vite-plugin-pwa | latest | MIT | https://github.com/vite-pwa/vite-plugin-pwa |
| vitest | latest | MIT | https://github.com/vitest-dev/vitest |

## Backend Dependencies

### Runtime Dependencies

| Package | Version | License | Repository |
|---------|---------|---------|------------|
| alembic | 1.20.1 | MIT | https://github.com/sqlalchemy/alembic |
| fastapi | 0.167.0 | MIT | https://github.com/fastapi/fastapi |
| httpx | 0.29.0 | BSD-3-Clause | https://github.com/encode/httpx |
| passlib | 1.7.4 | BSD-3-Clause | https://github.com/passlib/passlib |
| psycopg | 3.3.10 | LGPL-3.0-or-later | https://github.com/psycopg/psycopg |
| pwdlib | 0.4.2 | MIT | https://github.com/hynek/pwdlib |
| pydantic | 2.14.4 | MIT | https://github.com/pydantic/pydantic |
| pydantic-settings | 2.16.4 | MIT | https://github.com/pydantic/pydantic-settings |
| redis | 7.4.1 | MIT | https://github.com/redis/redis-py |
| sqlalchemy | 2.1.10 | MIT | https://github.com/sqlalchemy/sqlalchemy |
| starlette | 1.10.0 | BSD-3-Clause | https://github.com/encode/starlette |
| uvicorn | 0.56.0 | BSD-3-Clause | https://github.com/encode/uvicorn |

### Development Dependencies

| Package | Version | License | Repository |
|---------|---------|---------|------------|
| mypy | 1.20.2 | MIT | https://github.com/mypyc/mypy |
| pytest | 9.2.0 | MIT | https://github.com/pytest-dev/pytest |
| ruff | 0.17.7 | MIT | https://github.com/astral-sh/ruff |

## Infrastructure

| Component | Version | License | Repository |
|-----------|---------|---------|------------|
| PostgreSQL | 17 | PostgreSQL License | https://www.postgresql.org/about/licence/ |
| Redis | 7.4 | BSD-3-Clause | https://github.com/redis/redis |
| Nginx | 1.27 | BSD-2-Clause | https://nginx.org/LICENSE |
| MinIO | latest | AGPL-3.0 | https://github.com/minio/minio |
| Docker | 29.7 | Apache-2.0 | https://github.com/docker/docker |
| Kubernetes | latest | Apache-2.0 | https://github.com/kubernetes/kubernetes |

## Fonts

| Font | License | Source |
|------|---------|--------|
| Inter | SIL Open Font License 1.1 | https://fonts.google.com/specimen/Inter |

## Important Notes

### AGPL-3.0 Components
- **MinIO** is licensed under AGPL-3.0. If you modify MinIO and expose it over a network, you must provide the source code. In this project, MinIO is used as a standalone S3-compatible storage backend without modification.

### LGPL-3.0 Components
- **psycopg** is licensed under LGPL-3.0-or-later. As a Python library dynamically linked, it does not impose copyleft on the application.

### MPL-2.0 Components
- **@axe-core/playwright** is licensed under MPL-2.0. This is a development-only dependency for accessibility testing.

## Attribution

### MediaPipe
```
Copyright 2023 The MediaPipe Authors.
Licensed under the Apache License, Version 2.0.
```

### Phaser
```
Phaser - https://phaser.io
Copyright (c) 2013-2024 Photon Storm Ltd.
```

### WebGazer.js
```
WebGazer.js - https://webgazer.cs.brown.edu
Copyright (c) 2015-2024 Brown HCI Group.
```

### jsPsych (referenced for assessment framework design)
```
jsPsych - https://www.jspsych.org
Copyright (c) 2014-2024 Josh de Leeuw.
```

## License Compliance Verification

All dependencies have been verified for:
- ✅ Compatible licenses (MIT, Apache-2.0, BSD-3-Clause, ISC, LGPL-3.0, PostgreSQL License)
- ✅ No GPL-3.0 or other strong copyleft licenses in runtime dependencies
- ✅ AGPL-3.0 only in infrastructure (MinIO) used unmodified
- ✅ All copyright notices preserved
- ✅ License texts included in distribution

Run `npm run license:check` (frontend) and `pip-licenses` (backend) to verify current dependencies.