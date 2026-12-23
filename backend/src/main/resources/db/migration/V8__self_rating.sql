-- MOMENTUM V8: "user-reported improvement" - an optional self-rating on the weekly review.
-- 1 = much worse than last week, 3 = about the same, 5 = much better. Admins only ever see aggregates.
ALTER TABLE weekly_reviews ADD COLUMN self_rating SMALLINT;
ALTER TABLE weekly_reviews ADD CONSTRAINT ck_weekly_reviews_rating CHECK (self_rating IS NULL OR self_rating BETWEEN 1 AND 5);