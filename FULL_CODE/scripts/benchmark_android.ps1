param(
    [string]$OutJson = "..\debug_outputs\android_benchmark_raw.json"
)

$ErrorActionPreference = "Stop"
$Package = "org.chandrapuri.swasthyasaathi"

function Require-ConnectedPhone {
    $lines = adb devices -l | Where-Object { $_ -match "\sdevice(\s|$)" }
    if (-not $lines) {
        Write-Host ""
        Write-Host "NO PHYSICAL ANDROID DEVICE CONNECTED OVER ADB." -ForegroundColor Red
        Write-Host "To run genuine physical-device benchmarks:"
        Write-Host "  1. Enable Developer Options -> USB Debugging (or Wireless Debugging) on your Android phone."
        Write-Host "  2. Connect via USB (File Transfer/MTP) and tap 'Allow USB debugging' on the phone prompt."
        Write-Host "  3. Turn ON Airplane Mode before launching this script."
        Write-Host "  4. Install the APK & instrumentation test APK:"
        Write-Host "     Set-Location FULL_CODE\frontend\android"
        Write-Host "     adb install -r app\build\outputs\apk\debug\app-debug.apk"
        Write-Host "     .\gradlew.bat assembleDebugAndroidTest --no-daemon"
        Write-Host "     adb install -r app\build\outputs\apk\androidTest\debug\app-debug-androidTest.apk"
        Write-Host "  5. Re-run: Set-Location FULL_CODE; .\scripts\benchmark_android.ps1"
        exit 2
    }
}

function Sample-Meminfo {
    param([string]$Pkg)
    $raw = adb shell dumpsys meminfo $Pkg 2>$null
    $pss = $null
    $rss = $null
    $native = $null
    foreach ($line in $raw) {
        if ($line -match "TOTAL PSS:\s+(\d+)\s+TOTAL RSS:\s+(\d+)") {
            $pss = [math]::Round(([double]$Matches[1]) / 1024.0, 2)
            $rss = [math]::Round(([double]$Matches[2]) / 1024.0, 2)
        }
        if ($line -match "Native Heap\s+(\d+)\s+(\d+)\s+\d+\s+\d+\s+(\d+)") {
            $native = [math]::Round(([double]$Matches[1]) / 1024.0, 2)
        }
    }
    return @{ total_pss_mb = $pss; total_rss_mb = $rss; native_heap_pss_mb = $native }
}

Require-ConnectedPhone

$model = (adb shell getprop ro.product.model).Trim()
$androidVer = (adb shell getprop ro.build.version.release).Trim()
$abi = (adb shell getprop ro.product.cpu.abi).Trim()
$airplaneMode = (adb shell settings get global airplane_mode_on).Trim()
$memTotalRaw = (adb shell grep MemTotal /proc/meminfo)
$memAvailRaw = (adb shell grep MemAvailable /proc/meminfo)
$pkgPath = (adb shell pm path $Package).Trim()
if (-not $pkgPath) {
    throw "$Package is not installed on the connected Android phone."
}

Write-Host "Connected phone: $model (Android $androidVer, ABI=$abi, AirplaneMode=$airplaneMode)"
Write-Host "Memory: $memTotalRaw | $memAvailRaw"

# 1. Idle RAM + Voice preload baseline
adb shell am force-stop $Package | Out-Null
adb logcat -c
adb shell am start -n "$Package/.MainActivity" | Out-Null
Start-Sleep -Seconds 6
$idleMem = Sample-Meminfo -Pkg $Package
$voiceLog = adb logcat -d -s SwasthyaPerf | Where-Object { $_ -match "SWASTHYA_PERF_VOICE_INIT" } | Select-Object -Last 1

# 2. Run instrumentation benchmark (cold init, warm init, warmup + 10 questions)
adb logcat -c
$instrOut = adb shell am instrument -w -e class "$Package.SwasthyaAiBenchmarkTest#measureOnDeviceAiInitAnd10Questions" "$Package.test/androidx.test.runner.AndroidJUnitRunner"
$peakMem = Sample-Meminfo -Pkg $Package
$benchLine = (adb logcat -d -s SwasthyaPerf | Where-Object { $_ -match "SWASTHYA_BENCHMARK_JSON " } | Select-Object -Last 1)
if (-not $benchLine) {
    throw "Benchmark failed or did not emit SWASTHYA_BENCHMARK_JSON. Instrument output:`n$instrOut"
}
$jsonPayload = ($benchLine -split "SWASTHYA_BENCHMARK_JSON ", 2)[1] | ConvertFrom-Json

$report = @{
    device = @{
        model = $model
        android_version = $androidVer
        abi = $abi
        airplane_mode = ($airplaneMode -eq "1")
        mem_total = $memTotalRaw.Trim()
        mem_available = $memAvailRaw.Trim()
        installed_pkg = $pkgPath
    }
    idle_dumpsys = $idleMem
    inference_dumpsys = $peakMem
    voice_init_log = $voiceLog
    benchmark = $jsonPayload
}

$outFile = [System.IO.Path]::GetFullPath((Join-Path (Get-Location) $OutJson))
New-Item -ItemType Directory -Force -Path ([System.IO.Path]::GetDirectoryName($outFile)) | Out-Null
$report | ConvertTo-Json -Depth 8 | Set-Content -Encoding UTF8 $outFile
Write-Host "Saved raw Android device benchmark -> $outFile"
