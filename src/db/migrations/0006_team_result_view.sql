-- One row per team per confirmed match, from the match's current revision.
-- Used for statistics and rankings (docs/design.md section 8).
CREATE VIEW "team_result" AS
SELECT
  m.id AS match_id,
  m.played_on,
  m.played_at,
  m.group_id,
  m.confirmed_at,
  t.team,
  least(t.p1, t.p2) AS player_a,
  greatest(t.p1, t.p2) AS player_b,
  least(t.o1, t.o2) AS opponent_a,
  greatest(t.o1, t.o2) AS opponent_b,
  CASE WHEN r.winner IS NULL THEN 'draw' WHEN r.winner = t.team THEN 'win' ELSE 'loss' END AS outcome,
  CASE WHEN t.team = 1 THEN r.team1_sets ELSE r.team2_sets END AS sets_for,
  CASE WHEN t.team = 1 THEN r.team2_sets ELSE r.team1_sets END AS sets_against,
  CASE WHEN t.team = 1 THEN r.team1_games ELSE r.team2_games END AS games_for,
  CASE WHEN t.team = 1 THEN r.team2_games ELSE r.team1_games END AS games_against
FROM "match" m
JOIN "match_revision" r ON r.id = m.current_revision_id
CROSS JOIN LATERAL (
  VALUES
    (1, (r.players->'team1'->>0)::uuid, (r.players->'team1'->>1)::uuid, (r.players->'team2'->>0)::uuid, (r.players->'team2'->>1)::uuid),
    (2, (r.players->'team2'->>0)::uuid, (r.players->'team2'->>1)::uuid, (r.players->'team1'->>0)::uuid, (r.players->'team1'->>1)::uuid)
) AS t(team, p1, p2, o1, o2)
WHERE m.status = 'confirmed' AND r.team1_sets IS NOT NULL;
