# Security policy

This application is a synthetic-data, localhost-first demonstrator. Do not put real children's information into it. Report vulnerabilities privately to the repository operator; do not include credentials, camera data or sensitive records in public issues.

Test boundaries include tenant/profile RLS, RBAC, CSRF/Origin, session expiry/revocation, consent gates, validation, payment simulation and erasure. Application and migration database credentials have different privileges. Camera results never enter API models. Security review and automated tests are not a penetration test or regulatory certification.

Before public hosting: remove seeded shared credentials, provide verified identity/recovery flows, enable HTTPS and secure cookies, protect secrets, restrict database networks, configure trusted proxy rate limiting, add monitoring and off-host encrypted backups, and independently review the release.
