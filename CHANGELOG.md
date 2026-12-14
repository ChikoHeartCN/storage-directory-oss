# Changelog

All notable changes to this project are documented here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and the project uses
[Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [1.0.0] - 2026-12-14

First tagged release.

### Added

- Nested storage spaces: space, layer, drawer, box, grid, bag, with no depth limit
- Items attached to any level, with name, quantity, note, and photos
- Multiple photos per level and multiple position marks per item, aggregated by item name
- Photo capture with client-side compression, and optional photo recognition that splits a
  picture into separate item records with bounding boxes
- Search across item names, notes, and space names, with pinyin and initial-letter matching
- Search results grouped either by location or by item, with keyword highlighting
- Expiry dates per item, with expiring and expired views
- JSON backup export, CSV list export, and restore from backup
- Offline shell through a service worker, with local-first writes that sync when back online
- Single-file Python backend: static files, state sync with version conflict detection,
  and an optional recognition endpoint
- Optional batch recognition script for records that still only have a photo

### Notes

- Photo recognition is optional. Without provider credentials the entry point is hidden and
  the rest of the application works normally.
- The service is intended to run behind a reverse proxy that supplies the identity header.

[1.0.0]: https://github.com/ChikoHeartCN/storage-directory-oss/releases/tag/v1.0.0
