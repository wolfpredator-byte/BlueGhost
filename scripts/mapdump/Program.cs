using System.IO; using System.Reflection; using Tiger; using Tiger.Schema; using DirectXTexNet;
var charm = Environment.GetEnvironmentVariable("CHARM") ?? throw new Exception("Imposta CHARM con la cartella di Charm");
AppDomain.CurrentDomain.AssemblyResolve += (_, a) => { var p = Path.Combine(charm, new AssemblyName(a.Name).Name + ".dll"); return File.Exists(p) ? Assembly.LoadFrom(p) : null; };
Run.Go(args);
static class Run {
  public static void Go(string[] args) {
    Assembly.Load("Tiger");
    
    TigerInstance.InitialiseSubsystems();
    Console.WriteLine("strategia " + Strategy.CurrentStrategy);
    SchemaDeserializer.Setup(); PackageResourcer.Setup(); FileResourcer.Setup();
    var pr = PackageResourcer.Get();
    if (args[0] == "list") {
      // elenco: hash larghezza altezza formato pacchetto
      var min = int.Parse(args[2]);
      foreach (var h in pr.GetAllHashes(p => System.Text.RegularExpressions.Regex.IsMatch(Path.GetFileName(p), args[1]))) {
        var m = pr.GetFileMetadata(h);
        if (m.Type != 32 || m.SubType < 1 || m.SubType > 3) continue;
        var b = pr.GetFileData(h); if (b.Length < 0x28) continue;
        int w = BitConverter.ToUInt16(b, 0x22), ht = BitConverter.ToUInt16(b, 0x24);
        if (w >= min && ht >= min) Console.WriteLine($"T {h} {w} {ht} {BitConverter.ToUInt32(b, 4)} {Path.GetFileName(pr.GetPackage(h.PackageId).PackagePath)}");
      }
    } else if (args[0] == "tabella") {
      // la tabella dei luoghi con le coordinate: tabella <file>
      foreach (var h in pr.GetAllHashes(p => Path.GetFileName(p).Contains("investment_globals"))) if (pr.GetFileMetadata(h).Reference.Hash32 == 0x8080525Eu) { File.WriteAllBytes(args[1], pr.GetFileData(h)); Console.WriteLine("TAB " + h); }
      // e le due che legano gli oggetti ai collezionabili (per serie.mjs): <file>.indici e <file>.condizioni
      foreach (var h in pr.GetAllHashes(p => Path.GetFileName(p).Contains("investment_globals"))) { var r = pr.GetFileMetadata(h).Reference.Hash32; if (r == 0x80807A56u) File.WriteAllBytes(args[1] + ".indici", pr.GetFileData(h)); if (r == 0x8080781Fu) File.WriteAllBytes(args[1] + ".condizioni", pr.GetFileData(h)); }
    } else if (args[0] == "statics") {
      // posizioni di tutti gli oggetti fissi delle mappe: statics <pacchetti> <file>  (righe: file x y z scala)
      var hs = pr.GetAllHashes(p => System.Text.RegularExpressions.Regex.IsMatch(Path.GetFileName(p), args[1])).ToArray(); int nf = 0, ni = 0;
      using var w = new BinaryWriter(File.Create(args[2]));
      foreach (var h in hs) { var m = pr.GetFileMetadata(h); if (m.Reference.Hash32 != 2155910061u) continue; var b = pr.GetFileData(h);
        long n = BitConverter.ToInt64(b, 64), o = 72 + BitConverter.ToInt64(b, 72) + 16; if (n <= 0 || o + n * 64 > b.Length) continue; nf++;
        for (long i = 0; i < n; i++) { int q = (int)(o + i * 64); w.Write(h.Hash32); w.Write(BitConverter.ToSingle(b, q + 16)); w.Write(BitConverter.ToSingle(b, q + 20)); w.Write(BitConverter.ToSingle(b, q + 24)); w.Write(BitConverter.ToSingle(b, q + 28)); ni++; } }
      Console.WriteLine($"STAT {args[1]} file {nf} oggetti {ni}");
    } else if (args[0] == "raccolta") {
      // dove stanno i collezionabili: raccolta <pacchetti> <file con un hash per riga> <file>  (righe: hash x y z pacchetto)
      // Le tabelle degli oggetti di una mappa hanno voci da 0x90 byte: rotazione, posizione (+0x10) e, a +0x78, il puntatore ai dati propri. L'hash è lì dentro.
      var ids = new HashSet<uint>(File.ReadAllLines(args[2]).Where(x => x.Trim() != "").Select(x => uint.Parse(x.Trim())));
      var res = new System.Collections.Concurrent.ConcurrentBag<string>();
      var hs = pr.GetAllHashes(p => System.Text.RegularExpressions.Regex.IsMatch(Path.GetFileName(p), args[1])).ToArray(); int nt = 0;
      Parallel.ForEach(hs, new ParallelOptions { MaxDegreeOfParallelism = 6 }, h => { try {
        if (pr.GetFileMetadata(h).Reference.Hash32 != 0x80809883u) return;
        var b = pr.GetFileData(h); long n = BitConverter.ToInt64(b, 8); if (n <= 0 || 0x30 + n * 0x90 > b.Length) return;
        System.Threading.Interlocked.Increment(ref nt);
        var own = new List<(long p, int o)>();
        for (int i = 0; i < n; i++) { int o = 0x30 + i * 0x90; long r = BitConverter.ToInt64(b, o + 0x78); if (r > 0) own.Add((o + 0x78 + r, o)); }
        own.Sort();
        for (int k = 0; k < own.Count; k++) { long end = k + 1 < own.Count ? own[k + 1].p : b.Length; int o = own[k].o;
          for (long q = own[k].p; q + 4 <= end; q += 4) { var v = BitConverter.ToUInt32(b, (int)q); if (!ids.Contains(v)) continue;
            res.Add(string.Create(System.Globalization.CultureInfo.InvariantCulture, $"{v} {BitConverter.ToSingle(b, o + 16):0.0} {BitConverter.ToSingle(b, o + 20):0.0} {BitConverter.ToSingle(b, o + 24):0.0} {Path.GetFileName(pr.GetPackage(h.PackageId).PackagePath)}")); } }
      } catch (Exception e) { Console.WriteLine("ERR " + h + " " + e.Message); } });
      File.WriteAllLines(args[3], res.Distinct().OrderBy(x => x)); Console.WriteLine($"RACC tabelle {nt}, trovati {res.Select(x => x.Split(' ')[0]).Distinct().Count()} su {ids.Count}");
    } else if (args[0] == "oggetti") {
      // dati propri degli oggetti di certi tipi: oggetti <pacchetti> <tipi separati da virgola> <file>  (righe: tipo x y z dati…, tutto esadecimale tranne la posizione)
      var kinds = args[2].Split(',').Select(x => Convert.ToUInt32(x, 16)).ToHashSet(); var res = new System.Collections.Concurrent.ConcurrentBag<string>();
      Parallel.ForEach(pr.GetAllHashes(p => System.Text.RegularExpressions.Regex.IsMatch(Path.GetFileName(p), args[1])).ToArray(), new ParallelOptions { MaxDegreeOfParallelism = 6 }, h => { try {
        if (pr.GetFileMetadata(h).Reference.Hash32 != 0x80809883u) return;
        var b = pr.GetFileData(h); long n = BitConverter.ToInt64(b, 8); if (n <= 0 || 0x30 + n * 0x90 > b.Length) return;
        var own = new List<(long p, int o)>();
        for (int i = 0; i < n; i++) { int o = 0x30 + i * 0x90; long r = BitConverter.ToInt64(b, o + 0x78); if (r > 0) own.Add((o + 0x78 + r, o)); }
        own.Sort();
        for (int k = 0; k < own.Count; k++) { int o = own[k].o; var kind = BitConverter.ToUInt32(b, o + 0x34); if (!kinds.Contains(kind)) continue;
          var sb = new System.Text.StringBuilder(string.Create(System.Globalization.CultureInfo.InvariantCulture, $"{kind:x8} {BitConverter.ToSingle(b, o + 16):0.0} {BitConverter.ToSingle(b, o + 20):0.0} {BitConverter.ToSingle(b, o + 24):0.0}"));
          for (long q = own[k].p, end = Math.Min(k + 1 < own.Count ? own[k + 1].p : b.Length, own[k].p + 0x200); q + 4 <= end; q += 4) sb.Append(' ').Append(BitConverter.ToUInt32(b, (int)q).ToString("x"));
          res.Add(sb.ToString()); }
      } catch (Exception e) { Console.WriteLine("ERR " + h + " " + e.Message); } });
      File.WriteAllLines(args[3], res.Distinct().OrderBy(x => x)); Console.WriteLine("OGG " + res.Count);
    } else if (args[0] == "find") {
      // cerca numeri a 32 bit in tutti i file dei pacchetti: find <pacchetti> <file con un numero per riga>
      var set = new HashSet<uint>(File.ReadAllLines(args[2]).Where(x => x.Trim() != "").Select(x => uint.Parse(x.Trim())));
      var hs = pr.GetAllHashes(p => System.Text.RegularExpressions.Regex.IsMatch(Path.GetFileName(p), args[1])).ToArray();
      var res = new System.Collections.Concurrent.ConcurrentBag<string>();
      Parallel.ForEach(hs, new ParallelOptions { MaxDegreeOfParallelism = 6 }, h => { try {
        var m = pr.GetFileMetadata(h); if (m.Type != 8 && m.Type != 16) return;
        var b = pr.GetFileData(h); int n = 0; var ex = ""; var seen = new HashSet<uint>();
        for (int i = 0; i + 4 <= b.Length; i += 4) { var v = BitConverter.ToUInt32(b, i); if (set.Contains(v)) { n++; seen.Add(v); if (n <= 4) ex += $" {v}@{i:X}"; } }
        if (n > 0) res.Add($"F {h} {m.Type} {m.SubType} ref={m.Reference} len={b.Length} n={n} diversi={seen.Count} {Path.GetFileName(pr.GetPackage(h.PackageId).PackagePath)}{ex}");
      } catch (Exception e) { res.Add("ERR " + h + " " + e.Message); } });
      Console.WriteLine("file " + hs.Length); foreach (var r in res.OrderBy(x => x)) Console.WriteLine(r);
    } else if (args[0] == "raw") {
      Directory.CreateDirectory(args[1]);
      foreach (var s in args.Skip(2)) { var h = new FileHash(s); File.WriteAllBytes(Path.Combine(args[1], s + ".bin"), pr.GetFileData(h)); Console.WriteLine("RAW " + s + " ref " + pr.GetFileMetadata(h).Reference); }
    } else {
      
      Directory.CreateDirectory(args[1]);
      foreach (var s in File.ReadAllLines(args[2])) try { using var im = new Texture(new FileHash(s.Trim())).GetScratchImage(); im.SaveToWICFile(0, WIC_FLAGS.FORCE_SRGB, TexHelper.Instance.GetWICCodec(WICCodecs.PNG), Path.Combine(args[1], s.Trim() + ".png")); } catch (Exception e) { Console.WriteLine("ERR " + s + " " + e.Message); }
    }
  }
}
