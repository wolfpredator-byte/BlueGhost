// Legge le immagini delle mappe dai file di Destiny 2 (sola lettura) con le librerie di Charm. Istruzioni nel README.
using System.IO; using System.Reflection; using Tiger; using Tiger.Schema; using DirectXTexNet;
var charm = Environment.GetEnvironmentVariable("CHARM") ?? throw new Exception("Manca la variabile CHARM con la cartella di Charm");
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
    } else {
      
      Directory.CreateDirectory(args[1]);
      foreach (var s in File.ReadAllLines(args[2])) try { using var im = new Texture(new FileHash(s.Trim())).GetScratchImage(); im.SaveToWICFile(0, WIC_FLAGS.FORCE_SRGB, TexHelper.Instance.GetWICCodec(WICCodecs.PNG), Path.Combine(args[1], s.Trim() + ".png")); } catch (Exception e) { Console.WriteLine("ERR " + s + " " + e.Message); }
    }
  }
}
