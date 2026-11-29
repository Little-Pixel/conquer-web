// Compétences des classes Pirate et Moine (ajout conquer-web), d'après les descriptions du client 5611
// (ini/MagicEffect.ini). Copié dans src/Comet.Game/States/Magics/ par deploy/patch_server.py.
//  - Black Spot (passif, 11120) : 25-35 % de chances de marquer la cible touchée pendant 8-12 s ;
//  - Kraken's Revenge (11100) : marque 3-5 ennemis à 5 pas ;
//  - Eagle Eye (11030) sur une cible marquée : plus de temps de recharge ;
//  - Adrenaline Rush (passif, 11130) : 25 % de chances, quand on est touché, de recharger Eagle Eye ;
//  - Windstorm (passif, 11140, rapière) et Triple Attack (passif, 10490, chapelet) : coups en série
//    (dégâts doublés ou triplés), moins souvent contre les joueurs ;
//  - Moine : Oblivion (XP, 30 s de dégâts doublés contre les monstres), Tyrant Aura (+3 à +15 % de dégâts) et
//    Fend Aura (-3 à -15 % de dégâts subis) pour le moine et son équipe à 30 pas, une aura à la fois.

using System;
using System.Collections.Concurrent;
using System.Linq;
using System.Threading.Tasks;
using Comet.Game.States.BaseEntities;
using Comet.Game.States.Items;

namespace Comet.Game.States.Magics
{
    public static class ClassSkills
    {
        public const ushort EAGLE_EYE = 11030, KRAKEN = 11100, BLACK_SPOT = 11120, ADRENALINE = 11130, WINDSTORM = 11140,
            TRIPLE_ATTACK = 10490;
        private const string MARK_EFFECT = "die_paa_acc";

        public const ushort OBLIVION = 10390, TYRANT_AURA = 10395, FEND_AURA = 10410;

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

        public static void StartOblivion(Role monk) => s_oblivion[monk.Identity] = DateTime.Now.AddSeconds(30);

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
        }

        private static int SubType(Character user, Item.ItemPosition pos) => user.UserPackage[pos]?.GetItemSubType() ?? 0;

        /// <summary>Coups en série (Windstorm, Triple Attack) : appelé sur toute attaque physique calculée.</summary>
        public static async Task<int> AdjustDamageAsync(BattleSystem.MagicType magic, Role attacker, Role target, int damage)
        {
            if (damage <= 0)
                return damage;
            int tyrant = AuraPower(attacker, TYRANT_AURA), fend = AuraPower(target, FEND_AURA);
            if (tyrant > 0)
                damage = damage * (100 + tyrant * 3 / 2) / 100;
            if (fend > 0)
                damage = Math.Max(1, damage * (100 - fend * 3 / 2) / 100);
            if (target is Monster && s_oblivion.TryGetValue(attacker.Identity, out var until) && until > DateTime.Now)
                damage *= 2;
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
                if (vsPlayer ? await Kernel.ChanceCalcAsync(1, 3) : await Kernel.ChanceCalcAsync(40 + combo.Level * 4, 100))
                    return damage * 3;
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
                && await Kernel.ChanceCalcAsync(25d))
                pirate.MagicData[EAGLE_EYE]?.ResetDelay();
        }

        /// <summary>Eagle Eye sur une cible marquée : recharge immédiate (et Adrenaline Rush si appris).</summary>
        public static void OnEagleEye(Role attacker, Role target)
        {
            if (attacker is Character user && HasBlackSpot(target))
                user.MagicData[EAGLE_EYE]?.ResetDelay();
        }
    }
}
