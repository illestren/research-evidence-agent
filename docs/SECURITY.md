# Security and responsible research use

## Intended use

This is a local portfolio demonstration, not an institution-approved research system. The examples contain no real participants, research results, funding opportunities, or published papers.

Do not upload student records, protected health information, confidential grant materials, embargoed papers, or other restricted content without appropriate permissions and institutional approval.

## Controls actually implemented

- Strict request and model-output schemas, corpus/data size bounds, two-megabyte HTTP body limit.
- Loopback binding by default; no CORS enablement.
- Exact source offsets and input fingerprints.
- Bounded synthesis context and output length.
- Explicit unknown-citation rejection and no silent provider fallback.
- Model access only to supplied context; no external tools or autonomous actions.
- API cap of 20 model attempts per process; provider timeout and automatic retries disabled.
- No persistent corpus, application database, analytics, or raw-document logging.
- Environment-only credentials; the example environment file contains no credential.
- Draft outputs require researcher review; grant eligibility and compliance are never certified.

## Important gaps

- **No authentication, authorization, TLS, tenant isolation, or network rate limiting.** A process-wide call cap is not production abuse prevention.
- **No DLP, PII detection, retention policy, consent collection, or clinical/research compliance certification.**
- Source instructions are labelled untrusted in the model system prompt, but prompt injection is not reliably solved.
- Citation verification does not validate scientific truth or entailment. A generated assertion can still be false with a real citation.
- Hashes provide reproducible identifiers, not digital signatures, tamper-proof logs, or access controls.
- CSV values are never executed, but formula-like text in nonnumeric labels remains untrusted data if a consumer later exports it to spreadsheets.
- Document text exists in process memory and in intended API/CLI outputs. Request-local processing is not a secure-erasure guarantee.
- Third-party providers have their own storage, logging, data-location, and training policies.

## Model opt-in and costs

Extractive mode makes no model calls. `--ai` or `mode: "model"` opts into transmitting selected excerpts and dataset findings to the configured provider, which may bill usage. Configure credentials and provider policies deliberately.

The CLI demo makes two model requests when `--ai` is used. API attempts are capped per process; restarting resets the cap. Neither behavior is a monetary spending limit.

## Reporting a problem

Open a repository issue without confidential documents, credentials, or participant data. For a credential exposure, revoke or rotate the credential immediately before sharing diagnostic details.
