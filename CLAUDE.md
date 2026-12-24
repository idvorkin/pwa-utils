# PWA Utils

A TypeScript library providing PWA debugging utilities: session recording, bug reporting, version checking, and sync logging.

## Quick Start

```bash
just install    # Install dependencies
just test       # Run tests
just build      # Build the library
```

## Architecture

This library follows the **Humble Object** pattern for testability. The version check and the bug reporter reach browser APIs through `DeviceService`, so tests can pass a mock. The session recorder, shake detector and sync log use the browser directly and are tested with jsdom and fake-indexeddb.

### Modules

| Module             | Description                                                         |
| ------------------ | ------------------------------------------------------------------- |
| `device-service`   | Testable interface for browser APIs (localStorage, navigator, etc.) |
| `session-recorder` | IndexedDB-based flight recorder for debugging                       |
| `version-check`    | Service worker update detection and management                      |
| `bug-reporter`     | GitHub issue creation + shake detection for mobile                  |
| `sync-log`         | Debug logging service for sync operations                           |
| `react`            | React provider and hooks, imported from `/react` only               |

## Testing

All modules have comprehensive test coverage using Vitest with jsdom and fake-indexeddb.

```bash
just test           # Run all tests
just test-watch     # Run in watch mode
just test-coverage  # Run with coverage report
```

## Usage

```typescript
// Import from main entry
import {
  SessionRecorder,
  DeviceService,
  BugReporterService,
} from "@idvorkin/pwa-utils";

// Or import specific modules
import { SessionRecorder } from "@idvorkin/pwa-utils/session-recorder";
import { createMockDeviceService } from "@idvorkin/pwa-utils/device-service";
```

## Convention Updates

**Last reviewed:** _YYYY-MM-DD (chop-conventions @ COMMIT_ID)_

Projects using chop-conventions should periodically review and update.
