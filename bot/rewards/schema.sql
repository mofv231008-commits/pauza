-- v2 stores atomic units, not whole tokens; old pilot rows are never reinterpreted.
CREATE TABLE IF NOT EXISTS pauza_rewards_v2 (
  jetton TEXT NOT NULL,
  player TEXT NOT NULL,
  day TEXT NOT NULL,
  amount INTEGER NOT NULL CHECK (amount > 0),
  PRIMARY KEY (jetton, player, day)
);
