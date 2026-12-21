-- pg_trgm powers fuzzy name matching (products_name_trgm_idx); Neon allows it without superuser.
CREATE EXTENSION IF NOT EXISTS pg_trgm;
