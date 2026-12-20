param(
  [Parameter(Mandatory=$true)][string]$ConfigPath,
  [Parameter(Mandatory=$true)][string]$OutputPath
)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Speech
$config = Get-Content -Raw -LiteralPath $ConfigPath | ConvertFrom-Json
$synth = New-Object System.Speech.Synthesis.SpeechSynthesizer
try {
  $installed = @($synth.GetInstalledVoices() | ForEach-Object { $_.VoiceInfo.Name })
  $voice = [string]$config.voice
  if ([string]::IsNullOrWhiteSpace($voice)) { $voice = $synth.Voice.Name }
  if ($installed -notcontains $voice) { throw "Voice '$voice' is not installed. Available: $($installed -join ', ')" }
  $synth.SelectVoice($voice)
  $synth.Rate = 0
  $synth.Volume = 95
  New-Item -ItemType Directory -Force -Path $OutputPath | Out-Null
  for ($i = 0; $i -lt $config.scenes.Count; $i++) {
    $scene = $config.scenes[$i]
    $line = [string]$scene.voice
    if ([string]::IsNullOrWhiteSpace($line)) { $line = [string]$scene.caption }
    if ([string]::IsNullOrWhiteSpace($line)) { $line = [string]$scene.text }
    if ([string]::IsNullOrWhiteSpace($line)) { continue }
    $target = Join-Path $OutputPath ('voice-{0:00}.wav' -f ($i + 1))
    $synth.SetOutputToWaveFile($target)
    $synth.Speak($line)
    $synth.SetOutputToNull()
  }
  # Dialogue lines (studio-prompt.md REQ DLG-2): one file per spoken line,
  # with optional per-line voice selection and rate hints in the direction.
  if ($config.lines) {
    for ($i = 0; $i -lt $config.lines.Count; $i++) {
      $item = $config.lines[$i]
      $text = [string]$item.text
      if ([string]::IsNullOrWhiteSpace($text)) { continue }
      $lineVoice = [string]$item.voice
      if (-not [string]::IsNullOrWhiteSpace($lineVoice) -and $installed -contains $lineVoice -and $lineVoice -ne $voice) {
        $synth.SelectVoice($lineVoice)
      }
      $rate = [int]$item.rate
      if ($rate -lt -5) { $rate = -5 }
      if ($rate -gt 5) { $rate = 5 }
      $synth.Rate = $rate
      $target = Join-Path $OutputPath ('line-{0:00}.wav' -f ($i + 1))
      $synth.SetOutputToWaveFile($target)
      $synth.Speak($text)
      $synth.SetOutputToNull()
      $synth.SelectVoice($voice)
      $synth.Rate = 0
    }
  }
}
finally { $synth.Dispose() }
