// Taux réglables du serveur privé : lus dans /opt/conquer/rates.conf (ou $CONQUER_RATES).
// Le fichier est relu automatiquement quand il change (vérifié au plus toutes les 5 s).
using System;
using System.Collections.Generic;
using System.Globalization;
using System.IO;

namespace Comet.Game
{
    public static class Rates
    {
        private static readonly string Path =
            Environment.GetEnvironmentVariable("CONQUER_RATES") ?? "/opt/conquer/rates.conf";
        private static readonly object Sync = new();
        private static Dictionary<string, double> s_values = new(StringComparer.OrdinalIgnoreCase);
        private static DateTime s_lastWrite = DateTime.MinValue;
        private static DateTime s_lastCheck = DateTime.MinValue;

        public static double Get(string key)
        {
            Refresh();
            return s_values.TryGetValue(key, out double v) && v >= 0 ? v : 1d;
        }

        /// <summary>Multiplie une chance entière par le taux, sans dépasser le plafond.</summary>
        public static int Scale(int chance, string key, int max = int.MaxValue)
        {
            double v = chance * Get(key);
            return v >= max ? max : (int) Math.Round(v);
        }

        private static void Refresh()
        {
            if ((DateTime.UtcNow - s_lastCheck).TotalSeconds < 5) return;
            lock (Sync)
            {
                s_lastCheck = DateTime.UtcNow;
                try
                {
                    if (!File.Exists(Path)) { s_values = new(StringComparer.OrdinalIgnoreCase); return; }
                    DateTime write = File.GetLastWriteTimeUtc(Path);
                    if (write == s_lastWrite) return;
                    var values = new Dictionary<string, double>(StringComparer.OrdinalIgnoreCase);
                    foreach (string raw in File.ReadAllLines(Path))
                    {
                        string line = raw.Split('#')[0].Trim();
                        int eq = line.IndexOf('=');
                        if (eq <= 0) continue;
                        string val = line[(eq + 1)..].Trim().Replace(',', '.');
                        if (double.TryParse(val, NumberStyles.Float, CultureInfo.InvariantCulture, out double d))
                            values[line[..eq].Trim()] = d;
                    }
                    s_values = values;
                    s_lastWrite = write;
                    Console.WriteLine($"[Rates] {Path} chargé : {string.Join(", ", values)}");
                }
                catch (Exception ex)
                {
                    Console.WriteLine($"[Rates] lecture impossible : {ex.Message}");
                }
            }
        }
    }
}
