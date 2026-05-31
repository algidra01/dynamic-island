param(
  [string]$action = '',
  [int]$value = -1
)

$ErrorActionPreference = 'SilentlyContinue'

$audioSource = @'
using System;
using System.Runtime.InteropServices;

namespace IslandAudioControl {
  [Guid("5CDF2C82-841E-4546-9722-0CF74078229A"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
  interface IAudioEndpointVolume {
    int RegisterControlChangeNotify(IntPtr notify);
    int UnregisterControlChangeNotify(IntPtr notify);
    int GetChannelCount(out uint count);
    int SetMasterVolumeLevel(float level, ref Guid context);
    int SetMasterVolumeLevelScalar(float level, ref Guid context);
    int GetMasterVolumeLevel(out float level);
    int GetMasterVolumeLevelScalar(out float level);
    int SetChannelVolumeLevel(uint channel, float level, ref Guid context);
    int SetChannelVolumeLevelScalar(uint channel, float level, ref Guid context);
    int GetChannelVolumeLevel(uint channel, out float level);
    int GetChannelVolumeLevelScalar(uint channel, out float level);
    int SetMute([MarshalAs(UnmanagedType.Bool)] bool mute, ref Guid context);
    int GetMute([MarshalAs(UnmanagedType.Bool)] out bool mute);
    int GetVolumeStepInfo(out uint step, out uint count);
    int VolumeStepUp(ref Guid context);
    int VolumeStepDown(ref Guid context);
    int QueryHardwareSupport(out uint mask);
    int GetVolumeRange(out float min, out float max, out float increment);
  }
  [Guid("D666063F-1587-4E43-81F1-B948E807363F"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
  interface IMMDevice {
    int Activate(ref Guid iid, int context, IntPtr activationParams, [MarshalAs(UnmanagedType.IUnknown)] out object instance);
  }
  [Guid("A95664D2-9614-4F35-A746-DE8DB63617E6"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
  interface IMMDeviceEnumerator {
    int EnumAudioEndpoints(int dataFlow, int mask, out IntPtr devices);
    int GetDefaultAudioEndpoint(int dataFlow, int role, out IMMDevice device);
  }
  [ComImport, Guid("BCDE0395-E52F-467C-8E3D-C4579291692E")] class MMDeviceEnumeratorComObject { }

  public static class AudioManager {
    static IAudioEndpointVolume Endpoint() {
      IMMDeviceEnumerator enumerator = (IMMDeviceEnumerator)(new MMDeviceEnumeratorComObject());
      IMMDevice device;
      Marshal.ThrowExceptionForHR(enumerator.GetDefaultAudioEndpoint(0, 1, out device));
      Guid iid = typeof(IAudioEndpointVolume).GUID;
      object instance;
      Marshal.ThrowExceptionForHR(device.Activate(ref iid, 1, IntPtr.Zero, out instance));
      return (IAudioEndpointVolume)instance;
    }
    public static bool GetMute() {
      bool muted;
      Endpoint().GetMute(out muted);
      return muted;
    }
    public static void SetMute(bool muted) {
      Guid context = Guid.Empty;
      Endpoint().SetMute(muted, ref context);
    }
    public static void SetVolume(int percent) {
      Guid context = Guid.Empty;
      float level = percent / 100f;
      if (level < 0f) level = 0f;
      if (level > 1f) level = 1f;
      Endpoint().SetMasterVolumeLevelScalar(level, ref context);
    }
  }
}
'@

function Use-Audio {
  if (-not ([System.Management.Automation.PSTypeName]'IslandAudioControl.AudioManager').Type) {
    Add-Type -TypeDefinition $audioSource -Language CSharp
  }
}

function Get-Session {
  Add-Type -AssemblyName System.Runtime.WindowsRuntime
  $asTask = [System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object {
    $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1'
  } | Select-Object -First 1
  $null = [Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager, Windows.Media.Control, ContentType = WindowsRuntime]
  $managerTask = $asTask.MakeGenericMethod([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager]).Invoke($null, @([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager]::RequestAsync()))
  $null = $managerTask.Wait(-1)
  return $managerTask.Result.GetCurrentSession()
}

try {
  switch ($action) {
    'playpause' { $session = Get-Session; if ($null -ne $session) { $null = $session.TryTogglePlayPauseAsync() } }
    'next'      { $session = Get-Session; if ($null -ne $session) { $null = $session.TrySkipNextAsync() } }
    'prev'      { $session = Get-Session; if ($null -ne $session) { $null = $session.TrySkipPreviousAsync() } }
    'mute'      { Use-Audio; [IslandAudioControl.AudioManager]::SetMute(-not [IslandAudioControl.AudioManager]::GetMute()) }
    'setvol'    { if ($value -ge 0) { Use-Audio; [IslandAudioControl.AudioManager]::SetVolume($value) } }
    'seek'      { if ($value -ge 0) { $session = Get-Session; if ($null -ne $session) { $null = $session.TryChangePlaybackPositionAsync(([long]$value) * 10000) } } }
  }
  Start-Sleep -Milliseconds 250
} catch {}
