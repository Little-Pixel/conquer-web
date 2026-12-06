#!/usr/bin/env python3
"""Applique nos modifications au code source de Comet (idempotent).
Usage : patch_server.py <dossier server-src>"""
import pathlib, shutil, sys

root = pathlib.Path(sys.argv[1])
# Préparation faite autrefois par install.sh (refaite ici : les sources sont remises à neuf à chaque mise à jour) :
# cible .NET 8 (seul runtime installé sur le VPS) et compteurs de temps 64 bits.
import re as _re
for _f in root.glob("src/**/*.csproj"):
    _t = _f.read_text(encoding="utf-8-sig")
    if "net5.0" in _t:
        _f.write_text(_t.replace("net5.0", "net8.0"), encoding="utf-8")
for _f in root.glob("src/Comet.Core/TimeOut*.cs"):
    _t = _f.read_text(encoding="utf-8-sig")
    _n = _re.sub(r"Environment\.TickCount\b", "Environment.TickCount64", _t)
    if _n != _t:
        _f.write_text(_n, encoding="utf-8")
src = root / "src" / "Comet.Game"
here = pathlib.Path(__file__).resolve().parent
shutil.copy(here / "server" / "Rates.cs", src / "Rates.cs")
shutil.copy(here / "server" / "WeeklyPk.cs", src / "States" / "Events" / "WeeklyPk.cs")
shutil.copy(here / "server" / "ClassSkills.cs", src / "States" / "Magics" / "ClassSkills.cs")

def patch(rel, pairs):
    f = src / rel
    text = f.read_text(encoding="utf-8-sig")
    for old, new, *done in pairs:
        if new in text or any(d in text for d in done):   # done : textes d'une version ultérieure du même correctif
            continue
        n = text.count(old)
        if n != 1:
            sys.exit(f"patch_server : motif introuvable ou ambigu ({n}) dans {rel} :\n{old}")
        text = text.replace(old, new)
    f.write_text(text, encoding="utf-8")

patch("States/Character.cs", [
    ("                nExp *= BATTLE_EXP_TAX;\n",
     "                nExp *= BATTLE_EXP_TAX;\n\n            nExp = (long) (nExp * Rates.Get(\"XP\"));\n"),
])

# Le compte administrateur (AuthorityID 3) a les commandes GM sans [PM] dans le nom du personnage.
patch("States/Character.cs", [
    ('            return Name.Contains("[PM]");\n',
     '            return Name.Contains("[PM]") || (Client?.AuthorityLevel ?? 0) >= 3;\n'),
])

# Les traces de scripts NPC (« 10645: [10646,0]. type[104]… ») ne s'affichent qu'aux personnages [PM].
patch("States/GameAction.cs", [
    ('                if (user?.IsPm() == true)\n                {\n#else',
     '                if (user?.Name.Contains("[PM]") == true)\n                {\n#else'),
])

# Commande GM /vip <0-6> : niveau VIP du personnage (10 ans), pour le panneau Admin.
patch("Packets/MsgTalk.cs", [
    ('                    case "/awardmoney":\n',
     '                    case "/vip":\n'
     '                        if (byte.TryParse(param, out byte vipLv))\n'
     '                        {\n'
     '                            user.VipLevel = Math.Min(6u, vipLv);\n'
     '                            user.VipExpiration = DateTime.Now.AddYears(10);\n'
     '                            await user.SendAsync(new MsgUserAttrib(user.Identity, ClientUpdateType.VipLevel, user.VipLevel));\n'
     '                            await user.SaveAsync();\n'
     '                        }\n'
     '                        return true;\n'
     '                    case "/awardmoney":\n'),
])

patch("States/Monster.cs", [
    ("            if (await Kernel.ChanceCalcAsync(chanceAdjust))\n",
     "            if (await Kernel.ChanceCalcAsync(Math.Min(100d, chanceAdjust * Rates.Get(\"ARGENT_CHANCE\"))))\n"),
    ("                uint money = (uint)(moneyMin + await Kernel.NextAsync(moneyMin, moneyMax) + 1);\n",
     "                uint money = (uint)((moneyMin + await Kernel.NextAsync(moneyMin, moneyMax) + 1) * Rates.Get(\"ARGENT_MONTANT\"));\n"),
    ("ChanceCalcAsync(50, 16500))", "ChanceCalcAsync(Rates.Scale(50, \"SACS_CPS\"), 16500))"),
    ("ChanceCalcAsync(625, 54_000_000))", "ChanceCalcAsync(Rates.Scale(625, \"DRAGONBALL\"), 54_000_000))"),
    ("ChanceCalcAsync(50, 42500))", "ChanceCalcAsync(Rates.Scale(50, \"METEORE\"), 42500))"),
    ("ChanceCalcAsync(100, 45500))", "ChanceCalcAsync(Rates.Scale(100, \"GEMMES\"), 45500))"),
    ("ChanceCalcAsync(625, 20000000))", "ChanceCalcAsync(Rates.Scale(625, \"SUPER\"), 20000000))"),
    ("ChanceCalcAsync(625, 4000000))", "ChanceCalcAsync(Rates.Scale(625, \"ELITE\"), 4000000))"),
    ("ChanceCalcAsync(100, 40000))", "ChanceCalcAsync(Rates.Scale(100, \"UNIQUE\"), 40000))"),
    ("ChanceCalcAsync(312, 25000))", "ChanceCalcAsync(Rates.Scale(312, \"REFINED\"), 25000))"),
    ("            int rate = await Kernel.NextAsync(0, 10000);\n",
     "            int rate = (int) (await Kernel.NextAsync(0, 10000) / Math.Max(0.0001, Rates.Get(\"OBJETS\")));\n"),
])

# Répartition des points : le client envoie des quantités (jusqu'à 255 par caractéristique), pas seulement +1.
# Indispensable pour le bouton « Auto » de la fiche personnage.
patch("Packets/MsgAllot.cs", [
    ("                user.Strength += 1;\n                user.AttributePoints -= 1;\n",
     "                user.Strength = (ushort) (user.Strength + Force);\n                user.AttributePoints = (ushort) (user.AttributePoints - Force);\n"),
    ("                user.Agility += 1;\n                user.AttributePoints -= 1;\n",
     "                user.Agility = (ushort) (user.Agility + Speed);\n                user.AttributePoints = (ushort) (user.AttributePoints - Speed);\n"),
    ("                user.Vitality += 1;\n                user.AttributePoints -= 1;\n",
     "                user.Vitality = (ushort) (user.Vitality + Health);\n                user.AttributePoints = (ushort) (user.AttributePoints - Health);\n"),
    ("                user.Spirit += 1;\n                user.AttributePoints -= 1;\n",
     "                user.Spirit = (ushort) (user.Spirit + Soul);\n                user.AttributePoints = (ushort) (user.AttributePoints - Soul);\n"),
])

# Serveur privé : pas de captcha anti-robot après ~5 000 monstres (gênant avec la chasse automatique).
patch("States/Character.cs", [
    ("                    && m_KillsToCaptcha > 5000 + await Kernel.NextAsync(1500)\n",
     "                    && Rates.Get(\"CAPTCHA\") > 1 && m_KillsToCaptcha > 5000 + await Kernel.NextAsync(1500)\n"),
])


# Mode Capture par défaut (comme le client d'origine) : un clic raté sur un garde ou un joueur ne fait plus passer en rouge.
patch("States/Character.cs", [
    ("        public PkModeType PkMode { get; set; }\n",
     "        public PkModeType PkMode { get; set; } = PkModeType.Capture;\n"),
])
# Mort : fantôme après 4 s (déjà géré), résurrection possible seulement après 20 s comme sur le jeu d'origine.
patch("States/Character.cs", [
    ("            m_ghost.Startup(4);\n",
     "            m_ghost.Startup(4);\n            m_tRevive.Startup(20);\n"),
    # Le statut GHOST est posé dès la mort, donc « !IsGhost() » empêchait toujours la transformation en fantôme.
    ("                if (!IsAlive && !IsGhost() && m_ghost.IsActive() && m_ghost.IsTimeOut(4))\n",
     "                if (!IsAlive && m_ghost.IsActive() && m_ghost.IsTimeOut(4))\n"),
])

print("patch_server : OK")

# --- Sorts de renaissance ---------------------------------------------------------------
# Callpet (SummonGuard et invocations de classe) et Declife (CruelShade) n'étaient pas gérés par Comet.
patch("States/Magics/MagicProcessing.cs", [
    ("                    case MagicSort.Riding:\n                        result = await ProcessRidingAsync(magic);\n                        break;\n",
     "                    case MagicSort.Riding:\n                        result = await ProcessRidingAsync(magic);\n                        break;\n"
     "                    case MagicSort.Callpet:\n                        result = await ProcessCallPetAsync(magic);\n                        break;\n"
     "                    case MagicSort.Declife:\n                        result = await ProcessDecLifeAsync(magic);\n                        break;\n"),
    ("                if (magic.Sort == MagicSort.Declife)\n                {",
     "                if (magic.Sort == MagicSort.Declife && m_pOwner is Monster)\n                {"),
    ("        private async Task<bool> ProcessAttackAsync(Magic magic)\n",
     """        // Invocation : un seul familier par joueur ; il suit son maître et attaque les monstres proches.
        private static readonly System.Collections.Concurrent.ConcurrentDictionary<uint, Monster> s_pets = new System.Collections.Concurrent.ConcurrentDictionary<uint, Monster>();
        public const int PET_LIFETIME_SECS = 1800;

        private async Task<bool> ProcessCallPetAsync(Magic magic)
        {
            if (!(m_pOwner is Character user) || user.Map == null)
                return false;

            var type = Kernel.RoleManager.GetMonstertype((uint) magic.Power);
            if (type == null)
            {
                await Log.WriteLogAsync(LogLevel.Warning, $"Callpet: monstertype {magic.Power} introuvable (magie {magic.Type})");
                return false;
            }

            if (s_pets.TryRemove(user.Identity, out var old) && old.Map != null)
            {
                old.PetOwner = null;
                await old.LeaveMapAsync();
            }

            int x = user.MapX, y = user.MapY;
            for (int i = 0; i < 8; i++)
            {
                int nx = user.MapX + GameMap.WalkXCoords[i], ny = user.MapY + GameMap.WalkYCoords[i];
                if (user.Map.IsStandEnable(nx, ny)) { x = nx; y = ny; break; }
            }

            var gen = new Comet.Game.World.Generator(user.MapIdentity, type.Id, (ushort) Math.Max(0, x - 1), (ushort) Math.Max(0, y - 1), 3, 3);
            var pet = new Monster(type, (uint) Comet.Game.World.IdentityGenerator.Monster.GetNextIdentity, gen);
            if (!await pet.InitializeAsync(user.MapIdentity, (ushort) x, (ushort) y))
            {
                Comet.Game.World.IdentityGenerator.Monster.ReturnIdentity(pet.Identity);
                return false;
            }

            pet.PetOwner = user;
            pet.UsePetAttack();
            pet.PetLife.Startup(PET_LIFETIME_SECS);
            gen.Add(pet);
            s_pets[user.Identity] = pet;

            MsgMagicEffect msg = new MsgMagicEffect
            {
                AttackerIdentity = user.Identity,
                MapX = user.MapX,
                MapY = user.MapY,
                MagicIdentity = (ushort) magic.Type,
                MagicLevel = magic.Level
            };
            msg.Append(user.Identity, 0, false);
            await user.BroadcastRoomMsgAsync(msg, true);
            await pet.EnterMapAsync();

            await AwardExpAsync(0, 0, AWARDEXP_BY_TIMES, magic);
            return true;
        }

        // CruelShade : retire un pourcentage de la vie actuelle de la cible (power 30010 = 10 %).
        private async Task<bool> ProcessDecLifeAsync(Magic magic)
        {
            Role target = m_pOwner.Map.QueryRole(m_idTarget);
            if (target == null || !target.IsAlive || target is Character == false && target is Monster == false)
                return false;
            if (target.MapIdentity != m_pOwner.MapIdentity || m_pOwner.GetDistance(target) > magic.Distance + target.SizeAddition)
                return false;
            if (!target.IsAttackable(m_pOwner) || m_pOwner.IsImmunity(target))
                return false;

            int percent = magic.Power > 30000 ? magic.Power - 30000 : magic.Power;
            int power = (int) Math.Max(1, target.Life * Math.Min(100, percent) / 100);

            MsgMagicEffect msg = new MsgMagicEffect
            {
                AttackerIdentity = m_pOwner.Identity,
                MapX = m_pOwner.MapX,
                MapY = m_pOwner.MapY,
                MagicIdentity = (ushort) magic.Type,
                MagicLevel = magic.Level
            };
            msg.Append(target.Identity, power, true);
            await m_pOwner.BroadcastRoomMsgAsync(msg, true);

            Character user = m_pOwner as Character;
            long battleExp = 0;
            int lifeLost = (int) Math.Max(0, Math.Min(target.Life, power));
            await target.BeAttackAsync(HitByMagic(magic), m_pOwner, power, true);
            if (user != null && target is Monster monster)
                battleExp += user.AdjustExperience(monster, lifeLost, false);

            await AwardExpAsync(0, battleExp, AWARDEXP_BY_TIMES, magic);
            if (!target.IsAlive)
                await m_pOwner.KillAsync(target, GetDieMode());
            return true;
        }

        private async Task<bool> ProcessAttackAsync(Magic magic)
""", "private async Task<bool> ProcessCallPetAsync(Magic magic)"),
])

patch("States/Monster.cs", [
    ("        private List<DbMonsterMagic> m_monsterMagics = new List<DbMonsterMagic>();\n",
     "        private List<DbMonsterMagic> m_monsterMagics = new List<DbMonsterMagic>();\n\n"
     "        public Character PetOwner { get; set; }\n"
     "        public readonly TimeOut PetLife = new TimeOut();\n"
     "        /// <summary>Familier : attaque physique (la magie par défaut des escortes est un Thunder de niveau 0).</summary>\n"
     "        public void UsePetAttack() { m_idUseMagic = 0; }\n"),
    ("            if (m_idUseMagic == 0 && m_dbMonster.MagicType != 0 &&\n",
     "            if (m_idUseMagic == 0 && m_dbMonster.MagicType != 0 && PetOwner == null &&\n"),
    ("            switch (m_stage)\n            {\n                case AiStage.Escape:",
     "            if (PetOwner != null && !await PetTickAsync())\n                return;\n\n"
     "            switch (m_stage)\n            {\n                case AiStage.Escape:"),
    ("            if (IsGuard() || IsPkKiller() || IsEvilKiller())\n            {\n                if (m_nextDir == FacingDirection.Invalid && m_generator.GetWidth() > 1",
     "            if (PetOwner != null)\n                return;\n\n"
     "            if (IsGuard() || IsPkKiller() || IsEvilKiller())\n            {\n                if (m_nextDir == FacingDirection.Invalid && m_generator.GetWidth() > 1"),
    ("            if (!IsAlive)\n                return false;\n\n            return base.IsAttackable(attacker);",
     "            if (!IsAlive)\n                return false;\n\n"
     "            if (PetOwner != null && attacker != null && (attacker.Identity == PetOwner.Identity || attacker is Monster m && m.PetOwner != null))\n                return false;\n\n"
     "            return base.IsAttackable(attacker);"),
    ("        #region Socket\n\n        public override async Task BroadcastRoomMsgAsync",
     """        #region Familier (invocation)

        private async Task<bool> PetTickAsync()
        {
            if (!IsAlive)
                return true;

            Character owner = PetOwner;
            if (owner.Map == null || owner.MapIdentity != MapIdentity || !owner.IsAlive
                || Kernel.RoleManager.GetUser(owner.Identity) == null
                || (PetLife.IsActive() && PetLife.IsTimeOut()))
            {
                PetOwner = null;
                QueueAction(LeaveMapAsync);
                return false;
            }

            int dist = GetDistance(owner.MapX, owner.MapY);
            if (dist > 14)
            {
                m_actTarget = m_moveTarget = null;
                m_stage = AiStage.Idle;
                await JumpBlockAsync(owner.MapX, owner.MapY, Direction);
                return false;
            }

            if (m_stage == AiStage.Idle && (m_actTarget == null || !m_actTarget.IsAlive))
            {
                if (await FindNewTargetAsync() && m_actTarget != null)
                    return true;
                if (dist > 2 && FindPath(owner.MapX, owner.MapY))
                    await PathMoveAsync(RoleMoveMode.Walk);
                return false;
            }

            return true;
        }

        #endregion

        #region Socket

        public override async Task BroadcastRoomMsgAsync""", "private async Task<bool> PetTickAsync()"),
    # Butin d'un monstre tué par un familier : réservé à son maître.
    ("            Character user = attacker as Character;\n            int dieType",
     "            Character user = attacker as Character ?? (attacker as Monster)?.PetOwner;\n            int dieType"),
])

# --- Tournoi PK hebdomadaire (deploy/server/WeeklyPk.cs) ----------------------------------
patch("States/Events/GameEvent.cs", [
    ("            QuizShow,\n            Limit", "            QuizShow,\n            WeeklyPk,\n            Limit"),
])
patch("World/Threading/EventsProcessing.cs", [
    ("            await RegisterEventAsync(new GuildContest());\n",
     "            await RegisterEventAsync(new GuildContest());\n            await RegisterEventAsync(new WeeklyPk());\n"),
])

# --- IA des monstres : cibles nulles (exceptions en boucle dans AiProcessing, tout le tick de la carte sautait) ---
patch("States/Monster.cs", [
    ("            if (m_nextDir == FacingDirection.Invalid)\n            {\n                if (await FindNewTargetAsync())\n                {\n                    if (m_nextDir == FacingDirection.Invalid)\n                    {\n                        if (IsJumpEnable())",
     "            if (m_nextDir == FacingDirection.Invalid)\n            {\n                if (await FindNewTargetAsync() && m_actTarget != null)\n                {\n                    if (m_nextDir == FacingDirection.Invalid)\n                    {\n                        if (IsJumpEnable())"),
    ("                QueueAction(async () => await ProcessMagicAttackAsync((ushort)m_idUseMagic, m_actTarget.Identity, m_actTarget.MapX, m_actTarget.MapY));",
     "                Role magicTarget = m_actTarget;\n                ushort magicType = (ushort) m_idUseMagic;\n                QueueAction(async () => await ProcessMagicAttackAsync(magicType, magicTarget.Identity, magicTarget.MapX, magicTarget.MapY));"),
])

# --- Noms des PNJ dynamiques (SolarSaint de Dis City, PNJ créés par script) : seuls les poteaux en avaient un ---
patch("Packets/MsgNpcInfoEx.cs", [
    ("            Name = npc.IsSynFlag() ? npc.Name : \"\";",
     "            Name = npc.IsSynFlag() || npc.Type != 26 ? npc.Name : \"\";"),
])
patch("States/NPCs/DynamicNpc.cs", [
    ("                Name = IsSynFlag() ? Name : \"\",", "                Name = IsSynFlag() || Type != 26 ? Name : \"\","),
])

# --- Maîtrise d'arme requise : sans maîtrise du tout (null) la vérification laissait passer, et les renés 70+ l'ignoraient ---
patch("States/Items/UserPackage.cs", [
    ("            if (item.Durability == 0 && !item.IsExpend())\n                return false;\n\n            if (m_user.Metempsychosis > 0 && m_user.Level >= 70)\n                return true;",
     "            if (item.Durability == 0 && !item.IsExpend())\n                return false;\n\n"
     "            if (item.RequiredWeaponSkill > 0 && (m_user.WeaponSkill[(ushort) item.GetItemtype()]?.Level ?? 0) < item.RequiredWeaponSkill)\n                return false;\n\n"
     "            if (m_user.Metempsychosis > 0 && m_user.Level >= 70)\n                return true;",
     "            if (item.RequiredWeaponSkill > 0 && (m_user.WeaponSkill[(ushort) item.GetItemSubType()]?.Level ?? 0) < item.RequiredWeaponSkill)\n                return false;\n\n            if (m_user.Metempsychosis > 0"),
])
# La maîtrise se range par sous-type d'arme (410, 611…), pas par GetItemtype() (10000…) : la vérification échouait toujours.
patch("States/Items/UserPackage.cs", [
    ("            if (item.RequiredWeaponSkill > 0 && (m_user.WeaponSkill[(ushort) item.GetItemtype()]?.Level ?? 0) < item.RequiredWeaponSkill)",
     "            if (item.RequiredWeaponSkill > 0 && (m_user.WeaponSkill[(ushort) item.GetItemSubType()]?.Level ?? 0) < item.RequiredWeaponSkill)"),
    ("                m_user.WeaponSkill[(ushort) item.GetItemtype()]?.Level < item.RequiredWeaponSkill)",
     "                (m_user.WeaponSkill[(ushort) item.GetItemSubType()]?.Level ?? 0) < item.RequiredWeaponSkill)"),
])

# --- Classes Moine (60) et Pirate (70), données reprises du client 5611 (tools/export_classes.py) ---
patch("States/Character.cs", [
    ("        Ninja = 50,\n        Taoist = 100\n",
     "        Ninja = 50,\n        Monk = 60,\n        Pirate = 70,\n        Taoist = 100\n"),
    ("        public async Task UplevelEventAsync()\n        {\n",
     "        // Compétences des classes Moine/Pirate, apprises automatiquement au niveau indiqué (pas de maître dédié).\n"
     "        private static readonly (ushort Type, int Level)[] s_monkMagics = { (10381, 1), (10415, 15), (10405, 90) };\n"
     "        private static readonly (ushort Type, int Level)[] s_pirateMagics = { (11110, 1), (11050, 3), (11070, 20), (11030, 40), (11040, 40), (11060, 40), (11100, 70) };\n\n"
     "        public async Task LearnClassMagicsAsync()\n        {\n"
     "            var list = ProfessionSort == 6 ? s_monkMagics : ProfessionSort == 7 ? s_pirateMagics : null;\n"
     "            if (list == null)\n                return;\n"
     "            foreach (var (type, level) in list)\n"
     "                if (Level >= level && !MagicData.CheckType(type))\n"
     "                    await MagicData.CreateAsync(type, 0);\n        }\n\n"
     "        public async Task UplevelEventAsync()\n        {\n            await LearnClassMagicsAsync();\n",
     "        public async Task LearnClassMagicsAsync()"),
])
patch("Packets/MsgAction.cs", [
    ("                    await client.Character.MagicData.InitializeAsync();\n                    await client.Character.MagicData.SendAllAsync();",
     "                    await client.Character.MagicData.InitializeAsync();\n                    await client.Character.LearnClassMagicsAsync();\n                    await client.Character.MagicData.SendAllAsync();"),
])
# Pistolet du Pirate : main gauche quand une rapière est tenue (sinon il remplaçait la rapière).
patch("States/Items/UserPackage.cs", [
    ("                    && item.IsWeaponOneHand()\n                    && !item.IsBackswordType())\n                    position = Item.ItemPosition.LeftHand;\n",
     "                    && item.IsWeaponOneHand()\n                    && !item.IsBackswordType())\n                    position = Item.ItemPosition.LeftHand;\n"
     "                if (item.GetItemSubType() == 612 && this[Item.ItemPosition.RightHand]?.GetItemSubType() == 611)\n"
     "                    position = Item.ItemPosition.LeftHand;\n"),
])

# Blade Tempest (Pirate, sort 61 « Dashdeadmark ») : ruée vers la cible (20 pas au plus, arrêtée par un obstacle),
# frappe tout ce qui est sur le chemin et termine au bout. Même fonctionnement que dans CSV3 (MoveLine).
patch("States/Magics/MagicProcessing.cs", [
    ("                    case MagicSort.Line:\n",
     "                    case MagicSort.Dashdeadmark:\n                    case MagicSort.Line:\n"),
    ("            ScreenCalculations.DDALine(pos.X, pos.Y, m_targetPos.X, m_targetPos.Y, (int)magic.Range, ref setPoint);\n",
     "            bool dash = magic.Sort == MagicSort.Dashdeadmark;\n"
     "            if (dash)\n            {\n"
     "                ScreenCalculations.DDALineEx(pos.X, pos.Y, m_targetPos.X, m_targetPos.Y, ref setPoint);\n"
     "                int maxDash = Math.Min((int) Math.Max(magic.Distance, 1), Screen.VIEW_SIZE - 2);\n"
     "                if (setPoint.Count > maxDash)\n                    setPoint.RemoveRange(maxDash, setPoint.Count - maxDash);\n"
     "                int blocked = setPoint.FindIndex(p => !m_pOwner.Map.IsStandEnable(p.X, p.Y)\n"
     "                    || m_pOwner.Map[m_pOwner.MapX, m_pOwner.MapY].Elevation - m_pOwner.Map[p.X, p.Y].Elevation > 26);\n"
     "                if (blocked >= 0)\n                    setPoint.RemoveRange(blocked, setPoint.Count - blocked);\n"
     "                if (setPoint.Count > 0)\n                    m_targetPos = new Point(setPoint[^1].X, setPoint[^1].Y);\n"
     "            }\n            else\n"
     "            ScreenCalculations.DDALine(pos.X, pos.Y, m_targetPos.X, m_targetPos.Y, (int)magic.Range, ref setPoint);\n"),
    ("            await m_pOwner.BroadcastRoomMsgAsync(msg, true);\n\n            if (user?.CurrentEvent != null)\n                await user.CurrentEvent.OnAttackAsync(user);\n\n            await CheckCrimeAsync(targets.ToDictionary(x => x.Identity, x => x), magic);\n            await AwardExpAsync(0, battleExp, exp, magic);\n            return true;\n        }\n\n        private async Task<bool> ProcessAttackStatusAsync",
     "            await m_pOwner.BroadcastRoomMsgAsync(msg, true);\n\n"
     "            if (dash && setPoint.Count > 0)\n            {\n"
     "                if (user != null)\n                    await user.ProcessOnMoveAsync();\n"
     "                await m_pOwner.JumpPosAsync(setPoint[^1].X, setPoint[^1].Y);\n            }\n\n"
     "            if (user?.CurrentEvent != null)\n                await user.CurrentEvent.OnAttackAsync(user);\n\n            await CheckCrimeAsync(targets.ToDictionary(x => x.Identity, x => x), magic);\n            await AwardExpAsync(0, battleExp, exp, magic);\n            return true;\n        }\n\n        private async Task<bool> ProcessAttackStatusAsync",
     "            if (dash && setPoint.Count > 0)"),
])

# --- Compétences Pirate/Moine (ClassSkills.cs) : marques Black Spot, Kraken's Revenge, Gale Bomb (recul),
#     Eagle Eye rechargé, Adrenaline Rush, Windstorm et Triple Attack (coups en série) ---
patch("States/Magics/Magic.cs", [
    ("        public void SetDelay()\n",
     "        public void ResetDelay() => m_tDelay.Clear();\n\n        public void SetDelay()\n"),
])
patch("States/BattleSystem.cs", [
    ("                result = await CalcMagicAttackPowerAsync(attacker, target, adjustAtk);\n            }\n",
     "                result = await CalcMagicAttackPowerAsync(attacker, target, adjustAtk);\n            }\n"
     "            result.Item1 = await Magics.ClassSkills.AdjustDamageAsync(magic, attacker, target, result.Item1);\n"),
])
patch("States/Monster.cs", [
    ("        public override async Task<bool> BeAttackAsync(BattleSystem.MagicType magic, Role attacker, int nPower, bool bReflectEnable)\n        {\n            if (!IsAlive)\n                return false;\n",
     "        public override async Task<bool> BeAttackAsync(BattleSystem.MagicType magic, Role attacker, int nPower, bool bReflectEnable)\n        {\n            if (!IsAlive)\n                return false;\n\n"
     "            await Magics.ClassSkills.OnDamageAsync(attacker, this);\n"),
])
patch("States/Character.cs", [
    ("            bool bReflectEnable)\n        {\n            if (attacker == null)\n                return false;\n",
     "            bool bReflectEnable)\n        {\n            if (attacker == null)\n                return false;\n\n"
     "            await Magics.ClassSkills.OnDamageAsync(attacker, this);\n"),
])
patch("States/Magics/MagicProcessing.cs", [
    ("            msg.Append(targetRole.Identity, power, true);\n            await m_pOwner.BroadcastRoomMsgAsync(msg, true);\n",
     "            msg.Append(targetRole.Identity, power, true);\n            await m_pOwner.BroadcastRoomMsgAsync(msg, true);\n"
     "            if (magic.Type == ClassSkills.EAGLE_EYE)\n                ClassSkills.OnEagleEye(m_pOwner, targetRole);\n"),
    ("                    case MagicSort.Dashdeadmark:\n",
     "                    case (MagicSort) 60:\n                    case (MagicSort) 62:\n                        return await ProcessGaleBombAsync(magic);\n                    case MagicSort.Dashdeadmark:\n"),
    ("        private async Task<bool> ProcessAttackStatusAsync(Magic magic)\n",
     """        // Gale Bomb (sort 60) : 3 cibles à 5 pas, dégâts et recul de 6 pas ; Kraken's Revenge (sort 62) : marque 3-5 cibles.
        private async Task<bool> ProcessGaleBombAsync(Magic magic)
        {
            if (magic == null || m_pOwner == null)
                return false;

            bool kraken = magic.Type == ClassSkills.KRAKEN;
            var collected = CollectTargetBomb(0, (int) magic.Range);
            var targets = collected.Roles.Where(r => r.IsAlive)
                .OrderBy(r => r.GetDistance(collected.Center.X, collected.Center.Y))
                .Take(kraken ? 3 + magic.Level / 2 : 3).ToList();

            MsgMagicEffect msg = new MsgMagicEffect
            {
                AttackerIdentity = m_pOwner.Identity,
                MapX = (ushort) collected.Center.X,
                MapY = (ushort) collected.Center.Y,
                MagicIdentity = magic.Type,
                MagicLevel = magic.Level
            };
            Character user = m_pOwner as Character;
            long exp = 0, battleExp = 0;
            var pushes = new List<(Role Target, Point To)>();
            foreach (var target in targets)
            {
                if (kraken)
                {
                    await ClassSkills.MarkAsync(target, 8 + magic.Level);
                    msg.Append(target.Identity, 0, true);
                    continue;
                }

                var atk = await m_pOwner.BattleSystem.CalcPowerAsync(HitByMagic(magic), m_pOwner, target, magic.Power);
                msg.Append(target.Identity, atk.Damage, true);
                if (await target.CheckScapegoatAsync(m_pOwner))
                    continue;

                int lifeLost = (int) Math.Min(atk.Damage, target.Life);
                await target.BeAttackAsync(HitByMagic(magic), m_pOwner, atk.Damage, true);
                if (user != null && target is Monster)
                {
                    exp += lifeLost;
                    battleExp += user.AdjustExperience(target, lifeLost, false);
                }
                if (!target.IsAlive)
                {
                    await m_pOwner.KillAsync(target, GetDieMode());
                    continue;
                }
                if (target is Monster mob && mob.IsGuard())
                    continue;

                // Recul : 6 pas dans le prolongement lanceur → cible, arrêté par le premier obstacle.
                int dx = target.MapX - m_pOwner.MapX, dy = target.MapY - m_pOwner.MapY;
                if (dx == 0 && dy == 0)
                    dx = 1;
                var line = new List<Point>();
                ScreenCalculations.DDALine(target.MapX, target.MapY, target.MapX + dx, target.MapY + dy, 6, ref line);
                Point end = default;
                bool moved = false;
                foreach (var p in line)
                {
                    if (!m_pOwner.Map.IsStandEnable(p.X, p.Y))
                        break;
                    end = p;
                    moved = true;
                }
                if (moved)
                    pushes.Add((target, end));
            }

            await m_pOwner.BroadcastRoomMsgAsync(msg, true);
            foreach (var (target, to) in pushes)
                await target.JumpPosAsync(to.X, to.Y, true);

            await CheckCrimeAsync(targets.ToDictionary(x => x.Identity, x => x), magic);
            await AwardExpAsync(0, battleExp, exp, magic);
            return true;
        }

        private async Task<bool> ProcessAttackStatusAsync(Magic magic)
"""),
])
# Passifs appris aussi : Windstorm, Black Spot, Adrenaline Rush (Pirate), Triple Attack (Moine) ; Kraken's Revenge au 70.
patch("States/Character.cs", [
    ("        private static readonly (ushort Type, int Level)[] s_monkMagics = { (10381, 1), (10415, 15), (10405, 90) };\n",
     "        private static readonly (ushort Type, int Level)[] s_monkMagics = { (10381, 1), (10490, 5), (10415, 15), (10405, 90) };\n",
     "(10390, 15), (10395, 20)"),
    ("        private static readonly (ushort Type, int Level)[] s_pirateMagics = { (11110, 1), (11050, 3), (11070, 20), (11030, 40), (11040, 40), (11060, 40), (11100, 70) };\n",
     "        private static readonly (ushort Type, int Level)[] s_pirateMagics = { (11110, 1), (11050, 3), (11140, 5), (11070, 20), (11030, 40), (11040, 40), (11060, 40), (11120, 40), (11130, 40), (11100, 70) };\n"),
])

# Moine : Serenity (46), Tranquility (47), Compassion (50) retirent les mauvais états ; auras (51) ; Oblivion (53).
patch("States/Magics/MagicProcessing.cs", [
    ("                    case (MagicSort) 60:\n",
     "                    case (MagicSort) 46:\n                    case (MagicSort) 47:\n                    case (MagicSort) 50:\n"
     "                    case (MagicSort) 51:\n                    case (MagicSort) 53:\n                        return await ProcessMonkSupportAsync(magic);\n"
     "                    case (MagicSort) 60:\n"),
    ("        // Gale Bomb (sort 60)",
     """        private static readonly int[] s_badStatus = { StatusSet.POISONED, StatusSet.FREEZE, StatusSet.DAZED, StatusSet.HUGE_DAZED,
            StatusSet.ICE_BLOCK, StatusSet.CONFUSED, StatusSet.POISON_STAR, StatusSet.TOXIC_FOG };

        private async Task<bool> ProcessMonkSupportAsync(Magic magic)
        {
            if (magic == null || m_pOwner is not Character monk)
                return false;

            var affected = new List<Role>();
            switch ((int) magic.Sort)
            {
                case 46: affected.Add(monk); break;
                case 47:
                    var role = m_idTarget != 0 ? m_pOwner.Map.QueryAroundRole(m_pOwner, m_idTarget) : null;
                    affected.Add(role is Character ? role : monk);
                    break;
                case 50:
                    affected.Add(monk);
                    if (monk.Team != null)
                        affected.AddRange(monk.Team.Members.Where(m => m.Identity != monk.Identity && m.MapIdentity == monk.MapIdentity
                                                                      && m.GetDistance(monk) <= Math.Max(1, (int) magic.Range)));
                    break;
                case 51:
                    bool on = ClassSkills.ToggleAura(monk, magic);
                    await monk.SendAsync(on ? $"{magic.Name} : activée." : $"{magic.Name} : désactivée.");
                    break;
                case 53:
                    ClassSkills.StartOblivion(monk);
                    break;
            }
            foreach (var target in affected)
                foreach (int st in s_badStatus)
                    if (target.QueryStatus(st) != null)
                        await target.DetachStatusAsync(st);

            MsgMagicEffect msg = new MsgMagicEffect
            {
                AttackerIdentity = m_pOwner.Identity,
                MapX = m_pOwner.MapX,
                MapY = m_pOwner.MapY,
                MagicIdentity = magic.Type,
                MagicLevel = magic.Level
            };
            foreach (var target in affected)
                msg.Append(target.Identity, 0, false);
            await m_pOwner.BroadcastRoomMsgAsync(msg, true);
            await AwardExpAsync(0, 0, AWARDEXP_BY_TIMES, magic);
            return true;
        }

        // Gale Bomb (sort 60)""", "ClassSkills.StartOblivionAsync(monk);"),
])
# Compétences du Moine apprises par niveau (en plus des précédentes).
patch("States/Character.cs", [
    ("        private static readonly (ushort Type, int Level)[] s_monkMagics = { (10381, 1), (10490, 5), (10415, 15), (10405, 90) };\n",
     "        private static readonly (ushort Type, int Level)[] s_monkMagics = { (10381, 1), (10490, 5), (10415, 15), (10390, 15), (10395, 20), (10410, 20), (10400, 40), (10425, 70), (10405, 90), (10430, 100) };\n"),
])
# Oblivion : décompte des monstres tués (ClassSkills.OnKillAsync).
patch("States/Character.cs", [
    ("        public override async Task KillAsync(Role target, uint dieWay)\n        {\n",
     "        public override async Task KillAsync(Role target, uint dieWay)\n        {\n            if (target is Monster)\n                await Magics.ClassSkills.OnKillAsync(this);\n"),
])
# Classement des fleurs (MsgRank RequestRank) : non géré par Comet ; la fenêtre « Fleurs » du client web le demande.
patch("Packets/MsgRank.cs", [
    ("                case RequestType.QueryInfo:\n",
     """                case RequestType.RequestRank:
                {
                    if (RankMode != RankType.Flower || Subtype > 3)
                        return;
                    var ranking = await FlowerManager.GetFlowerRankingAsync((MsgFlower.FlowerType) Subtype, 0, 50);
                    var reply = new MsgRank { Mode = RequestType.QueryInfo, RankMode = RankType.Flower, Subtype = Subtype };
                    foreach (var row in ranking)
                        reply.Infos.Add(new QueryStruct { Type = Subtype, Amount = row.Value, Identity = row.Identity, Name = row.Name });
                    await user.SendAsync(reply);
                    break;
                }

                case RequestType.QueryInfo:
"""),
])
# Objets au sol : réservés au tueur (et à son équipe) 60 s, disparaissent au bout de 90 s.
patch("States/Items/MapItem.cs", [
    ("        private const int _DISAPPEAR_TIME = 60;", "        private const int _DISAPPEAR_TIME = 90;"),
    ("        private const int _MAPITEM_MONSTER_ALIVESECS = 60;", "        private const int _MAPITEM_MONSTER_ALIVESECS = 90;"),
    ("        private const int _MAPITEM_PRIV_SECS = 30;", "        private const int _MAPITEM_PRIV_SECS = 60;"),
])
# Cyclone : vitesse d'attaque accrue (le calcul n'existait que dans les compilations DEBUG de Comet).
patch("States/Character.cs", [
    ("""#if DEBUG
            if (QueryStatus(StatusSet.CYCLONE) != null)
            {
                nRate = Calculations.CutTrail(0,
                    Calculations.AdjustData(nRate, QueryStatus(StatusSet.CYCLONE).Power));
                if (IsPm())
                    await SendAsync($"attack speed+: {nRate}");
            }
#endif
""", """            if (QueryStatus(StatusSet.CYCLONE) != null)
                nRate = Calculations.CutTrail(0, Calculations.AdjustData(nRate, QueryStatus(StatusSet.CYCLONE).Power));
"""),
])
# Whirlwind Kick (Moine) : cibles projetées en l'air, immobiles et sans attaque le temps de retomber.
patch("States/Magics/MagicProcessing.cs", [
    ("""                    int lifeLost = (int) Math.Min(atkResult.Damage, target.Life);

                    await target.BeAttackAsync(HitByMagic(magic), m_pOwner, atkResult.Damage, true);
""", """                    int lifeLost = (int) Math.Min(atkResult.Damage, target.Life);

                    await target.BeAttackAsync(HitByMagic(magic), m_pOwner, atkResult.Damage, true);
                    ClassSkills.OnMagicHit(m_pOwner, target, magic);
"""),
])
patch("States/Monster.cs", [
    ("""            switch (m_stage)
            {
                case AiStage.Escape:
                    await EscapeAsync();""", """            if (Magics.ClassSkills.IsStunned(this))
                return;

            switch (m_stage)
            {
                case AiStage.Escape:
                    await EscapeAsync();"""),
])
# Taux d'expérience des compétences et des maîtrises d'armes (rates.conf : XP_COMPETENCES, XP_ARMES).
patch("States/Magics/MagicProcessing.cs", [
    ("            pMagic ??= QueryMagic;\n",
     "            pMagic ??= QueryMagic;\n            nExp = (long) (nExp * Rates.Get(\"XP_COMPETENCES\"));\n"),
])
patch("States/Character.cs", [
    ("            nExp = (int)(nExp * (1 + VioletGemBonus / 100d));\n",
     "            nExp = (int)(nExp * (1 + VioletGemBonus / 100d) * Rates.Get(\"XP_ARMES\"));\n"),
])
# Talismans du client récent (éventail, tour, cravache, qualité normale) parmi les butins rares des monstres
# (rates.conf : TALISMANS ; les gemmes Tonnerre et Gloire tombent déjà avec les gemmes normales).
patch("States/Monster.cs", [
    ("""            else if (await Kernel.ChanceCalcAsync(43, 3500000)) // Bomb Scroll
            {
                await DropItemAsync(1060100, user);
            }
""", """            else if (await Kernel.ChanceCalcAsync(43, 3500000)) // Bomb Scroll
            {
                await DropItemAsync(1060100, user);
            }
            else if (await Kernel.ChanceCalcAsync(Rates.Scale(100, "TALISMANS"), 4_000_000)) // éventail, tour, cravache
            {
                uint[] talismans = { 201003, 202003, 203003 };
                await DropItemAsync(talismans[await Kernel.NextAsync(talismans.Length) % talismans.Length], user);
            }
"""),
])
# Bénédiction : plus offerte à la création du personnage (seule la Praying Stone la donne) ; les points d'entraînement
# en ligne du joueur béni (toutes les 10 min) donnent directement l'expérience au lieu de s'accumuler sans fenêtre pour la réclamer.
patch("Packets/MsgRegister.cs", [
    ("                HeavenBlessing = DateTime.Now.AddDays(30),\n", "                HeavenBlessing = null,\n"),
])
patch("States/Character.cs", [
    ("""                    if (m_blessPoints >= 10)
                    {
                        GodTimeExp += 60;
""", """                    if (m_blessPoints >= 10)
                    {
                        await AwardExperienceAsync(CalculateExpBall(60), true);
                        await SendAsync("Bénédiction : tu reçois de l'expérience d'entraînement en ligne.");
"""),
])
patch("Program.cs", [
    ("                                HeavenBlessing = DateTime.Now.AddDays(30),\n", "                                HeavenBlessing = null,\n"),
])
# Sacs de CPs : au lieu des 3 petits sacs d'origine (1, 3 ou 6 CPs), 10 paliers de 10 à 10 000 CPs (729000-729009),
# du sac au cadeau puis au coffre ; même fréquence (≈ 1 monstre sur 330, taux SACS_CPS), les gros paliers très rares
# (5 000 CPs ≈ 1 sur 1 million de monstres, 10 000 CPs ≈ 1 sur 3 millions).
patch("States/Monster.cs", [
    ("""                uint cpsBagType = (uint)await Kernel.NextAsync(729910, 729912);
""", """                int[] weights = { 4000, 2500, 1500, 900, 500, 300, 150, 60, 3, 1 };
                int roll = await Kernel.NextAsync(weights.Sum()), tier = 0;
                while (tier < weights.Length - 1 && roll >= weights[tier]) roll -= weights[tier++];
                uint cpsBagType = (uint) (729000 + tier);
"""),
])
# Durée des effets (potions, sorts) envoyée au client web pour l'afficher à côté des bonus : MsgUserAttrib de type 240,
# valeur = (statut << 32) | secondes. Ignoré par les clients d'origine.
patch("States/BaseEntities/Role.cs", [
    ("""        public virtual async Task<bool> AttachStatusAsync(Role pSender, int nStatus, int nPower, int nSecs, int nTimes, byte pLevel, bool save = false)
        {
            if (Map == null)
                return false;
""", """        public virtual async Task<bool> AttachStatusAsync(Role pSender, int nStatus, int nPower, int nSecs, int nTimes, byte pLevel, bool save = false)
        {
            if (Map == null)
                return false;

            if (this is Character statusUser && nSecs > 0)
                await statusUser.SendAsync(new MsgUserAttrib(Identity, (ClientUpdateType) 240, ((ulong) nStatus << 32) | (uint) (nSecs * Math.Max(1, nTimes))));
"""),
])
# Amélioration de niveau : avec une DragonBall (bouton « Niveau (DB) », Argument = 1, ou faute de Météore) la réussite est
# garantie et l'objet n'est jamais abîmé ; seul le Météore garde la chance d'échec.
patch("Packets/MsgItem.cs", [
    ("""                        if (!await user.UserPackage.SpendMeteorsAsync(1))
                        {
                            await user.SendAsync(string.Format(Language.StrItemErrNotEnoughMeteors, 1));
                            return;
                        }
""", """                        bool useDragonBall = Argument == 1 || !await user.UserPackage.SpendMeteorsAsync(1);
                        if (useDragonBall)
                        {
                            if (!await user.UserPackage.SpendDragonBallsAsync(1, item.IsBound))
                            {
                                await user.SendAsync(string.Format(Language.StrItemErrNotEnoughMeteors, 1));
                                return;
                            }
                            nChance = 100.00;
                        }
"""),
])
# Commande MJ /resetstats (panneau admin) : rend tous les points de caractéristiques à répartir (base 0 partout).
patch("Packets/MsgTalk.cs", [
    ("""                case "/clearinventory":
                    {""", """                case "/resetstats":
                    {
                        int total = user.Strength + user.Agility + user.Vitality + user.Spirit + user.AttributePoints;
                        await user.SetAttributesAsync(ClientUpdateType.Strength, 0);
                        await user.SetAttributesAsync(ClientUpdateType.Agility, 0);
                        await user.SetAttributesAsync(ClientUpdateType.Vitality, 0);
                        await user.SetAttributesAsync(ClientUpdateType.Spirit, 0);
                        await user.SetAttributesAsync(ClientUpdateType.Atributes, (ulong) total);
                        await user.SetAttributesAsync(ClientUpdateType.Hitpoints, user.MaxLife);
                        await user.SetAttributesAsync(ClientUpdateType.Mana, user.MaxMana);
                        await user.SendAsync($"Caractéristiques remises à zéro : {total} points à répartir.");
                        return true;
                    }

                case "/clearinventory":
                    {""", 'case "/resetstats":'),
])

# Ambidextrie : katana (601) et chapelet (610) dans la main gauche quand la main droite tient le même type ;
# Trojan (1x) et Moine (6x) ne tiennent une arme dans la main gauche qu'après leur première promotion (niveau 15).
patch("States/Items/UserPackage.cs", [
    ("                if (item.GetItemSubType() == 612 && this[Item.ItemPosition.RightHand]?.GetItemSubType() == 611)\n"
     "                    position = Item.ItemPosition.LeftHand;\n",
     "                if (item.GetItemSubType() == 612 && this[Item.ItemPosition.RightHand]?.GetItemSubType() == 611)\n"
     "                    position = Item.ItemPosition.LeftHand;\n"
     "                if (item.IsWeaponProBased() && this[Item.ItemPosition.LeftHand] == null\n"
     "                    && this[Item.ItemPosition.RightHand]?.GetItemSubType() == item.GetItemSubType())\n"
     "                    position = Item.ItemPosition.LeftHand;\n"),
    ("            switch (position)\n            {\n                case Item.ItemPosition.RightHand:\n                    if (!item.IsHoldEnable())\n",
     "            if (position == Item.ItemPosition.LeftHand && !item.IsShield() && !item.IsArrowSort()\n"
     "                && (m_user.ProfessionSort == 1 || m_user.ProfessionSort == 6) && m_user.ProfessionLevel < 1 && m_user.Metempsychosis == 0)\n"
     "            {\n                await m_user.SendAsync(\"Ambidextrie : disponible après ta première promotion (niveau 15).\");\n                return false;\n            }\n\n"
     "            switch (position)\n            {\n                case Item.ItemPosition.RightHand:\n                    if (!item.IsHoldEnable())\n"),
])

# Objets sans empilement (accumulate_limit 0 dans cq_itemtype, cas de tous nos objets) mais accumulate_num = 1
# (valeur par défaut de la colonne) : AddItemAsync recréait sans fin un « reste » de pile → personnage figé
# (ex. remplacer l'arme de la main gauche, déséquiper). On ne découpe que les objets réellement empilables.
patch("States/Items/UserPackage.cs", [
    ("            if (item.AccumulateNum > item.MaxAccumulateNum)\n",
     "            if (item.MaxAccumulateNum > 1 && item.AccumulateNum > item.MaxAccumulateNum)\n"),
])

# --- Lot H (01/12) ----------------------------------------------------------------------------------------------
# Moine : Oblivion avec minuterie, orbes et récupération d'endurance ; auras signalées au client web (effet permanent).
patch("States/Magics/MagicProcessing.cs", [
    ("                    ClassSkills.StartOblivion(monk);\n",
     "                    await ClassSkills.StartOblivionAsync(monk);\n"),
    ("                    bool on = ClassSkills.ToggleAura(monk, magic);\n",
     "                    bool on = ClassSkills.ToggleAura(monk, magic);\n"
     "                    await ClassSkills.SendClientInfoAsync(monk, 2, on ? magic.Type : 0u);\n"),
])
patch("States/Character.cs", [
    ("                    QueueAction(() => AddAttributesAsync(ClientUpdateType.Stamina, energyAmount));\n",
     "                    energyAmount = (byte) Math.Min(255, energyAmount + Magics.ClassSkills.StaminaBonus(this));\n"
     "                    QueueAction(() => AddAttributesAsync(ClientUpdateType.Stamina, energyAmount));\n"),
    ("                if (m_xpPoints.ToNextTime())\n                {\n                    await ProcXpValAsync();\n",
     "                await Magics.ClassSkills.OnTimerAsync(this);\n\n"
     "                if (m_xpPoints.ToNextTime())\n                {\n                    await ProcXpValAsync();\n"),
])
# Pirate : Cannon Barrage et Blackbeard's Rage, une fois lancés avec l'XP pleine, se relancent sans XP ni coût
# pendant 30 s (+5 s par niveau).
patch("States/Magics/MagicProcessing.cs", [
    ("                IStatus pStatus = m_pOwner.QueryStatus(StatusSet.START_XP);\n"
     "                if (pStatus == null && magic.Status != StatusSet.VORTEX)\n                    return (false, x, y);\n",
     "                IStatus pStatus = m_pOwner.QueryStatus(StatusSet.START_XP);\n"
     "                if (pStatus == null && magic.Status != StatusSet.VORTEX && !ClassSkills.InXpWindow(m_pOwner, magic.Type))\n"
     "                    return (false, x, y);\n"),
    ("                if (magic.Status == StatusSet.VORTEX && m_pOwner.QueryStatus(StatusSet.VORTEX) != null)\n                {\n\n                }\n",
     "                if (magic.Status == StatusSet.VORTEX && m_pOwner.QueryStatus(StatusSet.VORTEX) != null\n"
     "                    || ClassSkills.InXpWindow(m_pOwner, magic.Type))\n                {\n\n                }\n"),
    ("                    await user.DetachStatusAsync(StatusSet.START_XP);\n                    await user.ClsXpValAsync();\n",
     "                    await user.DetachStatusAsync(StatusSet.START_XP);\n                    await user.ClsXpValAsync();\n"
     "                    if (ClassSkills.IsRepeatableXp(magic.Type))\n                        await ClassSkills.OpenXpWindowAsync(user, magic);\n"),
])
# Sorts en ligne : toutes les cibles d'une case ; Blade Tempest (ruée) touche aussi les cases voisines de son trajet
# (3 cases de large) et une case au-delà du point d'arrivée.
patch("States/Magics/MagicProcessing.cs", [
    ("            Tile userTile = m_pOwner.Map[m_pOwner.MapX, m_pOwner.MapY];\n            foreach (var point in setPoint)\n            {\n",
     "            Tile userTile = m_pOwner.Map[m_pOwner.MapX, m_pOwner.MapY];\n"
     "            var hitPoints = new List<Point>(setPoint);\n"
     "            if (dash && setPoint.Count > 0)\n            {\n"
     "                var seen = new HashSet<Point>(setPoint);\n"
     "                Point last = setPoint[^1];\n"
     "                var ext = new Point(last.X + Math.Sign(last.X - pos.X), last.Y + Math.Sign(last.Y - pos.Y));\n"
     "                foreach (var p in setPoint.Append(ext).ToList())\n"
     "                    for (int ox = -1; ox <= 1; ox++)\n                        for (int oy = -1; oy <= 1; oy++)\n"
     "                        {\n                            var q = new Point(p.X + ox, p.Y + oy);\n"
     "                            if (q != pos && seen.Add(q))\n                                hitPoints.Add(q);\n                        }\n"
     "            }\n"
     "            var hitIds = new HashSet<uint>();\n"
     "            foreach (var point in hitPoints)\n            {\n"
     "                if (point.X < 0 || point.Y < 0 || point.X >= m_pOwner.Map.Width || point.Y >= m_pOwner.Map.Height)\n                    continue;\n"),
    ("                Role target = allTargets.FirstOrDefault(x => x.MapX == point.X && x.MapY == point.Y);\n"
     "                if (target == null || target.Identity == m_pOwner.Identity)\n                    continue;\n",
     "                Role target = allTargets.FirstOrDefault(x => x.MapX == point.X && x.MapY == point.Y && !hitIds.Contains(x.Identity));\n"
     "                if (target == null || target.Identity == m_pOwner.Identity || !hitIds.Add(target.Identity))\n                    continue;\n"),
])
# Taille de pile envoyée au client web (octets 48-49 de MsgItemInfo, inutilisés) pour les objets empilables.
patch("Packets/MsgItemInfo.cs", [
    ("            Itemtype = item.Type;\n            Amount = item.Durability;\n",
     "            Itemtype = item.Type;\n            StackAmount = (ushort) (item.IsCountable() ? System.Math.Min(item.AccumulateNum, ushort.MaxValue) : 0);\n"
     "            Amount = item.Durability;\n"),
    ("            writer.Write(CompositionProgress); // 44\n            writer.BaseStream.Seek(2, SeekOrigin.Current);\n",
     "            writer.Write(CompositionProgress); // 44\n            writer.Write(StackAmount); // 48\n"),
    ("        public override byte[] Encode()\n",
     "        public ushort StackAmount { get; set; }\n\n        public override byte[] Encode()\n"),
])
# Usure de l'équipement : chaque coup reçu ou donné n'abîme plus l'équipement à coup sûr, mais avec 15 % de chances
# (× USURE dans rates.conf) — l'usure était beaucoup trop rapide.
patch("States/Character.cs", [
    ("        public async Task<bool> DecEquipmentDurabilityAsync(bool bAttack, int hitByMagic, ushort useItemNum)\n        {\n",
     "        public async Task<bool> DecEquipmentDurabilityAsync(bool bAttack, int hitByMagic, ushort useItemNum)\n        {\n"
     "            if (!await Kernel.ChanceCalcAsync(Math.Clamp(15d * Rates.Get(\"USURE\"), 0d, 100d)))\n                return true;\n"),
])
# Menu rapide « Trous » (Options) : /trou <emplacement> perce le prochain trou de l'objet équipé.
# Arme : 1 puis 5 DragonBalls (comme ArtisanOu). Autres équipements : 1 Tough Drill (ou 12 DragonBalls) pour le
# premier trou, 7 Star Drills (ou 25 DragonBalls) pour le second.
patch("Packets/MsgTalk.cs", [
    ("""                case "/clearinventory":
                    {
                        await user.UserPackage.ClearInventoryAsync();""", """                case "/trou":
                    {
                        if (!int.TryParse(param, out int slot))
                            return true;
                        var pos = (Comet.Game.States.Items.Item.ItemPosition) slot;
                        Comet.Game.States.Items.Item it = user.UserPackage[pos];
                        if (it == null || !it.IsEquipment())
                        {
                            await user.SendAsync("Aucun équipement à cet emplacement.");
                            return true;
                        }
                        int which = it.SocketOne == Comet.Game.States.Items.Item.SocketGem.NoSocket ? 1 : it.SocketTwo == Comet.Game.States.Items.Item.SocketGem.NoSocket ? 2 : 0;
                        if (which == 0)
                        {
                            await user.SendAsync($"{it.Itemtype.Name} a déjà deux trous.");
                            return true;
                        }
                        bool weapon = it.IsWeapon();
                        uint drill = which == 1 ? 1200005u : 1200006u;
                        int drills = which == 1 ? 1 : 7, dbs = weapon ? (which == 1 ? 1 : 5) : (which == 1 ? 12 : 25);
                        bool paid = false;
                        if (!weapon && user.UserPackage.MultiCheckItem(drill, drill, drills))
                            paid = await user.UserPackage.MultiSpendItemAsync(drill, drill, drills);
                        else if (user.UserPackage.MultiCheckItem(1088000, 1088000, dbs))
                            paid = await user.UserPackage.MultiSpendItemAsync(1088000, 1088000, dbs);
                        if (!paid)
                        {
                            await user.SendAsync($"Trou n°{which} : il faut {dbs} DragonBall{(dbs > 1 ? "s" : "")}"
                                + (weapon ? "." : $" ou {drills} {(which == 1 ? "Tough Drill" : "Star Drills")}."));
                            return true;
                        }
                        if (which == 1) it.SocketOne = Comet.Game.States.Items.Item.SocketGem.EmptySocket; else it.SocketTwo = Comet.Game.States.Items.Item.SocketGem.EmptySocket;
                        await it.SaveAsync();
                        await user.SendAsync(new MsgItemInfo(it, MsgItemInfo.ItemMode.Update));
                        await user.SendAsync($"{it.Itemtype.Name} : trou n°{which} percé.");
                        return true;
                    }

                case "/clearinventory":
                    {
                        await user.UserPackage.ClearInventoryAsync();"""),
])

# --- Lot I (02/12) ----------------------------------------------------------------------------------------------
# Délai minimal entre deux sorts : 1 s − 0,1 s par niveau était bien plus lent que le jeu d'origine (les éclairs
# s'enchaînent). 0,8 s − 0,1 s par niveau, 0,3 s au minimum. Le client web met en file le sort suivant au lieu de
# l'envoyer trop tôt (sinon le serveur l'ignorait, ou annulait l'incantation en cours).
patch("States/Magics/MagicProcessing.cs", [
    ("            int delay = m_pOwner.Map.IsTrainingMap()\n                ? MAGIC_DELAY\n"
     "                : MAGIC_DELAY - magic.Level * MAGIC_DECDELAY_PER_LEVEL;\n",
     "            int delay = m_pOwner.Map.IsTrainingMap()\n                ? MAGIC_DELAY\n"
     "                : Math.Max(300, 800 - magic.Level * MAGIC_DECDELAY_PER_LEVEL);\n"),
])
# Les Taoïstes ne sont pas ambidextres : rien dans la main gauche.
patch("States/Items/UserPackage.cs", [
    ("            if (position == Item.ItemPosition.LeftHand && !item.IsShield() && !item.IsArrowSort()\n",
     "            if (position == Item.ItemPosition.LeftHand && m_user.ProfessionSort >= 10)\n"
     "            {\n                await m_user.SendAsync(\"Les Taoïstes ne peuvent rien tenir dans la main gauche.\");\n                return false;\n            }\n\n"
     "            if (position == Item.ItemPosition.LeftHand && !item.IsShield() && !item.IsArrowSort()\n"),
])
# Empilement : un objet neuf a accumulate_num = 0 (= 1 exemplaire) et l'objet ajouté était déjà dans l'inventaire
# (AwardItemAsync) : il se « combinait » avec lui-même. Les sacs de CPs ne s'empilaient donc jamais.
patch("States/Items/UserPackage.cs", [
    ("            item.PlayerIdentity = m_user.Identity;\n            item.Position = Item.ItemPosition.Inventory;\n\n            if (item.IsCountable())\n",
     "            item.PlayerIdentity = m_user.Identity;\n            item.Position = Item.ItemPosition.Inventory;\n"
     "            if (item.IsCountable() && item.AccumulateNum == 0)\n                item.AccumulateNum = 1;\n\n"
     "            if (item.IsCountable())\n"),
    ("            return m_dicInventory.Values.FirstOrDefault(x => x.Type == item.Type\n"
     "                                                             && x.AccumulateNum < x.MaxAccumulateNum\n",
     "            return m_dicInventory.Values.FirstOrDefault(x => x.Type == item.Type\n"
     "                                                             && x.Identity != item.Identity\n"
     "                                                             && x.AccumulateNum < x.MaxAccumulateNum\n"),
])
# Piles : les fonctions « Multi » (vérifier, prendre, dépenser N objets) comptaient une pile comme un seul objet et
# supprimaient la pile entière (ouvrir un sac de CPs d'une pile de 3 en consommait 3).
patch("States/Items/UserPackage.cs", [
    ("            foreach (var item in items)\n            {\n                if (dontAllowBound && item.IsBound && (item.Itemtype.Monopoly & 1) == 0)\n                    continue;\n\n"
     "                nNum--;\n                await RemoveFromInventoryAsync(item, RemovalType.Delete);\n            }\n",
     "            foreach (var item in items)\n            {\n                if (dontAllowBound && item.IsBound && (item.Itemtype.Monopoly & 1) == 0)\n                    continue;\n                if (nNum <= 0)\n                    break;\n\n"
     "                int have = item.IsCountable() ? Math.Max(1, (int) item.AccumulateNum) : 1;\n"
     "                if (have > nNum)\n                {\n                    item.AccumulateNum = (uint) (have - nNum);\n                    nNum = 0;\n"
     "                    await item.SaveAsync();\n                    await m_user.SendAsync(new MsgItemInfo(item, MsgItemInfo.ItemMode.Update));\n                    break;\n                }\n"
     "                nNum -= have;\n                await RemoveFromInventoryAsync(item, RemovalType.Delete);\n            }\n"),
    ("                pItems.Add(item);\n                nAmount += 1;\n",
     "                pItems.Add(item);\n                nAmount += item.IsCountable() ? Math.Max(1, (int) item.AccumulateNum) : 1;\n"),
    ("                if (disallowBound && item.IsBound && (item.Itemtype.Monopoly & 1) == 0)\n                    continue;\n\n"
     "                nAmount += 1;\n                if (nAmount >= nNum)\n",
     "                if (disallowBound && item.IsBound && (item.Itemtype.Monopoly & 1) == 0)\n                    continue;\n\n"
     "                nAmount += item.IsCountable() ? Math.Max(1, (int) item.AccumulateNum) : 1;\n                if (nAmount >= nNum)\n"),
])
# Objets « monopole » (packs débutant…) : invendables (on pouvait les vendre au marchand). Ils restent jetables
# nulle part et rangeables au magasinier.
patch("Packets/MsgItem.cs", [
    ("                        if (item.IsLocked())\n                            return;\n\n                        int price = item.GetSellPrice();\n",
     "                        if (item.IsLocked())\n                            return;\n\n"
     "                        if (item.IsMonopoly() || (item.Itemtype.Monopoly & Item.ITEM_SELL_DISABLE_MASK) != 0)\n                        {\n"
     "                            await user.SendAsync($\"{item.Name} ne peut pas être vendu (tu peux le ranger au magasinier).\");\n                            return;\n                        }\n\n"
     "                        int price = item.GetSellPrice();\n"),
])
# Sash (S, M, L) : 3, 6 ou 12 places (au lieu de 40 comme un entrepôt).
patch("Packets/MsgPackage.cs", [
    ("                if (user.UserPackage.StorageSize(Identity, Mode) >= 40) // all warehouses 40 blocks\n",
     "                int capacity = Mode != StorageType.Chest ? 40 : storageItem?.Type switch { 1100003 => 3, 1100006 => 6, 1100009 => 12, _ => 40 };\n"
     "                if (user.UserPackage.StorageSize(Identity, Mode) >= capacity) // all warehouses 40 blocks\n"),
])
# Cyclone / Superman : chaque monstre tué rallonge l'effet (plafond 30 s restantes) ; le client web reçoit la nouvelle
# durée pour sa jauge XP.
patch("States/Character.cs", [
    ("                    status?.IncTime(700, 30000);\n",
     "                    status?.IncTime(1000, 30000);\n"
     "                    if (status != null)\n"
     "                        await SendAsync(new MsgUserAttrib(Identity, (ClientUpdateType) 240, ((ulong) status.Identity << 32) | (uint) Math.Max(1, status.RemainingTime)));\n"),
])
# Objet lié (acheté en CPs liés, reçu d'un pack…) : le jeter le détruisait sans prévenir (gemmes « disparues »).
# On refuse avec un message ; un MJ peut toujours forcer.
patch("States/Character.cs", [
    ("            if ((item.CanBeDropped() || force) && item.IsDisappearWhenDropped())\n",
     "            if (!force && item.IsBound && !item.IsMonopoly())\n            {\n"
     "                await SendAsync($\"{item.Name} est lié à ton personnage : jeté au sol, il disparaîtrait. Range-le ou vends-le plutôt.\");\n"
     "                return false;\n            }\n\n"
     "            if ((item.CanBeDropped() || force) && item.IsDisappearWhenDropped())\n"),
])

# --- Lot J (04/12) ---
# PV / PM maximum : le client web ne les calcule pas lui-même (il les devinait d'après les valeurs vues) ; le serveur
# les renvoie dès qu'ils changent (montée de niveau, points d'Esprit, équipement, promotion…).
patch("States/Character.cs", [
    ("        public override async Task OnTimerAsync()\n        {\n            if (Connection != ConnectionStage.Ready)\n                return;\n\n            try\n            {\n",
     "        private uint m_sentMaxLife, m_sentMaxMana;\n\n"
     "        public override async Task OnTimerAsync()\n        {\n            if (Connection != ConnectionStage.Ready)\n                return;\n\n            try\n            {\n"
     "                if (MaxLife != m_sentMaxLife || MaxMana != m_sentMaxMana)\n                {\n"
     "                    m_sentMaxLife = MaxLife; m_sentMaxMana = MaxMana;\n"
     "                    var maxMsg = new MsgUserAttrib(Identity, ClientUpdateType.MaxHitpoints, MaxLife);\n"
     "                    maxMsg.Append(ClientUpdateType.MaxMana, MaxMana);\n"
     "                    await SendAsync(maxMsg);\n                }\n\n"),
])
# Main gauche : jamais d'arme à deux mains, et rien (sauf les flèches d'un arc) à côté d'une arme à deux mains ;
# équiper une arme à deux mains libère la main gauche (bouclier compris : arme retournée et bouclier mal tenu).
patch("States/Items/UserPackage.cs", [
    ("            if (position == Item.ItemPosition.LeftHand && m_user.ProfessionSort >= 10)\n",
     "            if (position == Item.ItemPosition.LeftHand && item.IsWeaponTwoHand() && !item.IsArrowSort())\n            {\n"
     "                await m_user.SendAsync(\"Une arme à deux mains se tient dans la main droite.\");\n                return false;\n            }\n\n"
     "            if (position == Item.ItemPosition.LeftHand && !item.IsArrowSort() && this[Item.ItemPosition.RightHand]?.IsWeaponTwoHand() == true)\n            {\n"
     "                await m_user.SendAsync(\"Avec une arme à deux mains, la main gauche doit rester libre.\");\n                return false;\n            }\n\n"
     "            if (position == Item.ItemPosition.LeftHand && m_user.ProfessionSort >= 10)\n"),
    ("                            if (this[Item.ItemPosition.LeftHand] != null \n                                && !this[Item.ItemPosition.LeftHand].IsArrowSort() \n                                && item.IsBow() \n                                && this[Item.ItemPosition.LeftHand]?.IsShield() == true)\n                                await UnEquipAsync(Item.ItemPosition.LeftHand);\n",
     "                            if (this[Item.ItemPosition.LeftHand] != null\n                                && !(item.IsBow() && this[Item.ItemPosition.LeftHand].IsArrowSort()))\n                                await UnEquipAsync(Item.ItemPosition.LeftHand);\n"),
])
# Garde invoqué (SummonGuard…) : ses coups et ses KO rapportent l'expérience à son maître (comme un coup du joueur,
# sans l'expérience d'arme).
patch("States/BattleSystem.cs", [
    ("            if (!target.IsAlive)\n            {",
     "            if (user == null && m_owner is Monster pet && pet.PetOwner is Character master && master.IsAlive\n"
     "                && target is Monster petMob && !petMob.IsGuard() && !petMob.IsPkKiller() && !petMob.IsRighteous())\n            {\n"
     "                long petExp = master.AdjustExperience(target, nExp, false);\n"
     "                if (!target.IsAlive)\n                {\n"
     "                    int petBonus = (int) (target.MaxLife * 0.05f);\n                    petExp += petBonus;\n"
     "                    if (master.Team != null)\n                        await master.Team.AwardMemberExpAsync(master.Identity, target, petBonus);\n"
     "                    if (!m_owner.Map.IsTrainingMap())\n                        await master.SendAsync(string.Format(Language.StrKillingExperience, petBonus));\n"
     "                }\n"
     "                await master.AwardBattleExpAsync(petExp, true);\n            }\n\n"
     "            if (!target.IsAlive)\n            {", "pet.PetOwner is Character master && master.IsAlive"),
])
# Garde invoqué qui suit vraiment son maître : il court dès 3 pas, saute à côté de lui au-delà de 6 pas (et lâche sa
# cible si le maître s'éloigne de plus de 8 pas). L'ancien saut (JumpBlockAsync) visait sa propre case : il ne
# bougeait pas. Il disparaît si le maître change de carte, meurt ou se déconnecte.
patch("States/Monster.cs", [
    ("            int dist = GetDistance(owner.MapX, owner.MapY);\n            if (dist > 14)\n            {\n"
     "                m_actTarget = m_moveTarget = null;\n                m_stage = AiStage.Idle;\n"
     "                await JumpBlockAsync(owner.MapX, owner.MapY, Direction);\n                return false;\n            }\n\n"
     "            if (m_stage == AiStage.Idle && (m_actTarget == null || !m_actTarget.IsAlive))\n            {\n"
     "                if (await FindNewTargetAsync() && m_actTarget != null)\n                    return true;\n"
     "                if (dist > 2 && FindPath(owner.MapX, owner.MapY))\n                    await PathMoveAsync(RoleMoveMode.Walk);\n"
     "                return false;\n            }\n",
     "            int dist = GetDistance(owner.MapX, owner.MapY);\n"
     "            if (dist > 8 || (dist > 6 && (m_actTarget == null || !m_actTarget.IsAlive)))\n            {\n"
     "                m_actTarget = m_moveTarget = null;\n                m_stage = AiStage.Idle;\n"
     "                if (m_tPetJump.ToNextTime(600))\n                {\n"
     "                    var (jx, jy) = PetCellNear(owner);\n"
     "                    QueueAction(async () => await JumpPosAsync(jx, jy, true));\n                }\n"
     "                return false;\n            }\n\n"
     "            if (m_stage == AiStage.Idle && (m_actTarget == null || !m_actTarget.IsAlive))\n            {\n"
     "                if (await FindNewTargetAsync() && m_actTarget != null)\n                    return true;\n"
     "                if (dist > 2 && FindPath(owner.MapX, owner.MapY))\n                    await PathMoveAsync(dist > 3 ? RoleMoveMode.Run : RoleMoveMode.Walk);\n"
     "                return false;\n            }\n",
     "PetCellNear(owner)"),
    ("        private async Task<bool> PetTickAsync()\n",
     "        private readonly TimeOutMS m_tPetJump = new TimeOutMS();\n\n"
     "        /// <summary>Case libre juste derrière le maître (sinon la plus proche autour de lui).</summary>\n"
     "        private (int X, int Y) PetCellNear(Character owner)\n        {\n"
     "            for (int r = 1; r <= 3; r++)\n                for (int i = 0; i < 8; i++)\n                {\n"
     "                    int x = owner.MapX + GameMap.WalkXCoords[i] * r, y = owner.MapY + GameMap.WalkYCoords[i] * r;\n"
     "                    if (Map.IsStandEnable(x, y) && !Map.IsSuperPosition(x, y))\n                        return (x, y);\n                }\n"
     "            return (owner.MapX, owner.MapY);\n        }\n\n"
     "        private async Task<bool> PetTickAsync()\n",
     "private readonly TimeOutMS m_tPetJump"),
])
patch("States/Magics/MagicProcessing.cs", [
    ("        private static readonly System.Collections.Concurrent.ConcurrentDictionary<uint, Monster> s_pets = new System.Collections.Concurrent.ConcurrentDictionary<uint, Monster>();\n",
     "        private static readonly System.Collections.Concurrent.ConcurrentDictionary<uint, Monster> s_pets = new System.Collections.Concurrent.ConcurrentDictionary<uint, Monster>();\n\n"
     "        /// <summary>Renvoie le garde invoqué du joueur (changement de carte, mort, déconnexion).</summary>\n"
     "        public static async Task DismissPetAsync(uint ownerId)\n        {\n"
     "            if (s_pets.TryRemove(ownerId, out var pet) && pet.Map != null)\n            {\n"
     "                pet.PetOwner = null;\n                pet.QueueAction(pet.LeaveMapAsync);\n            }\n        }\n",
     "public static async Task DismissPetAsync"),
])
patch("States/Character.cs", [
    ("            if (idMap == 0)\n                idMap = MapIdentity;\n",
     "            if (idMap == 0)\n                idMap = MapIdentity;\n\n"
     "            if (idMap != MapIdentity)\n                await Comet.Game.States.Magics.MagicData.DismissPetAsync(Identity);\n",
     "await Comet.Game.States.Magics.MagicData.DismissPetAsync(Identity);\n"),
    ("        public override async Task BeKillAsync(Role attacker)\n        {\n            if (QueryStatus(StatusSet.GHOST) != null)\n                return;\n",
     "        public override async Task BeKillAsync(Role attacker)\n        {\n            if (QueryStatus(StatusSet.GHOST) != null)\n                return;\n\n"
     "            await Comet.Game.States.Magics.MagicData.DismissPetAsync(Identity);\n",
     "                return;\n\n            await Comet.Game.States.Magics.MagicData.DismissPetAsync(Identity);\n"),
    ("        public async Task OnDisconnectAsync()\n        {\n",
     "        public async Task OnDisconnectAsync()\n        {\n            await Comet.Game.States.Magics.MagicData.DismissPetAsync(Identity);\n\n",
     "        public async Task OnDisconnectAsync()\n        {\n            await Comet.Game.States.Magics.MagicData.DismissPetAsync(Identity);\n"),
])

# --- Lot K (05/12) ---
# Plus d'usure : l'équipement ne perd plus de durabilité (combat, sorts) ; les objets tombés au sol sont neufs.
patch("States/Character.cs", [
    ("            if (!await Kernel.ChanceCalcAsync(Math.Clamp(15d * Rates.Get(\"USURE\"), 0d, 100d)))\n                return true;\n",
     "            // Usure désactivée (05/12) : l'équipement garde toute sa durabilité.\n            if (true)\n                return true;\n"),
])
patch("States/Items/MapItem.cs", [
    ("                if (m_itemtype?.AmountLimit > 100)\n                    m_itemInfo.Durability = (ushort) await Kernel.NextAsync(10, m_itemtype.AmountLimit/4);\n                else if (m_itemtype != null)\n",
     "                if (m_itemtype != null)\n"),
])
# Cartes VIP : tombent très rarement de n'importe quel monstre, la carte 4 est la plus rare. Taux réglable (CARTES_VIP).
patch("States/Monster.cs", [
    ("            if (await Kernel.ChanceCalcAsync(Rates.Scale(50, \"SACS_CPS\"), 16500))\n",
     "            int[] vipCardRange = { 0, 40_000, 120_000, 400_000, 1_200_000 };   // par monstre tué : 1/40 000 … 1/1 200 000\n"
     "            for (int vipCard = 4; vipCard >= 1; vipCard--)\n            {\n"
     "                if (!await Kernel.ChanceCalcAsync(Rates.Scale(1, \"CARTES_VIP\"), vipCardRange[vipCard]))\n                    continue;\n"
     "                await DropItemAsync((uint) (723744 + vipCard), user);\n"
     "                await Kernel.RoleManager.BroadcastMsgAsync($\"{attacker?.Name ?? Language.StrNone} a trouvé une Carte VIP {vipCard} ({attacker?.Map.Name ?? Language.StrNone}) !\", MsgTalk.TalkChannel.TopLeft);\n"
     "                break;\n            }\n\n"
     "            if (await Kernel.ChanceCalcAsync(Rates.Scale(50, \"SACS_CPS\"), 16500))\n",
     "vipCardRange"),
])
# Action « svip = <niveau> <minutes> » : la durée donnée était toujours remplacée par 24 h.
patch("States/GameAction.cs", [
    ("                            if (string.IsNullOrEmpty(last) || int.TryParse(last, out var minutes))\n                                minutes = 1440; // 24 hours\n",
     "                            if (string.IsNullOrEmpty(last) || !int.TryParse(last, out var minutes))\n                                minutes = 1440; // 24 hours\n"),
])
# Consommables empilés (potions, parchemins…) : en utiliser un retire une unité de la pile, pas la pile entière.
patch("States/Items/UserPackage.cs", [
    ("            if (item == null)\n                return false;\n\n            return item.Position == Item.ItemPosition.Inventory &&\n                   await RemoveFromInventoryAsync(item.Identity, RemovalType.Delete);\n",
     "            if (item == null)\n                return false;\n\n"
     "            if (item.Position == Item.ItemPosition.Inventory && item.IsCountable() && item.AccumulateNum > nNum)\n            {\n"
     "                item.AccumulateNum -= (uint) Math.Max(1, nNum);\n                await item.SaveAsync();\n"
     "                if (bSynchro)\n                    await m_user.SendAsync(new MsgItemInfo(item, MsgItemInfo.ItemMode.Update));\n"
     "                return true;\n            }\n\n"
     "            return item.Position == Item.ItemPosition.Inventory &&\n                   await RemoveFromInventoryAsync(item.Identity, RemovalType.Delete);\n"),
])
# Objet ajouté entièrement fusionné dans une pile existante : c'est un succès (renvoyer false coupait les scripts —
# le sac débutant était consommé sans rien donner dès que les potions s'empilaient).
patch("States/Items/UserPackage.cs", [
    ("                    if (item.AccumulateNum == 0)\n                    {\n                        await RemoveFromInventoryAsync(item, RemovalType.Delete);\n                        return false;\n                    }\n",
     "                    if (item.AccumulateNum == 0)\n                    {\n                        await RemoveFromInventoryAsync(item, RemovalType.Delete);\n                        return true;\n                    }\n"),
])
