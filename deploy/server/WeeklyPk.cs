// Tournoi PK hebdomadaire (ajout conquer-web).
// Le samedi : inscriptions 20:00-20:19 auprès de GeneralBravery (Twin City) qui envoie dans l'arène 1508,
// combat 20:20-20:59 (dernier debout, sinon le plus de victimes à 21:00), récompenses et annonces.
// Copié dans src/Comet.Game/States/Events/ par deploy/patch_server.py.

using System;
using System.Collections.Concurrent;
using System.Linq;
using System.Threading.Tasks;
using Comet.Game.Packets;
using Comet.Game.States.BaseEntities;
using Comet.Game.States.Magics;
using Comet.Shared;

namespace Comet.Game.States.Events
{
    public sealed class WeeklyPk : GameEvent
    {
        public const uint MAP_ID = 1508;
        private const uint DRAGON_BALL = 1088000, METEOR = 1088001;

        // Horaires (heure du serveur). WEEKLY_PK_DAY (0 = dimanche) et WEEKLY_PK_START (« HH:MM ») permettent de tester.
        private static readonly DayOfWeek Day = int.TryParse(Environment.GetEnvironmentVariable("WEEKLY_PK_DAY"), out int d) ? (DayOfWeek) d : DayOfWeek.Saturday;
        private static readonly int Start = TimeSpan.TryParse(Environment.GetEnvironmentVariable("WEEKLY_PK_START") ?? "", out var t) ? (int) t.TotalMinutes : 20 * 60;
        private static string Clock(int min) => $"{min / 60}:{min % 60:00}";

        private sealed class Fighter
        {
            public uint Identity;
            public string Name;
            public int Kills;
            public int OutOrder;   // 0 = encore en lice
        }

        private readonly ConcurrentDictionary<uint, Fighter> m_fighters = new ConcurrentDictionary<uint, Fighter>();
        private int m_outCount;
        private bool m_fightStarted, m_reminded, m_finished;

        public WeeklyPk() : base("WeeklyPk", 1000) { }

        public override EventType Identity => EventType.WeeklyPk;

        private static int Minute => DateTime.Now.Hour * 60 + DateTime.Now.Minute;
        private static bool Today => DateTime.Now.DayOfWeek == Day;
        public override bool IsInTime => Today && Minute >= Start && Minute < Start + 60;
        private static bool FightTime => Today && Minute >= Start + 20 && Minute < Start + 60;
        public override bool IsActive => Stage == EventStage.Running;

        public override Task<bool> CreateAsync()
        {
            Map = Kernel.MapManager.GetMap(MAP_ID);
            if (Map == null)
            {
                _ = Log.WriteLogAsync(LogLevel.Error, "WeeklyPk : carte 1508 introuvable");
                return Task.FromResult(false);
            }
            return Task.FromResult(true);
        }

        public override bool IsAttackEnable(Role sender) => m_fightStarted && !m_finished;

        public override async Task OnEnterAsync(Character sender)
        {
            await sender.SetPkModeAsync(PkModeType.FreePk);
            if (!IsActive || m_fightStarted || sender.Name.Contains("[GM]") || sender.Name.Contains("[PM]"))
                return;
            m_fighters.TryAdd(sender.Identity, new Fighter { Identity = sender.Identity, Name = sender.Name });
            await Map.BroadcastMsgAsync($"{sender.Name} entre dans l'arène ({m_fighters.Count} combattants). Le combat commence à {Clock(Start + 20)}.", MsgTalk.TalkChannel.TopLeft);
        }

        public override async Task OnExitAsync(Character sender)
        {
            await sender.SetPkModeAsync();
            if (m_fighters.TryGetValue(sender.Identity, out var f) && f.OutOrder == 0)
            {
                if (m_fightStarted && !m_finished)
                    await EliminateAsync(f, null);
                else if (!m_fightStarted)
                    m_fighters.TryRemove(sender.Identity, out _);
            }
        }

        public override async Task OnKillAsync(Role attacker, Role target, Magic magic = null)
        {
            if (!m_fightStarted || m_finished || !(target is Character victim))
                return;
            if (!m_fighters.TryGetValue(victim.Identity, out var f) || f.OutOrder != 0)
                return;
            if (attacker is Character killer && m_fighters.TryGetValue(killer.Identity, out var k))
                k.Kills++;
            await EliminateAsync(f, attacker as Character);
        }

        public override Task<(uint id, ushort x, ushort y)> GetRevivePositionAsync(Character sender)
            => Task.FromResult((1002u, (ushort) 430, (ushort) 380));

        private async Task EliminateAsync(Fighter f, Character killer)
        {
            f.OutOrder = ++m_outCount;
            int left = m_fighters.Values.Count(x => x.OutOrder == 0);
            string by = killer != null ? $" par {killer.Name}" : "";
            await Map.BroadcastMsgAsync($"{f.Name} est éliminé{by}. Encore {left} en lice.", MsgTalk.TalkChannel.TopLeft);
        }

        public override async Task OnTimerAsync()
        {
            // Rappel 10 minutes avant l'ouverture des inscriptions.
            if (Today && Minute == Start - 10 && !m_reminded)
            {
                m_reminded = true;
                await Kernel.RoleManager.BroadcastMsgAsync($"Le tournoi PK hebdomadaire ouvre dans 10 minutes : inscriptions auprès de GeneralBravery (Twin City 446,246) de {Clock(Start)} à {Clock(Start + 19)}.", MsgTalk.TalkChannel.Center);
            }

            if (Stage == EventStage.Idle && IsInTime && Minute < Start + 20)
            {
                m_fighters.Clear();
                m_outCount = 0;
                m_fightStarted = m_finished = false;
                Stage = EventStage.Running;
                await Kernel.RoleManager.BroadcastMsgAsync($"Le tournoi PK hebdomadaire est ouvert ! Inscriptions auprès de GeneralBravery (Twin City 446,246) jusqu'à {Clock(Start + 19)}, combat à {Clock(Start + 20)}.", MsgTalk.TalkChannel.Center);
                return;
            }

            if (Stage == EventStage.Running && !m_fightStarted && FightTime)
            {
                m_fightStarted = true;
                // Ne comptent que ceux qui sont réellement dans l'arène.
                foreach (var f in m_fighters.Values)
                {
                    var u = Kernel.RoleManager.GetUser(f.Identity);
                    if (u == null || u.MapIdentity != MAP_ID || !u.IsAlive)
                        m_fighters.TryRemove(f.Identity, out _);
                }
                if (m_fighters.Count < 2)
                {
                    await Kernel.RoleManager.BroadcastMsgAsync("Tournoi PK hebdomadaire annulé : pas assez de combattants.", MsgTalk.TalkChannel.Center);
                    await FinishAsync(false);
                    return;
                }
                await Kernel.RoleManager.BroadcastMsgAsync($"Le tournoi PK hebdomadaire commence avec {m_fighters.Count} combattants !", MsgTalk.TalkChannel.Center);
                await Map.BroadcastMsgAsync("Que le combat commence ! Le dernier debout l'emporte.", MsgTalk.TalkChannel.Center);
                return;
            }

            if (Stage == EventStage.Running && m_fightStarted && !m_finished)
            {
                if (m_fighters.Values.Count(x => x.OutOrder == 0) <= 1 || !IsInTime)
                    await FinishAsync(true);
                return;
            }

            if (Stage != EventStage.Idle && !IsInTime)
            {
                Stage = EventStage.Idle;
                m_reminded = false;
            }
        }

        private async Task FinishAsync(bool reward)
        {
            m_finished = true;
            Stage = EventStage.Ending;
            if (reward)
            {
                // Classement : survivants (le plus de victimes d'abord), puis éliminés du dernier au premier.
                var ranking = m_fighters.Values
                    .OrderBy(x => x.OutOrder == 0 ? 0 : 1)
                    .ThenByDescending(x => x.OutOrder == 0 ? x.Kills : x.OutOrder)
                    .Take(3).ToList();
                for (int i = 0; i < ranking.Count; i++)
                {
                    var f = ranking[i];
                    var u = Kernel.RoleManager.GetUser(f.Identity);
                    string prize;
                    if (i == 0)
                    {
                        prize = "1 DragonBall et 1 000 CPs";
                        if (u != null) { await u.UserPackage.AwardItemAsync(DRAGON_BALL); await u.ChangeConquerPointsAsync(1000, true); }
                        await Kernel.RoleManager.BroadcastMsgAsync($"{f.Name} remporte le tournoi PK hebdomadaire ({f.Kills} victime{(f.Kills > 1 ? "s" : "")}) !", MsgTalk.TalkChannel.Center);
                    }
                    else
                    {
                        int meteors = i == 1 ? 5 : 2;
                        prize = $"{meteors} Meteors";
                        if (u != null) for (int m = 0; m < meteors; m++) await u.UserPackage.AwardItemAsync(METEOR);
                    }
                    if (u != null)
                        await u.SendAsync($"Tournoi PK : tu termines {i + 1}e et reçois {prize}.", MsgTalk.TalkChannel.Center);
                }
            }

            foreach (var u in Map.QueryPlayers(x => true))
                await u.FlyMapAsync(1002, 430, 380);
        }
    }
}
