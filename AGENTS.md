# Agent rules

## Scope and style

- Keep lite-log browser-first, synchronous and free of runtime dependencies. Leave file access, batching and transport to consumers.
- Use strict TypeScript, ESM, kebab-case filenames, the repository formatter and the existing lint rules. Keep source comments in Chinese; explain constraints and document public APIs with TSDoc.
- Keep configuration in Logger, resolve inherited options per key, and keep utilities independent of the logger. Do not change the public entry or existing runtime defaults without a migration plan.

## Behaviour

- Filter before collecting a stack or formatting. Preserve the original error object and data in structured entries.
- Preserve the caller frame count. Capture the stack in the caller helper itself, only lower a writable host limit, and restore it even if stack capture fails. Do not cache a deeper fallback frame.
- Preserve Windows paths. Parse only URL-shaped stack paths as URLs, and filter actual runtime frames rather than matching substrings of user filenames.
- Try native JSON serialization first. In the fallback, distinguish ancestor cycles from repeated references.
- Keep console and sink delivery independent. Snapshot subscriptions before dispatch, preserve parent-first ordering, and make removal idempotent per registration.
- Contain synchronous errors from formatters, listeners, sinks and the error callback. Preserve the documented error contexts and continue delivering to other subscribers.

## Interface and verification

- Keep public types in the core types module and re-export them from the package entry. Synchronize API changes across both READMEs, both website API tables, documentation tests, architecture notes and the LLM index.
- Keep the English and Chinese README outlines, examples, table shapes and anchors aligned. Keep installation and first use visible, use independent section folds and retain the architecture diagram.
- Add regression tests for changed behavior. Run type checks, lint, formatting, unit and coverage tests, README validation and package export checks before reporting verification.
- Rebuild tracked distribution files from source. Check ESM, CommonJS, UMD and both declaration formats. Never hand-edit generated artifacts.
- Regenerate the full LLM document from its source files, confirm byte-for-byte reproducibility and run the freshness check. Do not embed machine-specific paths or timestamps in generated documentation.
- Preserve unrelated work. Do not publish, tag, push or alter release history without explicit authorization.
