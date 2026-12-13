using Avalonia;
using Avalonia.Controls;
using Avalonia.Controls.Primitives;
using Avalonia.Headless;
using Avalonia.Media;
using Avalonia.Media.Imaging;
using Avalonia.Threading;
using Avalonia.VisualTree;

namespace GHelper.Linux;

// Temp headless renderer: one PNG per window and per visible panel.
// Args: <out-dir> [WindowName ...]
internal static class RenderProgram
{
    private const double Scale = 2.0;

    public static int Main(string[] args)
    {
        var outDir = Path.GetFullPath(args.Length > 0 ? args[0] : "out");
        var only = args.Skip(1).ToHashSet();
        Directory.CreateDirectory(outDir);

        // Model panels: SNAP_MODEL replaces the DMI product name, SNAP_VENDOR the vendor class.
        if (Environment.GetEnvironmentVariable("SNAP_MODEL") is { Length: > 0 } model)
            typeof(GHelper.Linux.Helpers.AppConfig).GetField("_model", System.Reflection.BindingFlags.Static | System.Reflection.BindingFlags.NonPublic)?.SetValue(null, model);
        if (Environment.GetEnvironmentVariable("SNAP_VENDOR") is { Length: > 0 } vendor)
            GHelper.Linux.Helpers.AppConfig.Set("vendor", vendor);

        AppBuilder.Configure<App>()
            .UseSkia()
            .UseHarfBuzz()
            .UseHeadless(new AvaloniaHeadlessPlatformOptions { UseHeadlessDrawing = false })
            .SetupWithoutStarting();

        var types = typeof(App).Assembly.GetTypes()
            .Where(t => typeof(Window).IsAssignableFrom(t) && !t.IsAbstract
                        && t.Namespace?.StartsWith("GHelper.Linux.UI") == true
                        && t.GetConstructor(Type.EmptyTypes) != null)
            .Where(t => t.Name != "OnScreenKeyboardWindow")
            .Where(t => only.Count == 0 || only.Contains(t.Name))
            .OrderBy(t => t.Name)
            .ToList();

        Dispatcher.UIThread.Invoke(() =>
        {
            foreach (var t in types)
            {
                try
                {
                    var n = RenderWindow(t, outDir);
                    Console.WriteLine($"  {t.Name,-26} ok ({n} panels)");
                }
                catch (Exception ex)
                {
                    var msg = (ex.InnerException ?? ex).Message.Replace('\n', ' ');
                    Console.WriteLine($"  {t.Name,-26} failed: {msg[..Math.Min(140, msg.Length)]}");
                }
            }
        });
        return 0;
    }

    private static void Pump(int passes = 6)
    {
        for (int p = 0; p < passes; p++)
        {
            for (int i = 0; i < 16; i++) Dispatcher.UIThread.RunJobs();
            AvaloniaHeadlessPlatform.ForceRenderTimerTick(4);
            Thread.Sleep(50);
            for (int i = 0; i < 16; i++) Dispatcher.UIThread.RunJobs();
        }
    }

    private static void Call(object o, string method, params object[] a)
    {
        var m = o.GetType().GetMethod(method, System.Reflection.BindingFlags.Instance | System.Reflection.BindingFlags.NonPublic | System.Reflection.BindingFlags.Public);
        m?.Invoke(o, a);
    }

    private static void SetField(object o, string field, object v)
    {
        var f = o.GetType().GetField(field, System.Reflection.BindingFlags.Instance | System.Reflection.BindingFlags.NonPublic);
        f?.SetValue(o, v);
    }

    private static void Grow(Window w)
    {
        foreach (var sv in w.GetVisualDescendants().OfType<ScrollViewer>().Take(3))
        {
            if (sv.Extent.Height > sv.Viewport.Height + 1)
            {
                w.Height = w.Height + (sv.Extent.Height - sv.Viewport.Height) + 2;
                Pump(3);
            }
        }
    }

    private static int RenderWindow(Type t, string outDir)
    {
        var w = (Window)Activator.CreateInstance(t)!;
        try { w.Icon = null; } catch { }
        w.Show();
        Pump();
        if (w is GHelper.Linux.UI.Views.MainWindow) PrepareMain(w);
        if (w is GHelper.Linux.UI.Dialogs.ConfirmDialog) PrepareConfirm(w);
        if (t.Name == "FansWindow")
        {
            foreach (var n in new[] { "chartCPU", "chartGPU", "chartMid" })
                if (w.FindControl<Control>(n) is { } c) c.GetType().GetProperty("Disabled")?.SetValue(c, false);
            if (w.FindControl<Control>("chartMid") is { } mid) mid.IsVisible = false;
            Pump(2);
        }

        // Variants: (suffix, action) to show each tab.
        var variants = new List<(string Suffix, Action? Act)> { ("", null) };
        if (t.Name == "ExtraWindow")
        {
            var ts = w.FindControl<TabStrip>("tabStrip");
            variants.Clear();
            string[] names = { "general", "power", "gpu", "display", "lighting", "input", "devices" };
            for (int i = 0; i < names.Length; i++) { int k = i; variants.Add(("-" + names[i], () => { if (ts != null) ts.SelectedIndex = k; })); }
        }
        else if (t.Name == "FansWindow")
        {
            variants.Clear();
            string[] names = { "cpu", "gpu", "advanced" };
            for (int i = 0; i < names.Length; i++) { int k = i; variants.Add(("-" + names[i], () => Call(w, "ToggleNavigation", k))); }
        }
        else if (t.Name == "UpdatesWindow")
        {
            variants.Clear();
            variants.Add(("", () => { SetField(w, "_sysFilesExpanded", true); Call(w, "ApplySysFilesExpanded"); }));
        }

        int count = 0;
        double baseHeight = w.Height;
        foreach (var (suffix, act) in variants)
        {
            w.Height = baseHeight;
            act?.Invoke();
            Pump(4);
            if (suffix == "-display" && Environment.GetEnvironmentVariable("SNAP_SCREENPAD") == "1") PrepareScreenpad(w);
            if (t.Name == "FansWindow")
            {
                foreach (var nm in new[] { "chartCPU", "chartGPU", "chartMid" })
                    if (w.FindControl<Control>(nm) is { } c) { c.GetType().GetProperty("Disabled")?.SetValue(c, false); c.InvalidateVisual(); }
                if (w.FindControl<Control>("chartMid") is { } mid) mid.IsVisible = false;
                Pump(3);
            }
            Grow(w);
            var baseName = t.Name + suffix;
            Save(w, Path.Combine(outDir, $"{baseName}.png"));

            var panels = w.GetVisualDescendants().OfType<Control>()
                .Where(b => b.IsEffectivelyVisible && b.Bounds.Height > 8
                            && ((b is Border && (b.Classes.Contains("panel") || (b.Name?.StartsWith("panel") ?? false)))
                                || b.Name == "chartGrid" || b.Name == "panelSystemFiles"))
                .ToList();
            int n = 0;
            foreach (var b in panels)
            {
                n++; count++;
                var title = b.GetVisualDescendants().OfType<TextBlock>()
                    .Select(x => x.Text).FirstOrDefault(s => !string.IsNullOrWhiteSpace(s)) ?? "";
                var slug = new string(title.ToLowerInvariant().Select(c => char.IsLetterOrDigit(c) ? c : '-').ToArray()).Trim('-');
                while (slug.Contains("--")) slug = slug.Replace("--", "-");
                if (slug.Length > 30) slug = slug[..30].Trim('-');
                Save(b, Path.Combine(outDir, $"{baseName}__{n:D2}-{(b.Name ?? slug)}.png"));
            }
        }

        try { w.Close(); } catch { }
        return count;
    }

    private static void PrepareConfirm(Window w)
    {
        if (w.FindControl<TextBlock>("textTitle") is { } t) t.Text = "Disable XG Mobile dock?";
        if (w.FindControl<TextBlock>("textMessage") is { } m) m.Text = "Close all applications using the XG Mobile GPU before disconnecting. Continue?";
        w.Title = "Confirm";
        Pump(2);
    }

    // SNAP_SCREENPAD=1: the ScreenPad panel needs the asus_screenpad backlight, so show it with demo values.
    private static void PrepareScreenpad(Window w)
    {
        SetField(w, "_suppressEvents", true);
        if (w.FindControl<Control>("panelScreenpad") is { } p) p.IsVisible = true;
        if (w.FindControl<CheckBox>("checkScreenpad") is { } c) c.IsChecked = true;
        if (w.FindControl<Slider>("sliderScreenpad") is { } s) s.Value = 70;
        if (w.FindControl<TextBlock>("labelScreenpad") is { } l) l.Text = "70%";
        SetField(w, "_suppressEvents", false);
        Pump(2);
    }

    private static void PrepareMain(Window w)
    {
        var mode = w.FindControl<ComboBox>("comboAuraMode");
        var speed = w.FindControl<ComboBox>("comboAuraSpeed");
        if (mode != null)
        {
            mode.Items.Clear();
            foreach (var kv in GHelper.Linux.USB.Aura.GetModes())
                mode.Items.Add(new ComboBoxItem { Content = kv.Value });
            mode.SelectedIndex = 0;
        }
        if (speed != null)
        {
            speed.Items.Clear();
            foreach (var kv in GHelper.Linux.USB.Aura.GetSpeeds())
                speed.Items.Add(new ComboBoxItem { Content = kv.Value });
            speed.SelectedIndex = Math.Min(1, speed.Items.Count - 1);
            speed.IsVisible = true;
        }
        if (w.FindControl<Button>("buttonColor1") is { } c1) { c1.Background = new SolidColorBrush(Color.Parse("#E5006E")); c1.IsVisible = true; }
        if (w.FindControl<Button>("buttonColor2") is { } c2) { c2.Background = new SolidColorBrush(Color.Parse("#2E7DFF")); c2.IsVisible = true; }
        Pump(3);
        // Ultimate needs the MUX backend, Optimized the eBPF one: never both.
        bool mux = Environment.GetEnvironmentVariable("SNAP_GPU") == "mux";
        if (w.FindControl<Button>("buttonUltimate") is { } ult) ult.IsVisible = mux;
        if (w.FindControl<Button>("buttonOptimized") is { } opt) opt.IsVisible = !mux;
        if (w.FindControl<Control>("panelGpuModes") is { } grid) grid.GetType().GetProperty("Columns")?.SetValue(grid, 3);
        Pump(1);
    }

    private static void Save(Visual v, string path)
    {
        var size = v.Bounds.Size;
        var px = new PixelSize((int)Math.Ceiling(size.Width * Scale), (int)Math.Ceiling(size.Height * Scale));
        if (px.Width < 1 || px.Height < 1) return;
        using var rtb = new RenderTargetBitmap(px, new Vector(96 * Scale, 96 * Scale));
        using (var ctx = rtb.CreateDrawingContext())
            ctx.FillRectangle(new SolidColorBrush(Color.Parse("#1C1C1C")), new Rect(size));
        rtb.Render(v);
        rtb.Save(path);
    }
}
