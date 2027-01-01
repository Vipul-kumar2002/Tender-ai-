-- The bidder's own knowledge about a tender (deadline extended, corrigendum, EMD exempt ...)
ALTER TABLE tenders ADD COLUMN IF NOT EXISTS user_notes text;
