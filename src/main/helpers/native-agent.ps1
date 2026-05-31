$ErrorActionPreference = 'SilentlyContinue'
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8

$audioSource = @'
using System;
using System.Runtime.InteropServices;

namespace IslandAudio {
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
    public static int GetVolume() {
      float level;
      Endpoint().GetMasterVolumeLevelScalar(out level);
      return (int)Math.Round(level * 100f);
    }
    public static bool GetMute() {
      bool muted;
      Endpoint().GetMute(out muted);
      return muted;
    }
  }
}
'@

$audioReady = $false
try {
  Add-Type -TypeDefinition $audioSource -Language CSharp
  $audioReady = $true
} catch {
  $audioReady = $false
}

$manager = $null
$script:AsTaskMethod = $null
try {
  Add-Type -AssemblyName System.Runtime.WindowsRuntime
  $script:AsTaskMethod = [System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object {
    $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1'
  } | Select-Object -First 1
  $null = [Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager, Windows.Media.Control, ContentType = WindowsRuntime]
  $null = [Windows.Media.Control.GlobalSystemMediaTransportControlsSessionMediaProperties, Windows.Media.Control, ContentType = WindowsRuntime]
  $null = [Windows.Storage.Streams.DataReader, Windows.Storage.Streams, ContentType = WindowsRuntime]
  $null = [Windows.Storage.Streams.IRandomAccessStreamWithContentType, Windows.Storage.Streams, ContentType = WindowsRuntime]
} catch {
  $manager = $null
}

function Await($operation, $resultType) {
  $task = $script:AsTaskMethod.MakeGenericMethod($resultType).Invoke($null, @($operation))
  $null = $task.Wait(-1)
  return $task.Result
}

try {
  if ($null -ne $script:AsTaskMethod) {
    $manager = Await ([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager]::RequestAsync()) ([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager])
  }
} catch {
  $manager = $null
}

function Get-Thumbnail($properties) {
  try {
    $reference = $properties.Thumbnail
    if ($null -eq $reference) { return $null }
    $stream = Await ($reference.OpenReadAsync()) ([Windows.Storage.Streams.IRandomAccessStreamWithContentType])
    $size = [uint32]$stream.Size
    if ($size -eq 0) { return $null }
    $reader = [Windows.Storage.Streams.DataReader]::new($stream)
    $null = Await ($reader.LoadAsync($size)) ([uint32])
    $bytes = New-Object byte[] $size
    $reader.ReadBytes($bytes)
    $mime = $stream.ContentType
    if ([string]::IsNullOrEmpty($mime)) { $mime = 'image/jpeg' }
    return 'data:' + $mime + ';base64,' + [Convert]::ToBase64String($bytes)
  } catch {
    return $null
  }
}

$activeReady = $false
try {
  Add-Type -Name U32 -Namespace Win -MemberDefinition @'
[System.Runtime.InteropServices.DllImport("user32.dll")] public static extern System.IntPtr GetForegroundWindow();
[System.Runtime.InteropServices.DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(System.IntPtr hWnd, out uint pid);
'@
  Add-Type -AssemblyName System.Drawing
  $activeReady = $true
} catch {
  $activeReady = $false
}

$appIconCache = @{}
$appLastPath = ''

function Get-ActiveApp {
  if (-not $activeReady) { return $null }
  try {
    $h = [Win.U32]::GetForegroundWindow()
    if ($h -eq [System.IntPtr]::Zero) { return $null }
    $procId = [uint32]0
    [void][Win.U32]::GetWindowThreadProcessId($h, [ref]$procId)
    if ($procId -eq 0) { return $null }
    $proc = Get-Process -Id $procId -ErrorAction SilentlyContinue
    if ($null -eq $proc) { return $null }
    $pname = $proc.ProcessName
    if ($pname -match 'electron|Dynamic Island|ApplicationFrameHost|ShellExperienceHost|SearchHost|StartMenuExperienceHost|TextInputHost') { return $null }
    $exePath = $null
    try { $exePath = $proc.Path } catch {}
    $friendly = $pname
    try {
      $desc = $proc.MainModule.FileVersionInfo.FileDescription
      if (-not [string]::IsNullOrWhiteSpace($desc)) { $friendly = $desc }
    } catch {}
    $result = [ordered]@{ name = $friendly }
    if ($exePath -and $exePath -ne $appLastPath) {
      $icon = $null
      if ($appIconCache.ContainsKey($exePath)) {
        $icon = $appIconCache[$exePath]
      } else {
        try {
          $ico = [System.Drawing.Icon]::ExtractAssociatedIcon($exePath)
          if ($null -ne $ico) {
            $bmp = $ico.ToBitmap()
            $ms = New-Object System.IO.MemoryStream
            $bmp.Save($ms, [System.Drawing.Imaging.ImageFormat]::Png)
            $icon = 'data:image/png;base64,' + [Convert]::ToBase64String($ms.ToArray())
            $ms.Dispose(); $bmp.Dispose(); $ico.Dispose()
            $appIconCache[$exePath] = $icon
          }
        } catch {}
      }
      $result.icon = $icon
      $result.iconChanged = $true
      $script:appLastPath = $exePath
    }
    return $result
  } catch {
    return $null
  }
}

$lastKey = ''
$lastArt = $null
$tick = 0
$lastRx = $null
$lastTx = $null

while ($true) {
  $tick = $tick + 1
  $payload = [ordered]@{ type = 'tick' }

  $volume = $null
  $muted = $false
  if ($audioReady) {
    try {
      $volume = [IslandAudio.AudioManager]::GetVolume()
      $muted = [IslandAudio.AudioManager]::GetMute()
    } catch {
      $volume = $null
      $muted = $false
    }
  }
  $payload.volume = $volume
  $payload.muted = $muted

  if ($tick % 4 -eq 1) {
  $media = $null
  try {
    $session = $null
    if ($null -ne $manager) { $session = $manager.GetCurrentSession() }
    if ($null -ne $session) {
      $properties = Await ($session.TryGetMediaPropertiesAsync()) ([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionMediaProperties])
      $info = $session.GetPlaybackInfo()
      $timeline = $session.GetTimelineProperties()
      $key = [string]$properties.Title + '|' + [string]$properties.Artist
      $changed = $false
      if ($key -ne $lastKey) {
        $lastKey = $key
        $lastArt = Get-Thumbnail $properties
        $changed = $true
      }
      $media = [ordered]@{
        playing = ([int]$info.PlaybackStatus -eq 4)
        title = [string]$properties.Title
        artist = [string]$properties.Artist
        app = [string]$session.SourceAppUserModelId
        positionMs = [int]$timeline.Position.TotalMilliseconds
        durationMs = [int]$timeline.EndTime.TotalMilliseconds
      }
      if ($changed) {
        $media.art = $lastArt
        $media.artChanged = $true
      }
    } else {
      $lastKey = ''
      $lastArt = $null
    }
  } catch {
    $media = $null
  }
  $payload.media = $media

  $net = $null
  try {
    $stats = Get-NetAdapterStatistics -ErrorAction Stop
    $rx = [double](($stats | Measure-Object -Property ReceivedBytes -Sum).Sum)
    $tx = [double](($stats | Measure-Object -Property SentBytes -Sum).Sum)
    if ($null -ne $lastRx) {
      $net = [ordered]@{
        down = [int][math]::Max(0, $rx - $lastRx)
        up = [int][math]::Max(0, $tx - $lastTx)
      }
    }
    $lastRx = $rx
    $lastTx = $tx
  } catch {
    $net = $null
  }
  $payload.net = $net

  $app = Get-ActiveApp
  if ($null -ne $app) { $payload.app = $app }
  }

  try {
    $json = $payload | ConvertTo-Json -Compress -Depth 6
    [Console]::Out.WriteLine($json)
    [Console]::Out.Flush()
  } catch {}

  Start-Sleep -Milliseconds 250
}
