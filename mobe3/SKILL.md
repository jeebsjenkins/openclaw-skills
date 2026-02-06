---
name: mobe3
description: "Interact with mobe3 WMS (Warehouse Management System) API. Use for querying inventory, orders, items, pick routes, and other WMS data. Supports GET/POST/PUT/DELETE operations on mobe3 endpoints. Use when user asks about warehouse data, inventory levels, orders, shipments, or needs to create/update WMS records."
metadata:
  openclaw:
    emoji: "📦"
    requires:
      bins: ["node"]
---

# mobe3 WMS API

Query and manage warehouse data via the mobe3 REST API.

## Authentication

Session token stored in macOS keychain:
```bash
security find-generic-password -a mobe3 -s mobe3-sesstoken -w
```

Host URL:
```bash
security find-generic-password -a mobe3 -s mobe3-host -w
```

## API Operations

### Query data (GET)

```bash
./scripts/mobe3-api.js get <endpoint> [options]
```

Options:
- `--filter "field:value"` - Filter results (supports `%` wildcards, `.gt()`, `.lt()`, `.in()`, etc.)
- `--cols "col1,col2"` - Select specific columns
- `--rows N` - Limit results
- `--orderby "field"` - Sort results

Examples:
```bash
# Get all items
./scripts/mobe3-api.js get item

# Get specific item
./scripts/mobe3-api.js get item --filter "itemid:ITEM001"

# Get items starting with "ABC"
./scripts/mobe3-api.js get item --filter "itemid:ABC%"

# Get inventory with qty > 100
./scripts/mobe3-api.js get inventory --filter "qty.gt(100)" --cols "itemid,qty,location"

# Get recent orders
./scripts/mobe3-api.js get "wms/order" --rows 10 --orderby "orderdate desc"
```

### Create records (POST)

```bash
./scripts/mobe3-api.js post <endpoint> '<json-data>'
```

Example:
```bash
./scripts/mobe3-api.js post item '{"itemid":"NEW001","description":"New Item","enabled":1}'
```

### Update records (PUT)

```bash
./scripts/mobe3-api.js put <endpoint> '<json-data>'
```

Example:
```bash
./scripts/mobe3-api.js put item '{"itemid":"ITEM001","description":"Updated Description"}'
```

### Delete records (DELETE)

```bash
./scripts/mobe3-api.js delete <endpoint> --filter "field:value"
```

## Filter Syntax

Simple filters:
- `field:value` - Exact match
- `field:value%` - Starts with (LIKE)
- `field1:val1,field2:val2` - Multiple AND conditions

Complex filters (view-based endpoints):
- `field.gt(value)` - Greater than
- `field.lt(value)` - Less than
- `field.ge(value)` - Greater or equal
- `field.in("a","b","c")` - In list
- `field.contains("text")` - Contains
- `field.isnotnull()` - Not null

## Response Structure

Response data is keyed by endpoint name:
```javascript
// For endpoint "item":
res.item.rows  // Array of results

// For endpoint "wms/order" (slash becomes underscore):
res.wms_order.rows
```

## Documentation References

For detailed docs, search memory or read from `mobe3-docs/`:
- **UI components**: `mobe3-docs/mobe3/ui/xaml/components/`
- **API howtos**: `mobe3-docs/mobe3/api/howto/`
- **SQL patterns**: `mobe3-docs/mobe3/AI_SQL.md`
- **Full guide**: `mobe3-docs/mobe3/CLAUDE.md`
