-- Optional seed: placeholder settings (edit in Admin → Settings) and starter tables.
INSERT INTO settings (key, value) VALUES
  ('coupleNames', 'Junelson & Partner'),
  ('weddingDate', ''),
  ('venue', ''),
  ('rsvpDeadline', ''),
  ('message', 'We would love to celebrate with you. Please let us know if you can make it.')
ON CONFLICT (key) DO NOTHING;

INSERT INTO wedding_tables (name, capacity)
SELECT 'Table ' || n, 10 FROM generate_series(1, 5) AS n
WHERE NOT EXISTS (SELECT 1 FROM wedding_tables);
