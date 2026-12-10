CREATE TABLE board_revision (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  version TEXT NOT NULL
);
--> statement-breakpoint
INSERT INTO board_revision VALUES (1, 'initial');
--> statement-breakpoint
CREATE TABLE board_rows (
  sheet TEXT NOT NULL,
  position INTEGER NOT NULL,
  row_data TEXT NOT NULL,
  PRIMARY KEY (sheet, position)
);
