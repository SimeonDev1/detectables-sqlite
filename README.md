# Discord Detectables Database

A continuously updated SQLite database containing Discord's official detectable applications and executable names.

The database is automatically generated from Discord's public detectable applications endpoint and published as a GitHub Release.

## Features

- Normalized schema
- Foreign key relationships
- Indexed for fast lookups
- Updates every Friday at 00:17 UTC
- Published as a GitHub Release

## Database Schema

### `detectables`

| Column | Type | Description |
|--------|------|-------------|
| `application_id` | `TEXT` | Discord application ID (Primary Key) |
| `application_name` | `TEXT` | Application name |
| `icon_hash` | `TEXT` | Discord icon hash |

### `detectable_executables`

| Column | Type | Description |
|--------|------|-------------|
| `application_id` | `TEXT` | References `detectables.application_id` |
| `executable_name` | `TEXT` | Detectable executable filename |

### Primary Key

```sql
(application_id, executable_name)
```

### Foreign Key

```text
detectable_executables.application_id
    → detectables.application_id
```

## Indexes

The following indexes are created for fast lookups:

- `detectables(application_name)`
- `detectable_executables(application_id)`
- `detectable_executables(executable_name)`

## Example Queries

### Find an application by executable

```sql
SELECT
    d.application_name
FROM detectables d
JOIN detectable_executables e
    ON d.application_id = e.application_id
WHERE e.executable_name = 'Discord.exe';
```

### List all executables for an application

```sql
SELECT executable_name
FROM detectable_executables
WHERE application_id = 'APPLICATION_ID';
```

### Search by application name

```sql
SELECT *
FROM detectables
WHERE application_name LIKE 'Minecraft';
```

## License

The SQLite database is generated from publicly accessible Discord API data.

Discord owns the original application metadata. This repository simply republishes the data in a normalized SQLite format for convenience.
# detectables-sqlite
