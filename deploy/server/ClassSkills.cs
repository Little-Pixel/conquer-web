// Compétences des classes Pirate et Moine (ajout conquer-web), d'après les descriptions du client 5611
// (ini/MagicEffect.ini). Copié dans src/Comet.Game/States/Magics/ par deploy/patch_server.py.
//  - Black Spot (passif, 11120) : 25-35 % de chances de marquer la cible touchée pendant 8-12 s ;
//  - Kraken's Revenge (11100) : marque 3-5 ennemis à 5 pas ;
//  - Eagle Eye (11030) sur une cible marquée : plus de temps de recharge ;
//  - Adrenaline Rush (passif, 11130) : 25 % de chances, quand on est touché, de recharger Eagle Eye ;
//  - Windstorm (passif, 11140, rapière) et Triple Attack (passif, 10490, chapelet) : coups en série
//    (dégâts doublés / ×1,5), moins souvent contre les joueurs ;
//  - Moine, d'après Albetros (5517) : Oblivion (XP, 30 s ou 30 KO, dégâts doublés contre les monstres, puis bonus
//    d'expérience de min(30, KO) unités de boule d'expérience), Tyrant Aura (+2 à +10 % de chances de coup critique ×1,5)
//    et Fend Aura (+2 à +10 % d'immunité aux critiques) pour le moine et son équipe à 30 pas.

using System;
using System.Collections.Concurrent;
using System.Linq;
using System.Threading.Tasks;
using Comet.Game.States.BaseEntities;
using Comet.Game.States.Items;
using Comet.Game.Packets;

namespace Comet.Game.States.Magics
{
    public static class ClassSkills
    {
        public const ushort EAGLE_EYE = 11030, KRAKEN = 11100, BLACK_SPOT = 11120, ADRENALINE = 11130, WINDSTORM = 11140,
            TRIPLE_ATTACK = 10490;
        private const string MARK_EFFECT = "die_paa_acc";

        public const ushort OBLIVION = 10390, TYRANT_AURA = 10395, FEND_AURA = 10410;
        public const ushort WHIRLWIND_KICK = 10415;

        // Whirlwind Kick : les cibles sont projetées en l'air et ne peuvent ni bouger ni attaquer avant de retomber
        // (1 s, plus 0,25 s par niveau de la compétence ; le client dessine la projection, de plus en plus haute).
        private static readonly ConcurrentDictionary<uint, DateTime> s_stunned = new ConcurrentDictionary<uint, DateTime>();

        public static void OnMagicHit(Role attacker, Role target, Magic magic)
        {
            if (magic?.Type == WHIRLWIND_KICK && target != attacker && target.IsAlive)
                s_stunned[target.Identity] = DateTime.Now.AddMilliseconds(1000 + 250 * magic.Level);
        }

        public static bool IsStunned(Role role)
        {
            if (!s_stunned.TryGetValue(role.Identity, out var until))
                return false;
            if (until > DateTime.Now)
                return true;
            s_stunned.TryRemove(role.Identity, out _);
            return false;
        }

        private static readonly ConcurrentDictionary<uint, DateTime> s_blackSpots = new ConcurrentDictionary<uint, DateTime>();
        private static readonly ConcurrentDictionary<uint, DateTime> s_oblivion = new ConcurrentDictionary<uint, DateTime>();
        private static readonly ConcurrentDictionary<uint, (Character Monk, ushort Type, int Power)> s_auras =
            new ConcurrentDictionary<uint, (Character, ushort, int)>();

        /// <summary>Allume l'aura (ou l'éteint si c'est déjà celle-là). Renvoie vrai si elle est active.</summary>
        public static bool ToggleAura(Character monk, Magic magic)
        {
            if (s_auras.TryGetValue(monk.Identity, out var cur) && cur.Type == magic.Type)
            {
                s_auras.TryRemove(monk.Identity, out _);
                return false;
            }
            s_auras[monk.Identity] = (monk, magic.Type, (int) magic.Power);
            return true;
        }

        private static readonly ConcurrentDictionary<uint, int> s_oblivionKo = new ConcurrentDictionary<uint, int>();

        // Informations pour le client web (MsgUserAttrib de type 241, valeur = (code << 32) | donnée), ignorées par le
        // client d'origine : 1 = Oblivion (KO << 16 | secondes restantes), 2 = aura active (type du sort, 0 = aucune),
        // 3 = fenêtre d'une compétence XP réutilisable (type << 16 | secondes restantes).
        public static Task SendClientInfoAsync(Character user, int code, uint data) =>
            user.SendAsync(new MsgUserAttrib(user.Identity, (ClientUpdateType) 241, ((ulong) code << 32) | data));

        public static async Task StartOblivionAsync(Character monk)
        {
            s_oblivion[monk.Identity] = DateTime.Now.AddSeconds(30);
            s_oblivionKo[monk.Identity] = 0;
            await SendClientInfoAsync(monk, 1, 30);
        }

        public static bool InOblivion(Role role) => s_oblivion.TryGetValue(role.Identity, out var until) && until > DateTime.Now;

        /// <summary>Endurance en plus par tic (Oblivion : récupération plus rapide).</summary>
        public static int StaminaBonus(Role role) => InOblivion(role) ? 4 : 0;

        // Compétences XP réutilisables (Cannon Barrage, Blackbeard's Rage) : une fois lancées avec l'XP pleine, elles
        // se relancent librement et sans coût pendant un moment.
        public const ushort CANNON_BARRAGE = 11050, BLACKBEARD_RAGE = 11060;
        private static readonly ConcurrentDictionary<(uint, ushort), DateTime> s_xpWindows = new ConcurrentDictionary<(uint, ushort), DateTime>();

        public static bool IsRepeatableXp(ushort type) => type == CANNON_BARRAGE || type == BLACKBEARD_RAGE;

        public static bool InXpWindow(Role role, ushort type) =>
            s_xpWindows.TryGetValue((role.Identity, type), out var until) && until > DateTime.Now;

        public static async Task OpenXpWindowAsync(Character user, Magic magic)
        {
            int secs = 30 + magic.Level * 5;
            s_xpWindows[(user.Identity, magic.Type)] = DateTime.Now.AddSeconds(secs);
            await SendClientInfoAsync(user, 3, ((uint) magic.Type << 16) | (uint) secs);
        }

        /// <summary>Chaque seconde (minuterie du personnage) : fin d'Oblivion à l'échéance, même sans nouveau KO.</summary>
        public static async Task OnTimerAsync(Character user)
        {
            if (s_oblivion.TryGetValue(user.Identity, out var until) && until <= DateTime.Now)
                await EndOblivionAsync(user);
        }

        /// <summary>Monstre tué : compte les KO d'Oblivion (fin à 30 KO ou au bout de 30 s, avec le bonus d'expérience).</summary>
        public static async Task OnKillAsync(Character user)
        {
            if (!s_oblivion.TryGetValue(user.Identity, out var until))
                return;
            int ko = s_oblivionKo.AddOrUpdate(user.Identity, 1, (_, v) => v + 1);
            if (ko >= 30 || until <= DateTime.Now)
                await EndOblivionAsync(user);
            else
                await SendClientInfoAsync(user, 1, ((uint) ko << 16) | (uint) Math.Max(0, (until - DateTime.Now).TotalSeconds));
        }

        private static async Task EndOblivionAsync(Character user)
        {
            if (!s_oblivion.TryRemove(user.Identity, out _))
                return;
            await SendClientInfoAsync(user, 1, 0);
            if (s_oblivionKo.TryRemove(user.Identity, out int ko) && ko > 0)
            {
                long exp = user.CalculateExpBall(Math.Min(30, ko));
                await user.AwardExperienceAsync(exp, true);
                await user.SendAsync($"Oblivion : {ko} KO, +{exp} points d'expérience.");
            }
        }

        /// <summary>Somme des auras d'un type qui profitent à <paramref name="role"/> (moine lui-même ou son équipe, 30 pas).</summary>
        private static int AuraPower(Role role, ushort type)
        {
            if (role is not Character user)
                return 0;
            int best = 0;
            foreach (var (monk, t, power) in s_auras.Values)
            {
                if (t != type || !monk.IsAlive || monk.MapIdentity != user.MapIdentity || monk.GetDistance(user) > 30)
                    continue;
                if (monk.Identity != user.Identity && (monk.Team == null || !monk.Team.IsMember(user.Identity)))
                    continue;
                best = Math.Max(best, power);
            }
            return best;
        }

        public static bool HasBlackSpot(Role target) =>
            target != null && s_blackSpots.TryGetValue(target.Identity, out var until) && until > DateTime.Now;

        public static async Task MarkAsync(Role target, int seconds)
        {
            if (target == null || !target.IsAlive)
                return;
            s_blackSpots[target.Identity] = DateTime.Now.AddSeconds(seconds);
            await target.SendEffectAsync(MARK_EFFECT, true);
            // Client web : marque persistante (die_paa_ass) au-dessus de la cible pendant toute la durée.
            await target.BroadcastRoomMsgAsync(new MsgUserAttrib(target.Identity, (ClientUpdateType) 241, (4UL << 32) | (uint) seconds), true);
        }

        private static int SubType(Character user, Item.ItemPosition pos) => user.UserPackage[pos]?.GetItemSubType() ?? 0;

        /// <summary>Coups en série (Windstorm, Triple Attack) : appelé sur toute attaque physique calculée.</summary>
        public static async Task<int> AdjustDamageAsync(BattleSystem.MagicType magic, Role attacker, Role target, int damage)
        {
            if (damage <= 0)
                return damage;
            // Auras : chance de coup critique (×1,5) diminuée par l'immunité de la cible.
            int crit = AuraPower(attacker, TYRANT_AURA) - AuraPower(target, FEND_AURA);
            if (crit > 0 && await Kernel.ChanceCalcAsync(crit, 100))
                damage = damage * 3 / 2;
            if (s_oblivion.TryGetValue(attacker.Identity, out var until))
            {
                if (until > DateTime.Now)
                {
                    if (target is Monster)
                        damage *= 2;
                }
                else if (attacker is Character monk)
                    await EndOblivionAsync(monk);
            }
            if (magic != BattleSystem.MagicType.None || attacker is not Character user)
                return damage;
            bool vsPlayer = target is Character;
            Magic combo;
            if (user.ProfessionSort == 7 && SubType(user, Item.ItemPosition.RightHand) == 611 && (combo = user.MagicData[WINDSTORM]) != null)
            {
                if (vsPlayer ? await Kernel.ChanceCalcAsync(1, 3) : await Kernel.ChanceCalcAsync(45 + combo.Level * 2, 100))
                    return damage * 2;
            }
            else if (user.ProfessionSort == 6 && SubType(user, Item.ItemPosition.RightHand) == 610 && (combo = user.MagicData[TRIPLE_ATTACK]) != null)
            {
                // Albetros : 3 coups d'un tiers chacun ; on garde un léger bonus pour que le passif serve.
                if (vsPlayer ? await Kernel.ChanceCalcAsync(1, 3) : await Kernel.ChanceCalcAsync(40 + combo.Level * 4, 100))
                    return damage * 3 / 2;
            }
            return damage;
        }

        /// <summary>Après des dégâts subis par <paramref name="target"/> (Black Spot, Adrenaline Rush).</summary>
        public static async Task OnDamageAsync(Role attacker, Role target)
        {
            if (attacker is Character user && user.ProfessionSort == 7 && attacker != target)
            {
                Magic spot = user.MagicData[BLACK_SPOT];
                if (spot != null && !HasBlackSpot(target) && await Kernel.ChanceCalcAsync(25 + spot.Level * 2.5d))
                    await MarkAsync(target, 8 + spot.Level);
            }
            if (target is Character pirate && pirate.ProfessionSort == 7 && pirate.MagicData[ADRENALINE] != null
                && pirate.MagicData[EAGLE_EYE] != null && await Kernel.ChanceCalcAsync(25d))
                await AdrenalineAsync(pirate);
        }

        /// <summary>Adrenaline Rush : Eagle Eye rechargé, effet « RapidReplace » et message.</summary>
        private static async Task AdrenalineAsync(Character pirate)
        {
            pirate.MagicData[EAGLE_EYE]?.ResetDelay();
            await pirate.SendEffectAsync("rapidreplace", true);
            await pirate.SendAsync(new MsgUserAttrib(pirate.Identity, (ClientUpdateType) 241, 5UL << 32));
        }

        /// <summary>Eagle Eye sur une cible marquée : recharge immédiate (et Adrenaline Rush si appris).</summary>
        public static void OnEagleEye(Role attacker, Role target)
        {
            if (attacker is Character user && HasBlackSpot(target))
            {
                // Eagle Eye sur une cible marquée : effet Adrenaline Rush (si appris), sinon simple recharge.
                if (user.MagicData[ADRENALINE] != null)
                    _ = AdrenalineAsync(user);
                else
                    user.MagicData[EAGLE_EYE]?.ResetDelay();
            }
        }
    }
}
