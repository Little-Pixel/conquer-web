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

-- MountRetailer (écurie, carte 1006) : son script ouvrait la boutique de montures des versions récentes
-- (action 1511, inconnue du serveur). On la remplace par un achat simple : une Steed + la compétence Riding.
REPLACE INTO cq_action (id, id_next, id_nextfail, type, data, param) VALUES
 (9900100, 9900101, 0, 101, 0, 'A~good~steed~is~a~faithful~companion.~I~sell~a~Steed~for~100,000~silver,~and~I~will~teach~you~how~to~ride~it.'),
 (9900101, 9900102, 0, 102, 0, 'Buy~a~Steed~(100,000~silver). 9900110'),
 (9900102, 610015, 0, 102, 0, 'No,~thanks. 0'),
 (9900110, 9900111, 9900120, 1001, 0, 'money >= 100000'),
 (9900111, 9900112, 0, 1001, 0, 'money += -100000'),
 (9900112, 9900113, 0, 501, 300000, ''),
 (9900113, 9900115, 9900114, 1020, 0, 'check 7001'),
 (9900114, 9900115, 0, 1020, 0, 'learn 7001'),
 (9900115, 9900116, 0, 101, 0, 'Here~is~your~Steed!~Equip~it~in~the~steed~slot,~then~use~the~Riding~skill~to~mount~or~dismount.'),
 (9900116, 610015, 0, 102, 0, 'Thanks! 0'),
 (9900120, 9900116, 0, 101, 0, 'You~do~not~have~enough~silver.');
UPDATE cq_action SET id_nextfail = 9900100 WHERE id = 9977420;
UPDATE cq_action SET id_next = 9900100 WHERE id = 9977421;
UPDATE cq_action SET param = 'I~want~to~buy~a~Steed. 9900100' WHERE id = 9977433;
REPLACE INTO cq_task (id, id_next, id_nextfail, itemname1, itemname2, money, profession, sex, min_pk, max_pk, team, metempsychosis, query, marriage, client_active, remote_transfer) VALUES
 (9900100, 9900100, 0, '', '', 0, 0, 999, -100000, 100000, 999, 0, 0, -1, 0, 0),
 (9900110, 9900110, 0, '', '', 0, 0, 999, -100000, 100000, 999, 0, 0, -1, 0, 0);

-- Beginner Ticket / Bonus Ticket : sans effet quand on les utilise. On indique où les échanger (MasterLi, Marché).
REPLACE INTO cq_action (id, id_next, id_nextfail, type, data, param) VALUES
 (9900200, 0, 0, 1010, 2005, 'Trade this ticket with MasterLi in the Market (319,232) for a Super weapon of your choice.');
UPDATE cq_itemtype SET id_action = 9900200 WHERE id IN (723788, 723789) AND id_action = 0;

-- 2e renaissance : le RebirthMaster (Marché 293,220), cité par l'Exemption Token, n'existait pas.
-- Menu d'origine (6046000) repris sans « Reincarnation » (texte manquant dans cette base).
REPLACE INTO cq_action (id, id_next, id_nextfail, type, data, param) VALUES
 (9900300, 9900301, 0, 101, 0, 'I~devote~all~my~life~to~the~research~of~eternity.~And~finally~I~know~the~secret~of~rebirth!~Well,~anything~I~can~help~you~with?'),
 (9900301, 9900302, 0, 102, 0, '1st~Rebirth. 300500'),
 (9900302, 9900303, 0, 102, 0, '2nd~Rebirth. 5031000'),
 (9900303, 9900304, 0, 102, 0, 'Reallot~my~Attribute~Points. 743000'),
 (9900304, 610067, 0, 102, 0, 'Just~passing~by. 0');
DROP TEMPORARY TABLE IF EXISTS tmp_task;
CREATE TEMPORARY TABLE tmp_task AS SELECT * FROM cq_task WHERE id = 6046000;
UPDATE tmp_task SET id = 9900300, id_next = 9900300;
INSERT IGNORE INTO cq_task SELECT * FROM tmp_task;
DROP TEMPORARY TABLE tmp_task;
DROP TEMPORARY TABLE IF EXISTS tmp_npc;
CREATE TEMPORARY TABLE tmp_npc AS SELECT * FROM cq_npc WHERE id = 300500;
UPDATE tmp_npc SET id = 300501, name = 'RebirthMaster', cellx = 293, celly = 220, lookface = 8450, task0 = 9900300;
INSERT IGNORE INTO cq_npc SELECT * FROM tmp_npc;
DROP TEMPORARY TABLE tmp_npc;
UPDATE cq_action SET param = 'Congratulations!~You~can~find~RebirthMaster~(Market~293,220)~to~help~you~get~2nd~reborn~now.' WHERE id = 7403217;

-- Tournoi PK hebdomadaire (WeeklyPk.cs) : une seule arène (1508) pour tous les niveaux,
-- annonces d'origine (horaires faux) remplacées par celles de l'événement.
UPDATE cq_action SET param = REPLACE(REPLACE(param, '1518 ', '1508 '), '1528 ', '1508 ')
 WHERE (id BETWEEN 91031 AND 91038 OR id BETWEEN 60041 AND 60048) AND type = 1003;
UPDATE cq_action SET id_next = 0, id_nextfail = 0 WHERE id = 2030011;

-- Classes Moine/Pirate (données : tools/export_classes.py) : maître des promotions au Marché (290,224).
REPLACE INTO cq_action (id, id_next, id_nextfail, type, data, param) VALUES
 (9900400, 9900401, 0, 101, 0, 'Moines~et~Pirates~viennent~me~voir~pour~progresser.~Je~te~promeus~si~tu~as~le~niveau~requis.'),
 (9900401, 9900402, 0, 102, 0, 'Je~veux~une~promotion. 9900410'),
 (9900402, 610067, 0, 102, 0, 'Au~revoir. 0'),
 (9900410, 9900411, 9900490, 1001, 0, 'profession >= 60'),
 (9900411, 9900420, 9900490, 1001, 0, 'profession <= 75'),
 (9900420, 9900440, 9900421, 1001, 0, 'profession == 60'),
 (9900440, 9900450, 9900470, 1001, 0, 'level >= 15'),
 (9900421, 9900441, 9900422, 1001, 0, 'profession == 70'),
 (9900441, 9900451, 9900470, 1001, 0, 'level >= 15'),
 (9900422, 9900442, 9900423, 1001, 0, 'profession == 61'),
 (9900442, 9900452, 9900471, 1001, 0, 'level >= 40'),
 (9900423, 9900443, 9900424, 1001, 0, 'profession == 71'),
 (9900443, 9900453, 9900471, 1001, 0, 'level >= 40'),
 (9900424, 9900444, 9900425, 1001, 0, 'profession == 62'),
 (9900444, 9900454, 9900472, 1001, 0, 'level >= 70'),
 (9900425, 9900445, 9900426, 1001, 0, 'profession == 72'),
 (9900445, 9900455, 9900472, 1001, 0, 'level >= 70'),
 (9900426, 9900446, 9900427, 1001, 0, 'profession == 63'),
 (9900446, 9900456, 9900473, 1001, 0, 'level >= 100'),
 (9900427, 9900447, 9900428, 1001, 0, 'profession == 73'),
 (9900447, 9900457, 9900473, 1001, 0, 'level >= 100'),
 (9900428, 9900448, 9900429, 1001, 0, 'profession == 64'),
 (9900448, 9900458, 9900474, 1001, 0, 'level >= 110'),
 (9900429, 9900449, 9900492, 1001, 0, 'profession == 74'),
 (9900449, 9900459, 9900474, 1001, 0, 'level >= 110'),
 (9900470, 9900480, 0, 101, 0, 'Il~te~faut~le~niveau~15~pour~cette~promotion.'),
 (9900471, 9900480, 0, 101, 0, 'Il~te~faut~le~niveau~40~pour~cette~promotion.'),
 (9900472, 9900480, 0, 101, 0, 'Il~te~faut~le~niveau~70~pour~cette~promotion.'),
 (9900473, 9900480, 0, 101, 0, 'Il~te~faut~le~niveau~100~pour~cette~promotion.'),
 (9900474, 9900480, 0, 101, 0, 'Il~te~faut~le~niveau~110~pour~cette~promotion.'),
 (9900450, 9900461, 0, 1001, 0, 'profession set 61'),
 (9900451, 9900461, 0, 1001, 0, 'profession set 71'),
 (9900452, 9900461, 0, 1001, 0, 'profession set 62'),
 (9900453, 9900461, 0, 1001, 0, 'profession set 72'),
 (9900454, 9900461, 0, 1001, 0, 'profession set 63'),
 (9900455, 9900461, 0, 1001, 0, 'profession set 73'),
 (9900456, 9900461, 0, 1001, 0, 'profession set 64'),
 (9900457, 9900461, 0, 1001, 0, 'profession set 74'),
 (9900458, 9900461, 0, 1001, 0, 'profession set 65'),
 (9900459, 9900461, 0, 1001, 0, 'profession set 75'),
 (9900461, 9900480, 0, 101, 0, 'Felicitations~!~Te~voila~promu.'),
 (9900480, 610067, 0, 102, 0, 'Merci. 0'),
 (9900490, 9900480, 0, 101, 0, 'Je~ne~forme~que~les~Moines~et~les~Pirates.'),
 (9900492, 9900480, 0, 101, 0, 'Tu~as~deja~atteint~le~sommet~de~ta~classe.');
DROP TEMPORARY TABLE IF EXISTS tmp_task;
CREATE TEMPORARY TABLE tmp_task AS SELECT * FROM cq_task WHERE id = 6046000;
UPDATE tmp_task SET id = 9900400, id_next = 9900400;
INSERT IGNORE INTO cq_task SELECT * FROM tmp_task;
DROP TEMPORARY TABLE tmp_task;
DROP TEMPORARY TABLE IF EXISTS tmp_npc;
CREATE TEMPORARY TABLE tmp_npc AS SELECT * FROM cq_npc WHERE id = 300500;
UPDATE tmp_npc SET id = 300502, name = 'ClassMaster', cellx = 290, celly = 224, lookface = 8450, task0 = 9900400;
INSERT IGNORE INTO cq_npc SELECT * FROM tmp_npc;
DROP TEMPORARY TABLE tmp_npc;

-- Classement des fleurs : procédure appelée par FlowerManager.GetFlowerRankingAsync (absente de la base d'origine,
-- ce qui faisait échouer la fenêtre des fleurs des joueuses). Type : 0 roses rouges, 1 blanches, 2 orchidées, 3 tulipes.
DROP PROCEDURE IF EXISTS QueryFlowerRanking;
CREATE PROCEDURE QueryFlowerRanking(IN ftype INT, IN lim INT, IN fromrow INT)
  SELECT id, name, profession, rose, lily, orchid, tulip,
         ROW_NUMBER() OVER (ORDER BY v DESC, id) AS `rank`
  FROM (SELECT id, name, profession, flower_r AS rose, flower_w AS lily, flower_lily AS orchid, flower_tulip AS tulip,
               CASE ftype WHEN 0 THEN flower_r WHEN 1 THEN flower_w WHEN 2 THEN flower_lily ELSE flower_tulip END AS v
        FROM cq_user WHERE lookface % 10000 DIV 1000 = 2) u
  WHERE v > 0 ORDER BY v DESC, id LIMIT fromrow, lim;


-- LadyLuck (Marché) : l'option « Wow, good deal! » (payer 27 CPs) n'était jamais proposée (chaînée derrière un test VIP
-- non géré). Limite : 20 entrées par 12 h (au lieu de 10 par jour civil).
UPDATE cq_action SET id_next = 5050009 WHERE id = 5050013;
UPDATE cq_action SET id_next = 5050014 WHERE id = 5050009;
UPDATE cq_action SET param = 'interval(22,0,0) >= 43200' WHERE id = 5050015;
UPDATE cq_action SET param = 'stc(22,0) >= 20', id_next = 5050035 WHERE id = 5050025;
UPDATE cq_action SET param = 'You~have~entered~the~Lottery~Center~20~times~in~12~hours.~Thank~you~for~your~coming!~Come~again~later!' WHERE id = 5050035;

-- CPAdmin (Marché) : rachat d'une DragonBall 215 CPs et d'un DBScroll 2 150 CPs (prix du client récent).
UPDATE cq_action SET param = 'DragonBalls~for~CPs?~I~will~pay~you~215~CPs~for~a~DragonBall,~and~2150~CPs~for~a~DBScroll.~What~about~the~deal?' WHERE id = 5056101;
UPDATE cq_action SET param = 'e_money += 2150' WHERE id = 5056114;
UPDATE cq_action SET param = 'Congratulations! You have got 2150 CPs in your inventory. Have a check.' WHERE id = 5056115;
UPDATE cq_action SET param = '%user_name exchanged a DBScroll for 2150 CPs.' WHERE id = 5056116;
UPDATE cq_action SET param = 'e_money += 215' WHERE id = 5056124;
UPDATE cq_action SET param = 'Congratulations! You have got 215 CPs in your inventory. Have a check.' WHERE id = 5056125;
UPDATE cq_action SET param = '%user_name exchanged a DB for 215 CPs.' WHERE id = 5056126;
UPDATE cq_action SET param = '~the~Lottery~Center~and~try~your~luck~at~most~20~times~every~12~hours.~And~I~charge~you~only~27~CPs~or~a~Lottery~Ticket~for~each~admission.' WHERE id = 5050003;

-- Maîtres de classe du Moine et du Pirate au Job Center (1004), comme dans les clients récents : Head Abbot (36,33)
-- et Pirate Lord (58,32), qui reprennent le script de promotion de l'ancien ClassMaster du marché.
UPDATE cq_npc SET name = 'HeadAbbot', mapid = 1004, cellx = 36, celly = 33 WHERE id = 300502;
DROP TEMPORARY TABLE IF EXISTS tmp_npc;
CREATE TEMPORARY TABLE tmp_npc AS SELECT * FROM cq_npc WHERE id = 300502;
UPDATE tmp_npc SET id = 300503, name = 'PirateLord', cellx = 58, celly = 32, lookface = 7770;
INSERT IGNORE INTO cq_npc SELECT * FROM tmp_npc;
DROP TEMPORARY TABLE tmp_npc;

-- Sacs de CPs (10 paliers, du sac au cadeau puis au coffre), butin des monstres (patch_server, taux SACS_CPS).
-- Objets propres (729000-729009) sur le modèle du GiftBag ; leurs icônes reprennent des sacs et cadeaux du client récent.
DROP TEMPORARY TABLE IF EXISTS tmp_it;
CREATE TEMPORARY TABLE tmp_it AS SELECT * FROM cq_itemtype WHERE id = 720374;
UPDATE tmp_it SET id = 729000, name = 'CPBag(10)', id_action = 9910000, price = 0, emoney_price = 0;
INSERT IGNORE INTO cq_itemtype SELECT * FROM tmp_it;
DROP TEMPORARY TABLE tmp_it;
UPDATE cq_itemtype SET name = 'CPBag(10)', id_action = 9910000 WHERE id = 729000;
REPLACE INTO cq_action (id, id_next, id_nextfail, type, data, param) VALUES (9910000, 9910001, 0, 502, 729000, '');
REPLACE INTO cq_action (id, id_next, id_nextfail, type, data, param) VALUES (9910001, 9910002, 0, 1001, 0, 'e_money += 10');
REPLACE INTO cq_action (id, id_next, id_nextfail, type, data, param) VALUES (9910002, 0, 0, 1010, 2005, 'You opened a CPBag and got 10 CPs!');
CREATE TEMPORARY TABLE tmp_it AS SELECT * FROM cq_itemtype WHERE id = 720374;
UPDATE tmp_it SET id = 729001, name = 'CPBag(25)', id_action = 9910010, price = 0, emoney_price = 0;
INSERT IGNORE INTO cq_itemtype SELECT * FROM tmp_it;
DROP TEMPORARY TABLE tmp_it;
UPDATE cq_itemtype SET name = 'CPBag(25)', id_action = 9910010 WHERE id = 729001;
REPLACE INTO cq_action (id, id_next, id_nextfail, type, data, param) VALUES (9910010, 9910011, 0, 502, 729001, '');
REPLACE INTO cq_action (id, id_next, id_nextfail, type, data, param) VALUES (9910011, 9910012, 0, 1001, 0, 'e_money += 25');
REPLACE INTO cq_action (id, id_next, id_nextfail, type, data, param) VALUES (9910012, 0, 0, 1010, 2005, 'You opened a CPBag and got 25 CPs!');
CREATE TEMPORARY TABLE tmp_it AS SELECT * FROM cq_itemtype WHERE id = 720374;
UPDATE tmp_it SET id = 729002, name = 'CPBag(50)', id_action = 9910020, price = 0, emoney_price = 0;
INSERT IGNORE INTO cq_itemtype SELECT * FROM tmp_it;
DROP TEMPORARY TABLE tmp_it;
UPDATE cq_itemtype SET name = 'CPBag(50)', id_action = 9910020 WHERE id = 729002;
REPLACE INTO cq_action (id, id_next, id_nextfail, type, data, param) VALUES (9910020, 9910021, 0, 502, 729002, '');
REPLACE INTO cq_action (id, id_next, id_nextfail, type, data, param) VALUES (9910021, 9910022, 0, 1001, 0, 'e_money += 50');
REPLACE INTO cq_action (id, id_next, id_nextfail, type, data, param) VALUES (9910022, 0, 0, 1010, 2005, 'You opened a CPBag and got 50 CPs!');
CREATE TEMPORARY TABLE tmp_it AS SELECT * FROM cq_itemtype WHERE id = 720374;
UPDATE tmp_it SET id = 729003, name = 'CPSack(100)', id_action = 9910030, price = 0, emoney_price = 0;
INSERT IGNORE INTO cq_itemtype SELECT * FROM tmp_it;
DROP TEMPORARY TABLE tmp_it;
UPDATE cq_itemtype SET name = 'CPSack(100)', id_action = 9910030 WHERE id = 729003;
REPLACE INTO cq_action (id, id_next, id_nextfail, type, data, param) VALUES (9910030, 9910031, 0, 502, 729003, '');
REPLACE INTO cq_action (id, id_next, id_nextfail, type, data, param) VALUES (9910031, 9910032, 0, 1001, 0, 'e_money += 100');
REPLACE INTO cq_action (id, id_next, id_nextfail, type, data, param) VALUES (9910032, 0, 0, 1010, 2005, 'You opened a CPSack and got 100 CPs!');
CREATE TEMPORARY TABLE tmp_it AS SELECT * FROM cq_itemtype WHERE id = 720374;
UPDATE tmp_it SET id = 729004, name = 'CPPurse(250)', id_action = 9910040, price = 0, emoney_price = 0;
INSERT IGNORE INTO cq_itemtype SELECT * FROM tmp_it;
DROP TEMPORARY TABLE tmp_it;
UPDATE cq_itemtype SET name = 'CPPurse(250)', id_action = 9910040 WHERE id = 729004;
REPLACE INTO cq_action (id, id_next, id_nextfail, type, data, param) VALUES (9910040, 9910041, 0, 502, 729004, '');
REPLACE INTO cq_action (id, id_next, id_nextfail, type, data, param) VALUES (9910041, 9910042, 0, 1001, 0, 'e_money += 250');
REPLACE INTO cq_action (id, id_next, id_nextfail, type, data, param) VALUES (9910042, 0, 0, 1010, 2005, 'You opened a CPPurse and got 250 CPs!');
CREATE TEMPORARY TABLE tmp_it AS SELECT * FROM cq_itemtype WHERE id = 720374;
UPDATE tmp_it SET id = 729005, name = 'CPGift(500)', id_action = 9910050, price = 0, emoney_price = 0;
INSERT IGNORE INTO cq_itemtype SELECT * FROM tmp_it;
DROP TEMPORARY TABLE tmp_it;
UPDATE cq_itemtype SET name = 'CPGift(500)', id_action = 9910050 WHERE id = 729005;
REPLACE INTO cq_action (id, id_next, id_nextfail, type, data, param) VALUES (9910050, 9910051, 0, 502, 729005, '');
REPLACE INTO cq_action (id, id_next, id_nextfail, type, data, param) VALUES (9910051, 9910052, 0, 1001, 0, 'e_money += 500');
REPLACE INTO cq_action (id, id_next, id_nextfail, type, data, param) VALUES (9910052, 0, 0, 1010, 2005, 'You opened a CPGift and got 500 CPs!');
CREATE TEMPORARY TABLE tmp_it AS SELECT * FROM cq_itemtype WHERE id = 720374;
UPDATE tmp_it SET id = 729006, name = 'CPGift(1000)', id_action = 9910060, price = 0, emoney_price = 0;
INSERT IGNORE INTO cq_itemtype SELECT * FROM tmp_it;
DROP TEMPORARY TABLE tmp_it;
UPDATE cq_itemtype SET name = 'CPGift(1000)', id_action = 9910060 WHERE id = 729006;
REPLACE INTO cq_action (id, id_next, id_nextfail, type, data, param) VALUES (9910060, 9910061, 0, 502, 729006, '');
REPLACE INTO cq_action (id, id_next, id_nextfail, type, data, param) VALUES (9910061, 9910062, 0, 1001, 0, 'e_money += 1000');
REPLACE INTO cq_action (id, id_next, id_nextfail, type, data, param) VALUES (9910062, 0, 0, 1010, 2005, 'You opened a CPGift and got 1000 CPs!');
CREATE TEMPORARY TABLE tmp_it AS SELECT * FROM cq_itemtype WHERE id = 720374;
UPDATE tmp_it SET id = 729007, name = 'CPGift(2500)', id_action = 9910070, price = 0, emoney_price = 0;
INSERT IGNORE INTO cq_itemtype SELECT * FROM tmp_it;
DROP TEMPORARY TABLE tmp_it;
UPDATE cq_itemtype SET name = 'CPGift(2500)', id_action = 9910070 WHERE id = 729007;
REPLACE INTO cq_action (id, id_next, id_nextfail, type, data, param) VALUES (9910070, 9910071, 0, 502, 729007, '');
REPLACE INTO cq_action (id, id_next, id_nextfail, type, data, param) VALUES (9910071, 9910072, 0, 1001, 0, 'e_money += 2500');
REPLACE INTO cq_action (id, id_next, id_nextfail, type, data, param) VALUES (9910072, 9910073, 0, 1010, 2005, 'You opened a CPGift and got 2500 CPs!');
REPLACE INTO cq_action (id, id_next, id_nextfail, type, data, param) VALUES (9910073, 0, 0, 1022, 0, '%user_name opened a CPGift and got 2500 CPs!');
CREATE TEMPORARY TABLE tmp_it AS SELECT * FROM cq_itemtype WHERE id = 720374;
UPDATE tmp_it SET id = 729008, name = 'CPGift(5000)', id_action = 9910080, price = 0, emoney_price = 0;
INSERT IGNORE INTO cq_itemtype SELECT * FROM tmp_it;
DROP TEMPORARY TABLE tmp_it;
UPDATE cq_itemtype SET name = 'CPGift(5000)', id_action = 9910080 WHERE id = 729008;
REPLACE INTO cq_action (id, id_next, id_nextfail, type, data, param) VALUES (9910080, 9910081, 0, 502, 729008, '');
REPLACE INTO cq_action (id, id_next, id_nextfail, type, data, param) VALUES (9910081, 9910082, 0, 1001, 0, 'e_money += 5000');
REPLACE INTO cq_action (id, id_next, id_nextfail, type, data, param) VALUES (9910082, 9910083, 0, 1010, 2005, 'You opened a CPGift and got 5000 CPs!');
REPLACE INTO cq_action (id, id_next, id_nextfail, type, data, param) VALUES (9910083, 0, 0, 1022, 0, '%user_name opened a CPGift and got 5000 CPs!');
CREATE TEMPORARY TABLE tmp_it AS SELECT * FROM cq_itemtype WHERE id = 720374;
UPDATE tmp_it SET id = 729009, name = 'CPChest(10000)', id_action = 9910090, price = 0, emoney_price = 0;
INSERT IGNORE INTO cq_itemtype SELECT * FROM tmp_it;
DROP TEMPORARY TABLE tmp_it;
UPDATE cq_itemtype SET name = 'CPChest(10000)', id_action = 9910090 WHERE id = 729009;
REPLACE INTO cq_action (id, id_next, id_nextfail, type, data, param) VALUES (9910090, 9910091, 0, 502, 729009, '');
REPLACE INTO cq_action (id, id_next, id_nextfail, type, data, param) VALUES (9910091, 9910092, 0, 1001, 0, 'e_money += 10000');
REPLACE INTO cq_action (id, id_next, id_nextfail, type, data, param) VALUES (9910092, 9910093, 0, 1010, 2005, 'You opened a CPChest and got 10000 CPs!');
REPLACE INTO cq_action (id, id_next, id_nextfail, type, data, param) VALUES (9910093, 0, 0, 1022, 0, '%user_name opened a CPChest and got 10000 CPs!');

-- AncientPill : le test de niveau (type 1203, non géré) bloquait la pilule dans l'inventaire, invendable et non jetable.
-- Utilisable à tout niveau (500 PV et 500 PM), et revendable ou jetable.
UPDATE cq_action SET id_next = 7405496, id_nextfail = 0, type = 502, data = 723790, param = '' WHERE id = 7405490;
UPDATE cq_itemtype SET monopoly = 0, price = 100 WHERE id = 723790;

-- Sacs de CPs : noms « CPBagT1 » à « CPBagT10 » et montant dans la description.
UPDATE cq_itemtype SET name = 'CPBagT1', type_desc = 'CPBag', item_desc = 'Contains~10~CPs.~Use~it~to~open.' WHERE id = 729000;
UPDATE cq_itemtype SET name = 'CPBagT2', type_desc = 'CPBag', item_desc = 'Contains~25~CPs.~Use~it~to~open.' WHERE id = 729001;
UPDATE cq_itemtype SET name = 'CPBagT3', type_desc = 'CPBag', item_desc = 'Contains~50~CPs.~Use~it~to~open.' WHERE id = 729002;
UPDATE cq_itemtype SET name = 'CPBagT4', type_desc = 'CPBag', item_desc = 'Contains~100~CPs.~Use~it~to~open.' WHERE id = 729003;
UPDATE cq_itemtype SET name = 'CPBagT5', type_desc = 'CPBag', item_desc = 'Contains~250~CPs.~Use~it~to~open.' WHERE id = 729004;
UPDATE cq_itemtype SET name = 'CPBagT6', type_desc = 'CPBag', item_desc = 'Contains~500~CPs.~Use~it~to~open.' WHERE id = 729005;
UPDATE cq_itemtype SET name = 'CPBagT7', type_desc = 'CPBag', item_desc = 'Contains~1000~CPs.~Use~it~to~open.' WHERE id = 729006;
UPDATE cq_itemtype SET name = 'CPBagT8', type_desc = 'CPBag', item_desc = 'Contains~2500~CPs.~Use~it~to~open.' WHERE id = 729007;
UPDATE cq_itemtype SET name = 'CPBagT9', type_desc = 'CPBag', item_desc = 'Contains~5000~CPs.~Use~it~to~open.' WHERE id = 729008;
UPDATE cq_itemtype SET name = 'CPBagT10', type_desc = 'CPBag', item_desc = 'Contains~10000~CPs.~Use~it~to~open.' WHERE id = 729009;

-- Maîtres de classe séparés : Head Abbot ne promeut que les Moines, Pirate Lord que les Pirates. Places du client
-- récent, contre le mur du haut du Job Center (l'alcôve de droite, x = 76, est hors de l'image de la carte : PNJ
-- invisibles). Apparences du client récent (ini/NpcX.ini 5003 et 5007 → lookface 50030 / 50070).
UPDATE cq_npc SET cellx = 34, celly = 33, task0 = 9900600, lookface = 50030 WHERE id = 300502;
UPDATE cq_npc SET cellx = 50, celly = 33, task0 = 9900700, lookface = 50070 WHERE id = 300503;
REPLACE INTO cq_action (id, id_next, id_nextfail, type, data, param) VALUES
 (9900600, 9900601, 9900690, 1001, 0, 'profession >= 60'),
 (9900601, 9900400, 9900690, 1001, 0, 'profession <= 65'),
 (9900690, 9900691, 0, 101, 0, 'Je~ne~forme~que~les~Moines.~Les~Pirates~trouveront~le~Pirate~Lord~le~long~du~meme~mur.'),
 (9900691, 610067, 0, 102, 0, 'Au~revoir. 0'),
 (9900700, 9900701, 9900790, 1001, 0, 'profession >= 70'),
 (9900701, 9900400, 9900790, 1001, 0, 'profession <= 75'),
 (9900790, 9900791, 0, 101, 0, 'Je~ne~forme~que~les~Pirates.~Les~Moines~trouveront~le~Head~Abbot~le~long~du~meme~mur.'),
 (9900791, 610067, 0, 102, 0, 'Au~revoir. 0');
DROP TEMPORARY TABLE IF EXISTS tmp_task;
CREATE TEMPORARY TABLE tmp_task AS SELECT * FROM cq_task WHERE id = 9900400;
UPDATE tmp_task SET id = 9900600, id_next = 9900600;
INSERT IGNORE INTO cq_task SELECT * FROM tmp_task;
UPDATE tmp_task SET id = 9900700, id_next = 9900700;
INSERT IGNORE INTO cq_task SELECT * FROM tmp_task;
-- Le bouton « Je veux une promotion » (lien de menu) vise la tâche 9900410, qui manquait : rien ne se passait.
UPDATE tmp_task SET id = 9900410, id_next = 9900410;
INSERT IGNORE INTO cq_task SELECT * FROM tmp_task;
DROP TEMPORARY TABLE tmp_task;

-- Nettoyage des objets fantômes créés par la boucle infinie d'AddItemAsync (corrigée dans patch_server.py) :
-- des centaines de milliers de copies sans propriétaire (player_id = 0) d'une même arme.
DROP TEMPORARY TABLE IF EXISTS tmp_ghost;
CREATE TEMPORARY TABLE tmp_ghost AS
  SELECT type FROM cq_item WHERE player_id = 0 AND owner_id = 0 AND position = 0 GROUP BY type HAVING COUNT(*) > 500;
DELETE i FROM cq_item i JOIN tmp_ghost g ON g.type = i.type WHERE i.player_id = 0 AND i.owner_id = 0 AND i.position = 0;
DROP TEMPORARY TABLE tmp_ghost;

-- Lot H (01/12) --------------------------------------------------------------------------------------------------
-- FastBlade, ScentSword, Dragon Tail, Viper Fang : l'effet tracé dépasse d'environ deux cases la portée d'origine
-- (4 à 8 cases) ; les dégâts vont maintenant jusqu'au bout de l'animation.
UPDATE cq_magictype SET `range` = 6 + level WHERE type IN (1045, 1046) AND `range` < 6 + level;
UPDATE cq_magictype SET `range` = 6 WHERE type IN (11000, 11005) AND `range` < 6;
-- Emeraude en boutique CPs (27 CPs).
UPDATE cq_itemtype SET emoney_price = 27 WHERE id = 1080001;
INSERT INTO cq_goods (ownerid, itemtype, moneytype, monopoly)
  SELECT 2888, 1080001, 1, 0 FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM cq_goods WHERE ownerid = 2888 AND itemtype = 1080001);
-- Sacs de CPs empilables (20 par pile).
UPDATE cq_itemtype SET accumulate_limit = 20 WHERE id BETWEEN 729000 AND 729009;

-- Lot I (02/12) --------------------------------------------------------------------------------------------------
-- FireCircle : lancement instantané (l'incantation de 1,5 s était interrompue), 3 s entre deux lancers.
UPDATE cq_magictype SET intone_speed = 0, delay_ms = 3000 WHERE type = 1120;
-- Objets empilables créés avec accumulate_num = 0 : c'est un exemplaire.
UPDATE cq_item i JOIN cq_itemtype t ON t.id = i.type SET i.accumulate_num = 1 WHERE i.accumulate_num = 0 AND t.accumulate_limit > 1;

-- Frozen Grotto 1 et 2 (cartes 1762 et 1927, même plan) : il n'y avait ni monstres, ni sorties, et le drapeau
-- « NeverWound » (0x2000) empêchait de mourir. Monstres de glace du client : FrostSerpent (1), FrostBladeDevil (2) ;
-- portail d'entrée → Desert City près de l'Envoyé, portail du fond → étage suivant ; mort → Desert City.
UPDATE cq_map SET type = 4, reborn_map = 1000, reborn_portal = 90 WHERE id IN (1762, 1927);
INSERT INTO cq_portal (mapid, portal_idx, portal_x, portal_y)
  SELECT * FROM (SELECT 1000 m, 90 i, 476 x, 649 y UNION ALL SELECT 1762, 0, 62, 255 UNION ALL SELECT 1762, 1, 632, 374
                 UNION ALL SELECT 1927, 0, 62, 255 UNION ALL SELECT 1927, 1, 632, 374) t
  WHERE NOT EXISTS (SELECT 1 FROM cq_portal p WHERE p.mapid = t.m AND p.portal_idx = t.i);
INSERT INTO cq_passway (mapid, passway_idx, passway_mapid, passway_mapportal)
  SELECT * FROM (SELECT 1762 m, 0 i, 1000 tm, 90 tp UNION ALL SELECT 1762, 1, 1927, 0
                 UNION ALL SELECT 1927, 0, 1000, 90 UNION ALL SELECT 1927, 1, 1762, 1) t
  WHERE NOT EXISTS (SELECT 1 FROM cq_passway p WHERE p.mapid = t.m AND p.passway_idx = t.i);
INSERT INTO cq_generator (mapid, bound_x, bound_y, bound_cx, bound_cy, maxnpc, rest_secs, max_per_gen, npctype)
  SELECT * FROM (SELECT 1762, 47, 7, 154, 156, 10, 30, 5, 2414 UNION ALL SELECT 1762, 47, 163, 154, 156, 10, 30, 5, 2414 UNION ALL SELECT 1762, 47, 319, 154, 156, 10, 30, 5, 2414 UNION ALL SELECT 1762, 47, 475, 154, 156, 10, 30, 5, 2414 UNION ALL SELECT 1762, 201, 7, 154, 156, 10, 30, 5, 2414 UNION ALL SELECT 1762, 201, 163, 154, 156, 10, 30, 5, 2414 UNION ALL SELECT 1762, 201, 319, 154, 156, 10, 30, 5, 2414 UNION ALL SELECT 1762, 201, 475, 154, 156, 10, 30, 5, 2414 UNION ALL SELECT 1762, 355, 7, 154, 156, 10, 30, 5, 2414 UNION ALL SELECT 1762, 355, 163, 154, 156, 10, 30, 5, 2414 UNION ALL SELECT 1762, 355, 319, 154, 156, 10, 30, 5, 2414 UNION ALL SELECT 1762, 355, 475, 154, 156, 10, 30, 5, 2414 UNION ALL SELECT 1762, 509, 7, 154, 156, 10, 30, 5, 2414 UNION ALL SELECT 1762, 509, 163, 154, 156, 10, 30, 5, 2414 UNION ALL SELECT 1762, 509, 319, 154, 156, 10, 30, 5, 2414 UNION ALL SELECT 1762, 509, 475, 154, 156, 10, 30, 5, 2414 UNION ALL SELECT 1927, 47, 7, 154, 156, 10, 30, 5, 2419 UNION ALL SELECT 1927, 47, 163, 154, 156, 10, 30, 5, 2419 UNION ALL SELECT 1927, 47, 319, 154, 156, 10, 30, 5, 2419 UNION ALL SELECT 1927, 47, 475, 154, 156, 10, 30, 5, 2419 UNION ALL SELECT 1927, 201, 7, 154, 156, 10, 30, 5, 2419 UNION ALL SELECT 1927, 201, 163, 154, 156, 10, 30, 5, 2419 UNION ALL SELECT 1927, 201, 319, 154, 156, 10, 30, 5, 2419 UNION ALL SELECT 1927, 201, 475, 154, 156, 10, 30, 5, 2419 UNION ALL SELECT 1927, 355, 7, 154, 156, 10, 30, 5, 2419 UNION ALL SELECT 1927, 355, 163, 154, 156, 10, 30, 5, 2419 UNION ALL SELECT 1927, 355, 319, 154, 156, 10, 30, 5, 2419 UNION ALL SELECT 1927, 355, 475, 154, 156, 10, 30, 5, 2419 UNION ALL SELECT 1927, 509, 7, 154, 156, 10, 30, 5, 2419 UNION ALL SELECT 1927, 509, 163, 154, 156, 10, 30, 5, 2419 UNION ALL SELECT 1927, 509, 319, 154, 156, 10, 30, 5, 2419 UNION ALL SELECT 1927, 509, 475, 154, 156, 10, 30, 5, 2419) t
  WHERE NOT EXISTS (SELECT 1 FROM cq_generator g WHERE g.mapid IN (1762, 1927));

-- --- Lot J (04/12) ---
-- Whirlwind Kick : 3 pas (client récent : « 5 paces » au niveau max) ; on étale la progression 3, 3, 4, 4, 5.
UPDATE cq_magictype SET `range` = CASE level WHEN 2 THEN 4 WHEN 3 THEN 4 WHEN 4 THEN 5 ELSE 3 END WHERE type = 10415;
-- Boutique CPs : MoonBox (50 CPs), Euxenite Ore (10 CPs), Fire of Hell (livre de sort Taoïste feu niv. 82, 500 CPs).
UPDATE cq_itemtype SET emoney_price = 50 WHERE id = 721080;
UPDATE cq_itemtype SET emoney_price = 10 WHERE id = 1072031;
UPDATE cq_itemtype SET emoney_price = 500 WHERE id = 1060101;
INSERT INTO cq_goods (ownerid, itemtype, moneytype, monopoly)
  SELECT 2888, t.id, 1, 0 FROM cq_itemtype t WHERE t.id IN (721080, 1072031, 1060101)
    AND NOT EXISTS (SELECT 1 FROM cq_goods g WHERE g.ownerid = 2888 AND g.itemtype = t.id);
-- LadyLuck : les fleurs gagnables (roses, lys, orchidées, tulipes) deviennent des objets d'amélioration, du plus
-- courant (rang 7) au plus rare (rang 3).
UPDATE cq_lottery l JOIN (
  SELECT 751001 f, 1088001 i, 'Meteor' n UNION ALL SELECT 752001, 730001, '+1Stone' UNION ALL SELECT 753001, 700001, 'NormalPhoenixGem' UNION ALL SELECT 754001, 700011, 'NormalDragonGem'
  UNION ALL SELECT 751003, 730002, '+2Stone' UNION ALL SELECT 752003, 700002, 'RefinedPhoenixGem' UNION ALL SELECT 753003, 700012, 'RefinedDragonGem' UNION ALL SELECT 754003, 1088002, 'MeteorTear'
  UNION ALL SELECT 751009, 730003, '+3Stone' UNION ALL SELECT 752009, 1088000, 'DragonBall' UNION ALL SELECT 753009, 700022, 'RefinedFuryGem' UNION ALL SELECT 754009, 700042, 'RefinedKylinGem'
  UNION ALL SELECT 751099, 730004, '+4Stone' UNION ALL SELECT 752099, 720027, 'MeteorScroll' UNION ALL SELECT 753099, 700003, 'SuperPhoenixGem' UNION ALL SELECT 754099, 700013, 'SuperDragonGem'
  UNION ALL SELECT 751999, 730005, '+5Stone' UNION ALL SELECT 752999, 720028, 'DBScroll' UNION ALL SELECT 753999, 730006, '+6Stone' UNION ALL SELECT 754999, 700123, 'SuperGloryGem'
) m ON m.f = l.prize_item
SET l.prize_item = m.i, l.prize_name = m.n;
-- Gardes invoqués (SummonGuard) : vue de 4 pas seulement, ils restaient plantés à côté des monstres ; 10 pas.
UPDATE cq_monstertype SET view_range = 10 WHERE id BETWEEN 9000 AND 9003 AND view_range < 10;
-- Cannon Barrage : centré sur le point visé (ground 2 : ni « autour du lanceur » (1), ni « cible obligatoire » (0)),
-- rayon de 5 pas comme le client récent, portée de lancer 10 pas.
UPDATE cq_magictype SET ground = 2, `range` = 5, distance = 10 WHERE type = 11050;

-- --- Lot K (05/12) ---
-- Usure supprimée : l'équipement abîmé retrouve sa durabilité maximale (les nouveaux objets restent neufs).
UPDATE cq_item SET amount = amount_limit WHERE type < 1000000 AND amount_limit > 0 AND amount < amount_limit;
-- Consommables empilables par 50 : potions de vie / mana et parchemins de téléportation.
UPDATE cq_itemtype SET accumulate_limit = 50
  WHERE ((id BETWEEN 1000000 AND 1002059) OR id IN (1060020, 1060021, 1060022, 1060023, 1060024, 1060102))
    AND accumulate_limit < 2;
UPDATE cq_item i JOIN cq_itemtype t ON t.id = i.type SET i.accumulate_num = 1 WHERE i.accumulate_num = 0 AND t.accumulate_limit > 1;
-- Cartes VIP 1 à 4 (anciens « n-Star VIP Pack », mêmes icônes) : drop ultra rare ; l'utiliser donne ce niveau VIP pour
-- 30 jours (prolongé si on a déjà ce niveau). Refusée si le VIP actuel est plus élevé. Échangeables.
UPDATE cq_itemtype SET name = CONCAT('VIPCard', id - 723744), id_action = 9902000 + (id - 723744) * 10, monopoly = 0,
  price = 0, emoney_price = 0 WHERE id BETWEEN 723745 AND 723748;
DELETE FROM cq_action WHERE id BETWEEN 9902010 AND 9902049;
INSERT INTO cq_action (id, id_next, id_nextfail, type, data, param) VALUES
  (9902010, 9902011, 9902015, 1001, 0, 'vip <= 1'), (9902011, 9902012, 0, 502, 723745, ''),
  (9902012, 9902013, 0, 1001, 0, 'svip = 1 43200'), (9902013, 0, 0, 1010, 2005, 'Carte VIP 1 utilisee : VIP 1 pendant 30 jours.'),
  (9902015, 0, 0, 1010, 2005, 'Ton VIP actuel est deja plus eleve que cette carte.'),
  (9902020, 9902021, 9902025, 1001, 0, 'vip <= 2'), (9902021, 9902022, 0, 502, 723746, ''),
  (9902022, 9902023, 0, 1001, 0, 'svip = 2 43200'), (9902023, 0, 0, 1010, 2005, 'Carte VIP 2 utilisee : VIP 2 pendant 30 jours.'),
  (9902025, 0, 0, 1010, 2005, 'Ton VIP actuel est deja plus eleve que cette carte.'),
  (9902030, 9902031, 9902035, 1001, 0, 'vip <= 3'), (9902031, 9902032, 0, 502, 723747, ''),
  (9902032, 9902033, 0, 1001, 0, 'svip = 3 43200'), (9902033, 0, 0, 1010, 2005, 'Carte VIP 3 utilisee : VIP 3 pendant 30 jours.'),
  (9902035, 0, 0, 1010, 2005, 'Ton VIP actuel est deja plus eleve que cette carte.'),
  (9902040, 9902041, 9902045, 1001, 0, 'vip <= 4'), (9902041, 9902042, 0, 502, 723748, ''),
  (9902042, 9902043, 0, 1001, 0, 'svip = 4 43200'), (9902043, 0, 0, 1010, 2005, 'Carte VIP 4 utilisee : VIP 4 pendant 30 jours.'),
  (9902045, 0, 0, 1010, 2005, 'Ton VIP actuel est deja plus eleve que cette carte.');
