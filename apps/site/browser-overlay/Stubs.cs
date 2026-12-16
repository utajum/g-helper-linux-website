using System.Reflection;
using GHelper.Linux.Platform;

namespace GHelper.Linux.Snapshot;

// Interface stubs with demo values. Unknown members return defaults.
public class Stub : DispatchProxy
{
    private static readonly Dictionary<string, object?> Values = new()
    {
        ["GetThrottleThermalPolicy"] = 0,
        ["GetFanRpm"] = 3200,
        ["GetBatteryChargeLimit"] = 80,
        ["GetGpuEco"] = false,
        ["GetGpuMuxMode"] = 1,
        ["GetPanelOverdrive"] = true,
        ["GetMiniLedModeCount"] = 2,
        ["GetKeyboardBrightness"] = 2,
        ["get_KbdMaxBrightness"] = 3,
        ["get_KbdAutoLevel"] = -1,
        ["get_FanCount"] = 2,
        ["IsFeatureSupported"] = true,
        ["IsPptLimitSupported"] = true,
        ["IsFanCurveEnabled"] = true,
        ["IsGpuEcoAvailable"] = true,
        ["GetPptLimit"] = 45,
        ["GetCpuBoost"] = true,
        ["GetPlatformProfile"] = "balanced",
        ["GetPlatformProfileChoices"] = new[] { "quiet", "balanced", "performance" },
        ["GetAspmPolicy"] = "default",
        ["IsOnAcPower"] = true,
        ["GetBatteryPercentage"] = 76,
        ["GetBatteryDrainRate"] = 0,
        ["GetBatteryHealth"] = 96,
        ["get_Vendor"] = "NVIDIA",
        ["GetGpuName"] = "NVIDIA GeForce RTX 4070 Laptop GPU",
        ["GetCurrentTemp"] = (int?)52,
        ["GetGpuUse"] = (int?)4,
        ["GetCurrentClock"] = (int?)1200,
        ["GetCurrentMemoryClock"] = (int?)8000,
        ["GetCurrentPower"] = (int?)12,
        ["IsAvailable"] = true,
        ["GetBrightness"] = 70,
        ["GetRefreshRate"] = 165,
        ["GetAvailableRefreshRates"] = new List<int> { 165, 60 },
        ["GetDisplayName"] = "eDP-1",
        ["GetModelName"] = "ROG Zephyrus G16 GU605MI",
        ["GetBiosVersion"] = "GU605MI.316",
        ["GetKernelVersion"] = "6.17.0",
        ["GetKernelVersionParsed"] = new Version(6, 17, 0),
        ["IsAutostartEnabled"] = true,
        ["IsPlatformDriverLoaded"] = true,
    };

    public static T Create<T>() where T : class => DispatchProxy.Create<T, Stub>();

    protected override object? Invoke(MethodInfo? m, object?[]? args)
    {
        if (m == null) return null;
        if (m.Name == "DeviceGet" && args?[0] is int id)
            return id switch { 0x00120094 => 62, 0x00120097 => 55, _ => 0 };
        if (m.Name == "GetFanCurve" || m.Name == "ResetFanCurveToDefaults")
            return new byte[] { 30, 40, 50, 60, 70, 80, 90, 100, 10, 15, 25, 35, 50, 65, 80, 100 };
        if (Values.TryGetValue(m.Name, out var v) && v != null && m.ReturnType.IsInstanceOfType(v))
            return v;
        var rt = m.ReturnType;
        if (rt == typeof(void)) return null;
        if (rt == typeof(Task)) return Task.CompletedTask;
        if (rt == typeof(bool)) return false;
        if (rt == typeof(string)) return "";
        return rt.IsValueType ? Activator.CreateInstance(rt) : null;
    }
}
