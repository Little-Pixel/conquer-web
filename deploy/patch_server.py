#!/usr/bin/env python3
"""Applique nos modifications au code source de Comet (idempotent).
Usage : patch_server.py <dossier server-src>"""
import pathlib, shutil, sys

src = pathlib.Path(sys.argv[1]) / "src" / "Comet.Game"
here = pathlib.Path(__file__).resolve().parent
shutil.copy(here / "server" / "Rates.cs", src / "Rates.cs")

def patch(rel, pairs):
    f = src / rel
    text = f.read_text(encoding="utf-8-sig")
    for old, new in pairs:
        if new in text:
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
