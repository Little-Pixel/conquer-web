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

-- Twin City : le PNJ qui envoie au terrain d'entraînement (carte 1039, script 16200) n'existait pas.
DROP TEMPORARY TABLE IF EXISTS tmp_npc;
CREATE TEMPORARY TABLE tmp_npc AS SELECT * FROM cq_npc WHERE id = 1060;
UPDATE tmp_npc SET id = 1063, name = 'BoxerLi', mapid = 1002, cellx = 446, celly = 296, lookface = 6440, task0 = 16200;
INSERT IGNORE INTO cq_npc SELECT * FROM tmp_npc;
DROP TEMPORARY TABLE tmp_npc;

-- PNJ de quête muets sans l'objet attendu : la tâche « par défaut » (sans objet) manquait dans cq_task.
-- On la recrée vers leur dialogue d'origine quand il existe, sinon vers une courte réplique (actions 99000xx).
REPLACE INTO cq_action (id, id_next, id_nextfail, type, data, param) VALUES
 (9900000, 9900001, 0, 101, 0, 'I~am~the~coach~of~Phoenix~Castle.~If~Coach~Li~of~Twin~City~thinks~you~are~promising,~bring~me~his~reference~letter.'),
 (9900001, 405185, 0, 102, 0, 'I~see. 0'),
 (9900010, 9900011, 0, 101, 0, 'I~am~an~alchemist.~Bring~me~a~BrilliantStone~and~I~will~buy~it,~or~grind~it~into~GlitterPowder~for~you.'),
 (9900011, 50103, 0, 102, 0, 'I~see. 0'),
 (9900020, 9900021, 0, 101, 0, 'Human,~we~snakemen~of~this~valley~live~in~peace.~Unless~you~bring~word~from~someone~we~trust,~leave~us~alone.'),
 (9900021, 405528, 0, 102, 0, 'I~am~leaving. 0');
REPLACE INTO cq_task (id, id_next, id_nextfail, itemname1, itemname2, money, profession, sex, min_pk, max_pk, team, metempsychosis, query, marriage, client_active, remote_transfer) VALUES
 (403039, 9900000, 0, '', '', 0, 0, 999, -100000, 100000, 999, 0, 0, -1, 0, 0),  -- CoachLin
 (403047, 405277, 0, '', '', 0, 0, 999, -100000, 100000, 999, 0, 0, -1, 0, 0),   -- GeneralCai
 (50140, 9900010, 0, '', '', 0, 0, 999, -100000, 100000, 999, 0, 0, -1, 0, 0),   -- Alchemist
 (405526, 9900020, 0, '', '', 0, 0, 999, -100000, 100000, 999, 0, 0, -1, 0, 0),  -- SnakemanLeader
 (600700, 600700, 0, '', '', 0, 0, 999, -100000, 100000, 999, 0, 0, -1, 0, 0);   -- Mr.Pine
