-- Corrections de la base World Conquer (appliquées à chaque installation / mise à jour, idempotent).

-- Village de départ (carte 1010) : le « Village Gateman », qui fait sortir vers Twin City, manquait.
-- Son script existe (action 8003800) ; on recrée la tâche qui y mène et le PNJ (copiés du Guide).
DROP TEMPORARY TABLE IF EXISTS tmp_task;
CREATE TEMPORARY TABLE tmp_task AS SELECT * FROM cq_task WHERE id = 8001151;
UPDATE tmp_task SET id = 8003804, id_next = 8003800;
INSERT IGNORE INTO cq_task SELECT * FROM tmp_task;
DROP TEMPORARY TABLE tmp_task;

DROP TEMPORARY TABLE IF EXISTS tmp_npc;
CREATE TEMPORARY TABLE tmp_npc AS SELECT * FROM cq_npc WHERE id = 1060;
UPDATE tmp_npc SET id = 1062, name = 'VillageGateman', cellx = 88, celly = 56, lookface = 391, task0 = 8003804;
INSERT IGNORE INTO cq_npc SELECT * FROM tmp_npc;
UPDATE cq_npc SET task0 = 8003804 WHERE id = 1062;
DROP TEMPORARY TABLE tmp_npc;
UPDATE cq_task SET id_next = 8003800 WHERE id = 8003804;
